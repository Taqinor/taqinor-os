/* ============================================================================
   CALX68 — BROUILLON LOCAL DE L'ATELIER, ET SA REPRISE.
   ----------------------------------------------------------------------------
   Constat de la tâche : `ToitureDesign.jsx` n'écrivait le document que sur le
   clic « Enregistrer le calepinage » — aucune sauvegarde périodique, rien
   récupérable après un rechargement accidentel ou un onglet fermé par erreur.
   Parité citée par le plan : PV*SOL sauvegarde le projet toutes les 5 minutes.

   CE FICHIER EST DE LA LOGIQUE PURE, SANS DOM NI BUILDER : `storage` (une
   interface `getItem`/`setItem`/`removeItem`, typiquement `window.localStorage`)
   et `obtenirLayout` (typiquement `() => builderApi.current?.serializeLayout()`)
   sont TOUJOURS injectés par l'appelant — c'est ce qui permet à
   `brouillon.test.mjs` de tourner sous `node:test`, sans jsdom, et à
   `ToitureDesign.jsx` de brancher le vrai `localStorage`/constructeur 3D.

   `localStorage` INDISPONIBLE (navigation privée à quota nul, SSR, storage qui
   lève) ⇒ AUCUNE exception ne remonte : toute fonction ci-dessous dégrade en
   silence (une écriture échouée renvoie `false`, une lecture échouée renvoie
   `null`) — jamais un écran cassé pour une fonctionnalité de confort.

   LA CLÉ — `(calepinage_id, utilisateur, layout_hash)`, LITTÉRALEMENT, où
   `layout_hash` est l'empreinte du document SERVEUR au moment où l'atelier a
   ouvert (jamais celle, changeante, du brouillon en cours d'édition) :
   `hashBase` reste donc CONSTANT pour toute une session d'édition, et TOUT
   brouillon trouvé sous cette clé est mécaniquement plus récent que le
   dernier enregistrement serveur connu — un enregistrement réussi change le
   layout servi, donc son empreinte, donc la clé, et rend l'ancien brouillon
   introuvable de lui-même. C'est ce qui satisfait « un brouillon plus récent
   que `updated_at` du serveur » sans avoir besoin de ce champ, absent du
   contrat `calepinage_design_context.json` (CAL231) que `ToitureDesign.jsx`
   lit déjà pour ouvrir l'atelier — et cette tâche ne déclare aucun fichier
   backend pour l'y ajouter. Un horodatage serveur, s'il est un jour
   disponible, reste accepté par `brouillonPertinent` (`misAJourServeur`) en
   filet de sécurité supplémentaire.

   LE REPLI SANS RÉGLAGE — `intervalleSecondes` vient des réglages utilisateur
   (lus par l'appelant, jamais ici) ; AUCUN réglage de ce nom n'existe encore
   dans le produit (grep `uxviews`/`reglages` sous `frontend/src` : rien de
   tel) — ce fichier n'invente donc AUCUN nombre par défaut : sans intervalle,
   `creerGestionnaireBrouillon` bascule sur le repli « à chaque geste ».
   Faute d'un canal d'événement venant du constructeur 3D pour
   `pushWorkshopHistory` (interne à `apps/web/src/scripts/roofPro11`, hors
   périmètre déclaré de cette tâche — seuls des fichiers `frontend/` sont
   listés), le repli est approché par une comparaison d'empreinte à intervalle
   court et FIXE : une écriture n'a lieu que si le document a RÉELLEMENT
   changé depuis la dernière écriture, jamais à chaque tic. `notifierGeste`
   reste aussi appelable DIRECTEMENT par l'appelant pour tout geste qu'il sait
   détecter lui-même (même sémantique, écriture immédiate si le document a
   changé).

   ACAL84 (C-ACAL-048) — QUATRE CORRECTIONS :
   * AUCUNE écriture sans geste : `dernierHashEcrit` est AMORCÉ au hash de la
     première sérialisation vue (au `demarrer()`, ou au premier appel qui
     obtient un document) — la scène hydratée depuis le serveur n'est pas un
     geste. La règle « écrire seulement si le document a changé » vaut dans
     les DEUX modes (minuterie réglée ou repli) et pour `enregistrerMaintenant` ;
   * la CLÉ porte l'empreinte « document » SERVEUR (`empreinte_document`,
     design-context ou réponse d'écriture — contrats
     `calepinage_design_context.json` / `calepinage_layout_section.json`),
     jamais un djb2 de l'objet client (l'ordre des clés jsonb diffère de
     celui de la sérialisation : la clé changeait sans changement réel) ;
   * R105-2 — les autres clés `calepinage_brouillon:<id>:<user>:*` (brouillons
     d'avant un changement fait ailleurs) ne sont plus purgées à l'ouverture :
     elles sont PROPOSÉES (`brouillonPerime.js`) ;
   * la reprise ne BLOQUE plus le chargement : l'atelier boote sur la
     conception serveur, le bandeau reste non bloquant, et « Reprendre »
     mémorise le brouillon (`memoriserReprise`, sessionStorage) puis recharge —
     le boot suivant le consomme (`consommerReprise`) comme document de départ.
   ========================================================================== */
import {
  champRemplace, datesDeLignee, horodatagesSuivis, lireCopies, mettreEnAttente, rangerEnAttente, retirerCopies, suivre, suivreLignees,
} from './brouillonGarde.js'
import { EVENEMENTS_DE_GESTE } from '../../ui/suivreGestes.js'

const PREFIXE_CLE = 'calepinage_brouillon'
const PREFIXE_REPRISE = 'calepinage_reprise'

// Repli sans réglage utilisateur — granularité de DÉTECTION d'un changement,
// PAS une cadence de sauvegarde annoncée à l'utilisateur (voir l'en-tête).
const PERIODE_SONDAGE_REPLI_MS = 4000

// Constats 3 et 4 — le brouillon proposé n'a pas pu être rangé à part : rien n'est écrit par-dessus, et l'écran le dit.
const PHRASE_STOCKAGE_PLEIN = 'Votre travail en cours n’est plus gardé en brouillon : le stockage de ce navigateur est plein, et l’écrire effacerait le brouillon proposé. Reprenez ou effacez ce brouillon, ou enregistrez la conception.'

/** La clé de stockage — TOUJOURS les trois mêmes segments, dans cet ordre. */
export function construireCle({ calepinageId, utilisateurId, hashBase }) {
  const cal = calepinageId ?? 'sans-id'
  const util = utilisateurId ?? 'anonyme'
  const hash = hashBase ?? 'sans-hash'
  return `${PREFIXE_CLE}:${cal}:${util}:${hash}`
}

/**
 * Hachage déterministe (djb2) d'un objet JSON-sérialisable — repli PUR, sans
 * dépendance au serveur, utilisé pour dériver `hashBase` d'un `roof_layout`
 * quand aucune empreinte serveur n'existe déjà (calepinage jamais posé).
 * Jamais destiné à la sécurité : seulement à distinguer deux documents.
 */
export function hacherLayout(objet) {
  const texte = JSON.stringify(objet ?? null)
  let h = 5381
  for (let i = 0; i < texte.length; i += 1) {
    h = ((h * 33) ^ texte.charCodeAt(i)) >>> 0
  }
  return h.toString(16)
}

/**
 * Vérifie que `storage` est réellement accessible (présent ET utilisable —
 * Safari en navigation privée avec quota nul EXPOSE `localStorage` mais lève
 * à la première écriture). `null` dans tous les cas défaillants : c'est ce
 * qui garantit « aucune erreur, aucun bandeau » plus haut dans la chaîne.
 */
function stockageUtilisable(storage) {
  if (!storage) return null
  try {
    const sonde = '__calepinage_brouillon_sonde__'
    storage.setItem(sonde, '1')
    storage.removeItem(sonde)
    return storage
  } catch {
    return null
  }
}

/** Lit `{layout, horodatage}` sous `cle`, ou `null` — jamais une exception. */
export function lireBrouillon(storage, cle) {
  const s = stockageUtilisable(storage)
  if (!s) return null
  try {
    const brut = s.getItem(cle)
    if (!brut) return null
    const valeur = JSON.parse(brut)
    if (!valeur || typeof valeur !== 'object'
      || !('layout' in valeur) || !('horodatage' in valeur)) return null
    return valeur
  } catch {
    return null
  }
}

/** Écrit `{layout, horodatage}` sous `cle` (R105-5 : plus `etape`, l'étape de l'atelier où il est écrit, quand elle est
    connue ; `remplace` : les dates des états du même travail qu'il remplace, `brouillonGarde.js`). `false` sur tout échec —
    jamais une exception. */
export function ecrireBrouillon(storage, cle, layout, horodatage = new Date().toISOString(), etape = '', remplace = []) {
  const s = stockageUtilisable(storage)
  if (!s) return false
  try {
    s.setItem(cle, JSON.stringify({ layout, horodatage, ...(typeof etape === 'string' && etape ? { etape } : {}), ...champRemplace(remplace) }))
    return true
  } catch {
    return false
  }
}

/** Efface le brouillon sous `cle` (après un enregistrement serveur réussi). */
export function effacerBrouillon(storage, cle) {
  const s = stockageUtilisable(storage)
  if (!s) return false
  try {
    s.removeItem(cle)
    return true
  } catch {
    return false
  }
}

/**
 * Le brouillon PERTINENT pour ouvrir le bandeau de reprise, ou `null` — que
 * l'appelant décide seul de proposer (JAMAIS réhydraté automatiquement ici).
 * `misAJourServeur` (ISO, optionnel) est un filet de sécurité supplémentaire :
 * la clé (`hashBase`) fait déjà le travail décrit en en-tête, donc son
 * absence ne rend jamais un brouillon pourtant présent introuvable.
 */
export function brouillonPertinent({
  storage, calepinageId, utilisateurId, hashBase, misAJourServeur = null,
}) {
  const cle = construireCle({ calepinageId, utilisateurId, hashBase })
  const brouillon = lireBrouillon(storage, cle)
  if (!brouillon) return null
  if (misAJourServeur) {
    const tBrouillon = Date.parse(brouillon.horodatage)
    const tServeur = Date.parse(misAJourServeur)
    if (Number.isFinite(tBrouillon) && Number.isFinite(tServeur)
      && tBrouillon <= tServeur) return null
  }
  return brouillon
}

/**
 * Le planificateur d'écriture. `demarrer()`/`arreter()` suffisent à
 * l'appelant : le module choisit lui-même son mode.
 *   - `intervalleSecondes` réglé (> 0) : minuterie toutes les N secondes
 *     (parité PV*SOL, D-CALX 7 : ce nombre vient TOUJOURS de l'appelant,
 *     jamais deviné ici) ; ACAL84 : un tic n'écrit QUE si le document a
 *     changé depuis la référence (amorcée à l'ouverture, jamais un geste).
 *   - sinon (repli, aucun réglage) : sondage à `PERIODE_SONDAGE_REPLI_MS`,
 *     écriture SEULEMENT si le document a changé depuis la dernière écriture
 *     — approxime « à chaque geste d'historique » sans canal d'événement
 *     venant du constructeur (voir l'en-tête du fichier). `notifierGeste`
 *     applique la MÊME règle et reste appelable directement, pour tout appel
 *     qui saurait détecter un geste précis sans attendre le sondage.
 *   Les deux modes sont EXCLUSIFS : `notifierGeste()` est un no-op quand une
 *   minuterie est active, pour ne jamais écrire deux fois le même geste.
 */
export function creerGestionnaireBrouillon({
  storage,
  calepinageId,
  utilisateurId,
  hashBase,
  intervalleSecondes,
  obtenirLayout,
  // R105-5 — l'étape de l'atelier au moment de l'écriture (clé d'étape, ou rien) : le bandeau dit où le brouillon s'est arrêté.
  obtenirEtape = () => '',
  // ACAL1329 — vrai pendant le tracé d'un pan ajouté : AUCUNE écriture (ni lecture du document) avant le dernier point.
  enPause = () => false,
  // ACAL1345 — l'empreinte de COMPARAISON (le contenu écrit reste `obtenirLayout()` entier) : par défaut, celle du document.
  hacher = hacherLayout,
  // T4-U4-025 — vrai pendant un enregistrement RÉEL en vol : aucune écriture automatique (tic, geste) ; ce qui change
  // pendant ce temps part après la réponse (la référence est alors le document ENREGISTRÉ, `effacerEtAmorcer(layout)`).
  enregistrementEnCours = () => false,
  // T4-U4-025 — l'empreinte de référence connue de l'appelant (le dernier document enregistré), prise par `demarrer()`
  // à la place de la scène courante : une modification faite pendant l'enregistrement reste à brouillonner.
  referenceInitiale = () => null,
  // ACAL1661 — vrai tant que l'utilisateur n'a fait aucun geste : ce que l'outil réécrit seul devient la référence.
  aucunGeste = () => false,
  minuteur = {
    definir: (fn, ms) => setInterval(fn, ms),
    annuler: (id) => clearInterval(id),
  },
  // P88-Y2 — la page qui se ferme (rechargement, onglet, application quittée) : la fenêtre à écouter.
  fenetre = typeof window === 'undefined' ? null : window,
}) {
  const ids = { calepinageId, utilisateurId }
  const cle = construireCle({ ...ids, hashBase })
  const intervalleActif = Number.isFinite(intervalleSecondes) && intervalleSecondes > 0
  let idMinuteur = null
  let arrete = false // lot 69 — l'écran est parti (`arreter`) : voir `solderSiParti`
  // ACAL84 — `null` tant qu'aucune sérialisation n'a été vue : la PREMIÈRE
  // vue AMORCE la référence (la scène telle qu'hydratée), jamais une écriture.
  let dernierHashEcrit = null
  // T4-U4-025 — le sondage de repli est ANTI-REBOND : un changement vu à un tic ne s'écrit qu'au tic suivant s'il n'a
  // plus bougé. Un document qui change à chaque lecture (horodatage recalculé) n'envoie donc jamais un PUT par tic.
  let hashEnAttente = null
  // R105-2 — les brouillons que CE gestionnaire connaît sous sa clé : celui trouvé à l'ouverture et ceux qu'il a écrits.
  // Tout autre (écrit par un autre onglet du même navigateur) n'est pas à lui : un enregistrement ne l'efface pas.
  const horodatagesConnus = new Set()
  /* Constats 3 et 4 — un brouillon proposé et non choisi se range à part AVANT d'être écrasé (`brouillonGarde.js`). Faute de
     place : `false`, rien n'est touché, l'écran le dit ; le prochain tic réessaie. */
  let stockagePleinDit = false
  const proteger = () => {
    const ok = rangerEnAttente(storage, ids)
    if (ok === stockagePleinDit) storage?.prevenir?.(ok ? null : PHRASE_STOCKAGE_PLEIN)
    stockagePleinDit = !ok
    return ok
  }
  const ecrire = (layout, h) => {
    if (!proteger()) return false
    dernierHashEcrit = h
    const horodatage = new Date().toISOString()
    horodatagesConnus.add(horodatage)
    let etape = ''
    try { etape = obtenirEtape() ?? '' } catch { etape = '' }
    if (!ecrireBrouillon(storage, cle, layout, horodatage, etape, horodatagesSuivis(ids))) return false
    retirerCopies(storage, ids, horodatagesSuivis(ids), { sauf: cle }) // ce travail continue le brouillon repris : il le remplace
    suivre(ids, horodatage, { ecrit: true })
    return true
  }
  /* L'effacement après un enregistrement : jamais le brouillon d'un AUTRE onglet (R105-2, ni écrit ici, ni vu à
     l'ouverture), ni un brouillon non choisi (rangé à part, il sera proposé). */
  const effacerLeNotre = () => {
    const range = lireBrouillon(storage, cle)
    retirerCopies(storage, ids, horodatagesSuivis(ids), { sauf: cle })
    if (range && !horodatagesConnus.has(range.horodatage)) return false
    return proteger() ? effacerBrouillon(storage, cle) : false
  }

  const lireLayout = () => {
    try {
      return obtenirLayout?.() ?? null
    } catch {
      return null
    }
  }

  /* La règle UNIQUE des trois chemins d'écriture : rien sans document, la
     première vue amorce, et seul un document RÉELLEMENT changé s'écrit. */
  const ecrireSiChange = () => {
    if (enPause()) return false
    const layout = lireLayout()
    if (layout == null) return false
    const h = hacher(layout)
    if (dernierHashEcrit === null) {
      dernierHashEcrit = h
      return false
    }
    if (aucunGeste()) { dernierHashEcrit = h; return false }
    if (h === dernierHashEcrit) return false
    return ecrire(layout, h)
  }

  const enregistrerMaintenant = () => ecrireSiChange()

  const notifierGeste = () => {
    // La minuterie, quand elle est active, possède SEULE l'écriture — sans
    // quoi le même geste écrirait deux fois (une fois par le tic, une fois
    // par l'appel direct).
    if (intervalleActif) return false
    if (enregistrementEnCours()) return false // T4-U4-025
    return ecrireSiChange()
  }

  /* T4-U4-025 — un tic de la minuterie RÉGLÉE : jamais pendant un enregistrement réel. */
  const ticIntervalle = () => (enregistrementEnCours() ? false : ecrireSiChange())

  /* T4-U4-025 — un tic du sondage de repli : n'écrit qu'un document changé ET stable depuis le tic précédent. */
  const sonder = () => {
    if (enPause() || enregistrementEnCours()) return false
    const layout = lireLayout()
    if (layout == null) return false
    const h = hacher(layout)
    if (dernierHashEcrit === null) {
      dernierHashEcrit = h
      return false
    }
    if (aucunGeste()) { hashEnAttente = null; dernierHashEcrit = h; return false }
    if (h === dernierHashEcrit) {
      hashEnAttente = null
      return false
    }
    if (h !== hashEnAttente) {
      hashEnAttente = h
      return false
    }
    hashEnAttente = null
    return ecrire(layout, h)
  }

  /* P88-Y2 — à la fermeture, on n'attend pas le sondage (jusqu'à 8 s avec l'anti-rebond) : ce qui a changé s'écrit
     tout de suite dans le stockage local. Un onglet tué sans aucun évènement reste couvert par la seule minuterie. */
  const aLaFermeture = (e) => {
    if (e?.type === 'visibilitychange' && fenetre?.document?.visibilityState !== 'hidden') return
    if (!enregistrementEnCours()) ecrireSiChange()
  }
  /* Constat 6 — quitter l'atelier SANS fermer la page (Retour, lien interne) : `arreter()` écrit ce qui a changé. L'écran
     retire son suivi des gestes juste avant : la réponse est donc retenue ICI, relue après chaque geste possible (le
     suivi de l'écran le voit pendant le même évènement, d'où le délai nul). */
  let gesteVu = false
  const relireGeste = () => { if (idMinuteur != null && !gesteVu) gesteVu = !aucunGeste() }
  const surGestePossible = () => { if (!gesteVu) setTimeout(relireGeste, 0) }

  const EVENEMENTS_DE_FERMETURE = ['pagehide', 'beforeunload', 'visibilitychange']

  return {
    cle,
    demarrer() {
      if (idMinuteur != null) return
      arrete = false
      for (const nom of EVENEMENTS_DE_FERMETURE) fenetre?.addEventListener?.(nom, aLaFermeture)
      for (const nom of EVENEMENTS_DE_GESTE) fenetre?.addEventListener?.(nom, surGestePossible, true)
      const dejaLa = lireBrouillon(storage, cle)
      suivreLignees(storage, ids) // le travail repris emporte ses états plus anciens
      if (dejaLa) {
        horodatagesConnus.add(dejaLa.horodatage) // R105-2 — vu à l'ouverture (le bandeau l'a proposé)
        mettreEnAttente(ids, { ...dejaLa, base: hashBase }) // sauf si ce travail le continue
      }
      // ACAL84 — amorce la référence sur la scène d'ouverture (aucune écriture).
      if (dernierHashEcrit === null) {
        const reference = referenceInitiale()
        if (typeof reference === 'string' && reference) dernierHashEcrit = reference // T4-U4-025
        else {
          const layout = lireLayout()
          if (layout != null) dernierHashEcrit = hacher(layout)
        }
      }
      idMinuteur = intervalleActif
        ? minuteur.definir(ticIntervalle, intervalleSecondes * 1000)
        : minuteur.definir(sonder, PERIODE_SONDAGE_REPLI_MS)
      relireGeste()
    },
    arreter() {
      for (const nom of EVENEMENTS_DE_FERMETURE) fenetre?.removeEventListener?.(nom, aLaFermeture)
      for (const nom of EVENEMENTS_DE_GESTE) fenetre?.removeEventListener?.(nom, surGestePossible, true)
      arrete = true
      if (idMinuteur != null) {
        // Même pendant un enregistrement : l'écran part, plus personne n'écrira ensuite. S'il réussit, `solderSiParti` retire ce
        // brouillon identique ; après une clé neuve, la première écriture suivante retire celui-ci (`suivre`).
        if (gesteVu) ecrireSiChange()
        minuteur.annuler(idMinuteur)
        idMinuteur = null
      }
    },
    notifierGeste,
    enregistrerMaintenant,
    /* Lot 69 — avant une question de sortie : écrit ce qui a changé et dit si le document à l'écran EST au brouillon. */
    garder() {
      ecrireSiChange()
      const layout = lireLayout()
      const range = lireBrouillon(storage, cle)
      return layout != null && range != null && hacher(range.layout) === hacher(layout)
    },
    /* Lot 69 — consulter un pan (« Voir ») n'est pas une modification : appelée AVANT le geste, rend la suite qui prend
       le document d'APRÈS pour référence — seulement si rien n'attendait d'être écrit. */
    preparerConsultation() {
      const avant = lireLayout()
      if (avant == null || hacher(avant) !== dernierHashEcrit) return () => {}
      return () => {
        const apres = lireLayout()
        if (apres != null) dernierHashEcrit = hacher(apres)
      }
    },
    effacer: effacerLeNotre,
    /* Lot 69 — un enregistrement qui aboutit APRÈS le départ de l'écran : ses brouillons de MÊME contenu (et leurs états
       plus anciens) n'ont plus rien à garder. Jugé sur le seul contenu — l'écran a pu être rouvert depuis, et un
       contenu différent (geste après le clic, nouveau travail) n'est jamais touché. */
    solderSiParti(layoutEnregistre) {
      if (!arrete || layoutEnregistre == null) return
      const h = hacher(layoutEnregistre)
      const identique = (b) => b != null && hacher(b.layout) === h
      const copies = lireCopies(storage, ids)
      const laMienne = lireBrouillon(storage, cle)
      // Le serveur ne garde qu'un brouillon : son DELETE (`removeItem`) seulement si rien de plus récent ne diffère.
      if (identique(laMienne) && !copies.some((b) => b.horodatage > laMienne.horodatage && !identique(b))) effacerBrouillon(storage, cle)
      retirerCopies(storage, ids, copies.filter(identique).flatMap(datesDeLignee))
    },
    /* ACAL1248 — après un enregistrement RÉUSSI : le brouillon s'efface ET le document courant devient la
       référence. Sans cela, la minuterie de l'ANCIEN gestionnaire (encore vivante jusqu'au prochain rendu) voit « un
       document changé » depuis son dernier tic, le réécrit et le renvoie au serveur APRÈS le DELETE : un brouillon
       fantôme qui revient comme « brouillon d'un autre poste ». (`effacer` seul garde la référence : le renvoi
       après panne réseau doit, lui, laisser re-brouillonner ce qui a été modifié depuis.) */
    effacerEtAmorcer(layoutEnregistre) {
      const ok = effacerLeNotre()
      hashEnAttente = null
      // T4-U4-025 — la référence est le document ENREGISTRÉ quand l'appelant le donne : ce qui a changé pendant
      // l'enregistrement part au tic suivant. Sans lui, la scène courante (comportement ACAL1248).
      if (layoutEnregistre != null) dernierHashEcrit = hacher(layoutEnregistre)
      else if (!enPause()) {
        const layout = lireLayout()
        if (layout != null) dernierHashEcrit = hacher(layout)
      }
      return ok
    },
  }
}

/**
 * ACAL945 — la requête n'a pas atteint le serveur : AUCUNE réponse (coupure, `ERR_NETWORK`). Faux pour toute réponse
 * HTTP et pour un délai dépassé (`ECONNABORTED`) : le serveur a pu écrire, on ne rejoue donc pas.
 */
export function estPanneReseau(err) {
  return !err?.response && err?.code !== 'ECONNABORTED' && err?.code !== 'ETIMEDOUT'
}

/** ACAL84 — la clé de la reprise demandée (sessionStorage, consommée au boot). */
function cleReprise({ calepinageId, utilisateurId }) {
  return `${PREFIXE_REPRISE}:${calepinageId ?? 'sans-id'}:${utilisateurId ?? 'anonyme'}`
}

/** ACAL84 — mémorise le document à reprendre au PROCHAIN boot. `false` sur échec. Constat 2 — avec l'empreinte du document
    servi (`base`) et la date du brouillon : une reprise restée en attente se reconnaît quand le document a changé. */
export function memoriserReprise(storage, { calepinageId, utilisateurId }, layout, { base, horodatage, remplace } = {}) {
  const s = stockageUtilisable(storage)
  if (!s || layout == null) return false
  try {
    s.setItem(cleReprise({ calepinageId, utilisateurId }), JSON.stringify({ layout, base, horodatage, ...champRemplace(remplace) }))
    return true
  } catch {
    return false
  }
}

/* Le jeton VIVANT du document ouvert : une section écrite (horizon, terrain, pente…) l'avance alors que la clé du brouillon
   (`hashBase`) reste celle de l'ouverture quand la scène est modifiée. Une reprise doit porter ce jeton-là : c'est lui que le
   document servira au rechargement. Un seul atelier est ouvert à la fois. */
let jeton = { cle: null, vivant: null }
/** La clé du brouillon vient d'être posée (ouverture, enregistrement) : le jeton repart d'elle. */
export const poserJeton = (hashBase) => { jeton = { cle: hashBase, vivant: hashBase } }
/** Une section vient d'être ÉCRITE depuis cet atelier : `empreinte` est celle rendue par le serveur. */
export const avancerJeton = (empreinte) => { if (empreinte) jeton = { ...jeton, vivant: empreinte } }
export const jetonVivant = (hashBase) => (jeton.cle === hashBase ? jeton.vivant : hashBase)

/** ACAL84 — lit ET retire la reprise mémorisée : `{layout, base, horodatage}` ou `null`. Constat 2 — `base` : l'empreinte
    du document servi MAINTENANT. Une reprise prise sur un autre document (enregistré depuis) est écartée, sinon elle
    chargerait l'ancien dessin ; `siEcartee(reprise)` la remet alors à l'appelant, qui la garde et le dit. */
export function consommerReprise(storage, { calepinageId, utilisateurId }, { base, siEcartee = null } = {}) {
  const s = stockageUtilisable(storage)
  if (!s) return null
  const cle = cleReprise({ calepinageId, utilisateurId })
  try {
    const brut = s.getItem(cle)
    s.removeItem(cle)
    if (!brut) return null
    const valeur = JSON.parse(brut)
    if (!valeur || typeof valeur !== 'object' || valeur.layout == null) return null
    if (valeur.base === base) return valeur
    siEcartee?.(valeur)
    return null
  } catch {
    return null
  }
}
