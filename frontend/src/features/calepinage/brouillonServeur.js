/* ============================================================================
   ACAL400 — LE BROUILLON DE L'ATELIER, AUSSI CÔTÉ SERVEUR (par utilisateur).
   ----------------------------------------------------------------------------
   `brouillon.js` (CALX68/ACAL84) n'écrit que dans le `localStorage` d'UN
   navigateur : un poste fermé en pleine conception perdait tout pour le
   téléphone ou le portable. Ce fichier n'y change rien — il fournit un
   stockage « MIROIR » qui DÉLÈGUE au `localStorage` (toujours la première
   source, hors ligne compris) et ENVOIE en plus chaque brouillon au serveur
   (`PUT`/`DELETE calepinages/<pk>/brouillon/`, contrat
   `calepinage_brouillon.json`) — best-effort, jamais une erreur d'écran.

   Les appels d'API sont INJECTÉS (`envoyer`/`effacer`/`lire`, typiquement
   `calepinageApi.calepinages.*`) : la logique reste testable sous `node:test`
   (`brouillon.test.mjs`), sans axios.

   `base_empreinte` = le dernier segment de la clé du brouillon, c.-à-d.
   l'empreinte « document » SERVEUR sur laquelle l'atelier a ouvert ; le
   segment `aucun-document` (document encore vide) part comme `""`, l'empreinte
   serveur de « rien ».
   ========================================================================== */
import { construireCle, hacherLayout } from './brouillon.js'
import { messageRefus } from './commun/refusServeur.js'
import { dateHeureSociete, fuseauMaroc } from '../../lib/dateLocale.js'

const AUCUN_DOCUMENT = 'aucun-document'

/* H1 (tour 3) — l'état de VUE que l'outil sérialise avec le document : `scene` = l'instant du soleil affiché (jour +
   heure ; saison, curseur d'heure, « Lire la journée » le changent — CALX119, « un point de vue, pas une donnée »).
   Regarder le soleil n'est pas une modification : ni « Modifications non enregistrées », ni brouillon (mesuré le
   22/11 : Été/Hiver sur le calepinage 9 envoyait 2 `PUT …/brouillon/` et écrasait celui d'un autre poste). Seule
   clé de vue du document : Plan/3D, zoom, déplacement, cadrage, couleurs d'ensoleillement ne sont pas sérialisés
   (même mesure). Un ENREGISTREMENT réel garde la sérialisation entière de l'outil : ceci ne sert qu'à comparer. */
export const CLES_VUE_DOCUMENT = Object.freeze(['scene'])

/** Le document SANS son état de vue (comparaison « modifié ? » et brouillon) ; tout autre valeur rendue telle quelle. */
export function sansVue(layout) {
  if (!layout || typeof layout !== 'object' || Array.isArray(layout)) return layout
  if (!CLES_VUE_DOCUMENT.some((cle) => cle in layout)) return layout
  const copie = { ...layout }
  for (const cle of CLES_VUE_DOCUMENT) delete copie[cle]
  return copie
}

/* ACAL1345 — choisir un pan dans la liste change `activeAreaId`, `outline` (contour du pan actif) et `pin` (centre du
   pan actif) dans le document, sans rien modifier de la conception : ces trois clés se DÉDUISENT des pans et du pan
   choisi. La COMPARAISON (« modifié ? », brouillon) les ignore ; le CONTENU du brouillon les garde (reprise intacte).
   `pin` ne s'ignore que s'il n'a pas été posé à la main (`pinSource: 'manuel'`) : une épingle déplacée EST une donnée. */
export const CLES_DERIVEES_DU_PAN_ACTIF = Object.freeze(['activeAreaId', 'outline'])

/** D1 — `zones[].geometry.solarAccess.computedAt` est l'horodatage d'un calcul (re-posé à chaque re-sérialisation) : jamais une donnée.
    Comparaison seulement : le document enregistré et le contenu du brouillon le gardent. */
function sansHorodatageCalcul(layout) {
  if (!layout || !Array.isArray(layout.zones)) return layout
  return {
    ...layout,
    zones: layout.zones.map((z) => {
      const acces = z?.geometry?.solarAccess
      if (!acces || typeof acces !== 'object' || !('computedAt' in acces)) return z
      const { computedAt: _calcule, ...reste } = acces
      return { ...z, geometry: { ...z.geometry, solarAccess: reste } }
    }),
  }
}

/* Lot 18 — un pan RECALCULÉ sans geste : `result` (production du pan, total du document) se déduit des pans, et
   `neededPanels` aussi tant que la taille est automatique (`neededAuto`) ; un nombre CHOISI (`neededAuto: false`) reste comparé. */
function sansCalcule(zone) {
  if (!zone || typeof zone !== 'object') return zone
  const { result: _resultat, ...reste } = zone
  if (reste.neededAuto === true) delete reste.neededPanels
  return reste
}

/** LA forme de comparaison d'un document (brouillon écrit ? même document que le servi ?) : sans l'état de vue (`sansVue`),
    ni ce que le pan actif seul détermine, ni ce qui se recalcule, clés triées, nombres arrondis. Jamais ce qu'on enregistre. */
function formeComparable(layout) {
  const vue = sansHorodatageCalcul(sansVue(layout))
  if (!vue || typeof vue !== 'object' || Array.isArray(vue)) return vue
  const copie = sansCalcule(vue)
  for (const cle of CLES_DERIVEES_DU_PAN_ACTIF) delete copie[cle]
  if (copie.pinSource !== 'manuel') delete copie.pin
  if (Array.isArray(copie.zones)) copie.zones = copie.zones.map(sansCalcule)
  // Re-sérialiser un pan laisse des écarts de ~1e-10 ; arrondi au micro-unité.
  return canonique(JSON.parse(JSON.stringify(copie, (_c, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v))))
}

/** L'empreinte de comparaison d'un document (`formeComparable`). */
export function empreinteSansVue(layout) {
  return hacherLayout(formeComparable(layout))
}

/** L'empreinte que le serveur compare (`""` pour un document encore vide). */
export function baseServeur(hashBase) {
  return !hashBase || hashBase === AUCUN_DOCUMENT ? '' : String(hashBase)
}

/* Envoi au mieux : un échec (levé tout de suite ou rejeté plus tard) ne
   touche jamais l'écriture locale, qui a déjà eu lieu. R2-04 — les envois d'UN
   miroir partent EN FILE : un `DELETE` (après un enregistrement) ne peut plus
   être doublé en route par un `PUT` plus gros parti avant lui, et laisser
   le serveur avec un brouillon que l'on venait d'effacer. File vide : l'appel
   part tout de suite, comme avant. */
function creerFileEnvoi() {
  let precedent = null
  return (appel, surEchec) => {
    const lancer = () => {
      try { return Promise.resolve(appel()) } catch (err) { return Promise.reject(err) }
    }
    const fini = (precedent ? precedent.then(lancer) : lancer()).catch((err) => { try { surEchec?.(err) } catch (erreurEcran) { console.warn("brouillon : le refus n'a pas pu être affiché", erreurEcran) } })
    precedent = fini
    fini.then(() => { if (precedent === fini) precedent = null })
  }
}

/* Une forme canonique (clés triées) : le jsonb du serveur ne garde pas l'ordre des clés du navigateur. */
function canonique(valeur) {
  if (Array.isArray(valeur)) return valeur.map(canonique)
  if (valeur && typeof valeur === 'object') {
    return Object.keys(valeur).sort().reduce((acc, cle) => { acc[cle] = canonique(valeur[cle]); return acc }, {})
  }
  return valeur
}
// T4-U1-013, Lot 18 — la MÊME forme que l'écriture du brouillon (`formeComparable`) : vue, dérivé et bruit ignorés.
export const memeDocument = (a, b) => JSON.stringify(formeComparable(a)) === JSON.stringify(formeComparable(b))

/** T4-U1-013 — le brouillon LOCAL à proposer au bandeau, ou `null` : un brouillon identique au document que le serveur
    sert (dernier enregistrement) ne porte rien de non enregistré — il n'est jamais proposé. */
export function brouillonLocalAProposer(brouillon, layoutServi) {
  if (!brouillon || brouillon.layout == null) return null
  if (layoutServi && memeDocument(brouillon.layout, layoutServi)) return null
  return brouillon
}

/** Le brouillon local `{layout, horodatage}`, ou `null` s'il est illisible. */
function lireBrouillonLocal(valeur) {
  try { return JSON.parse(valeur) } catch { return null }
}

/* Lot 21 — « Brouillon d'un autre poste » était annoncé pour le brouillon que CE navigateur avait lui-même envoyé au
   serveur (copie miroir) dès que sa copie locale manquait. Ce navigateur retient donc l'horodatage du dernier brouillon
   qu'il a envoyé, par calepinage et par compte : un brouillon serveur qui le porte vient de ce poste. */
const PREFIXE_POSTE = 'calepinage_brouillon_poste'
const cleDuPoste = ({ calepinageId, utilisateurId }) => `${PREFIXE_POSTE}:${calepinageId}:${utilisateurId ?? 'anonyme'}`

function memoriserEcritureDuPoste(base, ids, horodatage) {
  if (typeof horodatage !== 'string' || !horodatage) return
  try { base.setItem(cleDuPoste(ids), horodatage) } catch { return /* stockage plein : l'annonce garde son ancien libellé */ }
}

/** Vrai quand `horodatage` est celui du dernier brouillon envoyé au serveur par CE navigateur pour ce compte. */
export function brouillonEcritParCePoste(base, ids, horodatage) {
  if (!base || typeof horodatage !== 'string' || !horodatage) return false
  try { return base.getItem(cleDuPoste(ids)) === horodatage } catch { return false }
}

/**
 * Le stockage MIROIR : même contrat Web Storage que `base` (les exceptions de
 * `base` remontent telles quelles — `brouillon.js` en a besoin pour sonder),
 * plus un envoi serveur pour les seules clés de brouillon de CE calepinage.
 */
export function creerStockageMiroir({ base, calepinageId, envoyer, effacer, signaler }) {
  if (!base) return null // sans localStorage, brouillon.js n'écrit rien (CALX68)
  const local = base
  const silencieux = creerFileEnvoi()
  const cleModele = construireCle({ calepinageId, utilisateurId: 'u', hashBase: 'h' })
  const prefixe = cleModele.slice(0, cleModele.indexOf(':', cleModele.indexOf(':') + 1) + 1)
  const estBrouillon = (cle) => typeof cle === 'string' && cle.startsWith(prefixe)
  // ACAL1248 — compte les effacements par clé : un PUT encore EN ATTENTE dans la file quand sa clé est effacée
  // (enregistrement réussi) ne part plus — il serait suivi du DELETE, mais le serveur l'aurait gardé entre les deux.
  const effacements = new Map()
  /* Le serveur REFUSE un brouillon (400, ex. un pan de plus de 10 hectares : mêmes bornes qu'un enregistrement) : la copie
     locale est intacte, mais la copie serveur n'avance plus. Dit EN CLAIR par `signaler(phrase)` (la phrase du serveur,
     qui nomme le pan) ; `signaler(null)` dès qu'un envoi repasse. Une panne réseau ou un 5xx n'est pas un refus : rien. */
  let refusDit = ''
  let reussiVu = false
  const dire = (phrase) => {
    if (phrase === refusDit) return
    refusDit = phrase
    if (typeof signaler === 'function') signaler(phrase || null)
  }
  /* Le PREMIER envoi réussi d'un miroir lève le refus sans condition : un miroir neuf (autre dossier, empreinte changée)
     ne sait pas qu'un miroir précédent a dit un refus, que l'écran garde affiché. */
  const reussi = () => {
    if (!reussiVu && !refusDit && typeof signaler === 'function') signaler(null)
    reussiVu = true
    dire('')
  }
  const sinonRefus = (err) => {
    if (err?.response?.status !== 400) return
    const phrase = messageRefus(err)
    if (phrase) dire(phrase)
  }
  return {
    getItem: (cle) => local.getItem(cle),
    setItem(cle, valeur) {
      local.setItem(cle, valeur)
      if (!estBrouillon(cle) || typeof envoyer !== 'function') return
      // Un brouillon illisible reste local : le serveur n'en reçoit rien.
      const brouillon = lireBrouillonLocal(valeur)
      if (!brouillon) return
      const { layout, horodatage } = brouillon
      const etape = typeof brouillon.etape === 'string' && brouillon.etape ? { etape: brouillon.etape } : {} // R105-5
      const hashBase = cle.slice(cle.lastIndexOf(':') + 1)
      const utilisateurId = cle.slice(prefixe.length, cle.indexOf(':', prefixe.length))
      memoriserEcritureDuPoste(local, { calepinageId, utilisateurId }, horodatage)
      const genEffacement = effacements.get(cle) ?? 0
      silencieux(() => (effacements.get(cle) ?? 0) === genEffacement
        ? Promise.resolve(envoyer(calepinageId, { layout, horodatage, base_empreinte: baseServeur(hashBase), ...etape }))
          .then((res) => { reussi(); return res }) : null, sinonRefus)
    },
    removeItem(cle) {
      local.removeItem(cle)
      if (estBrouillon(cle)) effacements.set(cle, (effacements.get(cle) ?? 0) + 1)
      if (estBrouillon(cle) && typeof effacer === 'function') {
        silencieux(() => effacer(calepinageId))
      }
    },
    /** Retire une clé de CE navigateur seulement : aucun effacement ne part au serveur (`brouillonGarde.js`). */
    removeLocal(cle) { local.removeItem(cle) },
    /** Dit une phrase par `signaler` (`null` la lève) : le brouillon ne peut plus être écrit ICI. */
    prevenir(phrase) { dire(phrase || '') },
    get length() { return local.length },
    key: (i) => local.key?.(i) ?? null,
  }
}

/**
 * Le brouillon SERVEUR à proposer au bandeau de reprise, ou `null` : `{layout,
 * horodatage, serveur: true}` ; R105-2 — `perime: true` quand il ne porte pas
 * l'empreinte d'ouverture (`hashBase`) : le dossier a changé depuis. R2-04 —
 * `layoutServi` (le document que le serveur sert) : un brouillon IDENTIQUE à lui
 * ne porte rien de non enregistré, il n'est jamais proposé.
 */
export async function lireBrouillonServeur({ lire, calepinageId, hashBase, layoutServi = null, base = null, utilisateurId = null }) {
  if (typeof lire !== 'function' || calepinageId == null) return null
  try {
    const res = await lire(calepinageId)
    const b = res?.data
    if (!b || typeof b !== 'object' || b.layout == null) return null
    if (layoutServi && memeDocument(b.layout, layoutServi)) return null
    // R105-2 — rangé sur une AUTRE empreinte (le dossier a changé depuis) : proposé quand même, et dit (`perime`).
    const perime = (b.base_empreinte ?? '') !== baseServeur(hashBase)
    const cePoste = brouillonEcritParCePoste(base, { calepinageId, utilisateurId }, b.horodatage)
    const etape = typeof b.etape === 'string' && b.etape ? { etape: b.etape } : {} // R105-5
    return { layout: b.layout, horodatage: b.horodatage, serveur: true, ...(cePoste ? { cePoste: true } : {}), ...(perime ? { perime: true } : {}), ...etape }
  } catch {
    return null
  }
}

/* Lot 69 — la date ET l'heure (du Maroc, P94-08) d'un brouillon (jamais une heure seule : un brouillon de la veille se lirait comme
   celui d'aujourd'hui). Horodatage illisible : rien plutôt qu'une date fabriquée. */
export function formaterDateHeureBrouillon(horodatageIso) {
  const t = Date.parse(horodatageIso)
  return Number.isFinite(t) ? dateHeureSociete(t, fuseauMaroc(t)) : ''
}

/** Le nom complet d'un utilisateur du store d'authentification, ou '' s'il n'est pas connu (jamais inventé). */
export function nomCompletUtilisateur(utilisateur) {
  if (!utilisateur || typeof utilisateur !== 'object') return ''
  const direct = utilisateur.nom_complet || utilisateur.full_name
  if (typeof direct === 'string' && direct.trim()) return direct.trim()
  return [utilisateur.first_name, utilisateur.last_name].filter((x) => typeof x === 'string' && x.trim()).join(' ').trim()
}

/* Lot 69 — ce que le bandeau de reprise DIT. Le serveur ne rend aucun identifiant d'appareil durable : rien ne prouve
   qu'un brouillon de MÊME compte vienne d'un autre poste (onglet neuf, navigation privée, stockage vidé = même
   personne). Le titre est donc « Brouillon non enregistré du <date heure> » ; « autre poste » n'est plus jamais dit. */
export function libelleBrouillonPropose(brouillon, { nom = '' } = {}) {
  const quand = formaterDateHeureBrouillon(brouillon?.horodatage)
  const titre = quand ? `Brouillon non enregistré du ${quand}` : 'Brouillon non enregistré'
  const qui = nom ? ` par ${nom}` : ''
  let lieu = 'sur cet appareil'
  if (brouillon?.serveur) lieu = brouillon.cePoste ? 'sur le serveur (copie de celui de cet appareil)' : `sur le serveur (enregistré${qui} avec votre compte)`
  return { titre, lieu, quand }
}

// ACAL1661 / R5A-N5 — le suivi du premier geste de l'utilisateur est partagé avec le générateur de devis : `ui/suivreGestes.js`.
export { suivreGestes, EVENEMENTS_DE_GESTE } from '../../ui/suivreGestes.js'
