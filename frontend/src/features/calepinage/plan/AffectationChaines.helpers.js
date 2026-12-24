// ENF22 — helpers extraits de AffectationChaines.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.
import { phraseChaine, volts } from '../electrique/tensionsChaines'

/* ============================================================================
   CAL234 — AFFECTER LES CHAÎNES À LA MAIN, AVEC LE VERDICT EN DIRECT.
   ----------------------------------------------------------------------------
   LE TROU QU'IL BOUCHE. CAL124 affecte AUTOMATIQUEMENT et CAL126 dessine le
   résultat, mais rien ne permettait à un installateur de CORRIGER
   l'affectation : le plan automatique était à prendre ou à laisser. Or
   sélectionner une suite de modules pour en faire une chaîne est le geste de
   base des outils comparés. Cet écran le donne : on GLISSE sur les modules,
   on les affecte à une chaîne / une entrée MPPT, et le serveur dit
   immédiatement si ça tient.

   AUCUN DIMENSIONNEMENT CÔTÉ ÉCRAN — C'EST LA RÈGLE CENTRALE.
   Cet écran ne calcule NI une longueur de chaîne admissible, NI une tension à
   froid, NI un nombre de chaînes par entrée. Il ne fait que deux choses :
     1. il AFFICHE la table d'affectation SERVEUR (`electrique.affectation`,
        contrat `calepinage_resultat.json`, CAL125), ligne par ligne, avec sa
        `source` (« automatique » ou « affectation manuelle ») ;
     2. il PROPOSE une affectation au serveur et RECOPIE son verdict.
   Un écran qui re-partitionnerait produirait une AUTRE partition que celle qui
   a été dimensionnée — exactement le raisonnement déjà écrit dans CAL126.

   LES DEUX CHEMINS, UNE SEULE FORME DE DONNÉE (posée par la moitié backend).
     * `POST calepinages/<pk>/evaluer-electrique/` avec
       `{ entree_electrique: { affectation_manuelle: [...] } }` : VERDICTE sans
       rien persister (garde en LECTURE). C'est l'appel anti-rebond du glissé.
     * `POST calepinages/<pk>/entree-electrique/` avec
       `{ affectation_manuelle: [...] }` : ENREGISTRE, et répond avec le
       `resultat` recalculé — les lignes touchées y portent alors
       `source: « affectation manuelle »`. Aucun second appel n'est enchaîné.
   Une ligne d'affectation est `{module, chaine, mppt, onduleur}` (+ `optimiseur`
   facultatif, ACAL733) — les clés admises par `normaliser_affectation_imposee`.

   LE REFUS VIENT DU SERVEUR, TOUJOURS. Les bloquants sont RECOPIÉS tels quels
   (ils NOMMENT la contrainte, le pan et la chaîne) ; un refus 400 est affiché
   SOUS le champ que le serveur nomme (règle fondateur du 08/09/2026 : jamais
   un « non enregistré » générique). L'écran n'invente aucun message.

   RELANCER L'AUTOMATIQUE NE PEUT PAS ÊTRE ACCIDENTEL. Effacer une affectation
   faite à la main demande une CONFIRMATION explicite : le premier clic arme,
   le second exécute. C'est la garantie exigée par le Done de la tâche.

   CALX53 — LES AVERTISSEMENTS DU SERVEUR SONT AFFICHÉS, PAS AVALÉS.
   `resultat.avertissements` (contrat `calepinage_resultat.json`) est rendu EN
   HAUT du panneau, avant la grille et les bornes de chaîne : c'est là que le
   serveur NOMME, par exemple, un coefficient de température non sourcé —
   `temp_coeff_voc_pct_c` / `temp_coeff_pmax_pct_c` tombés sur le défaut du
   noyau. Les bornes restent calculées ; l'utilisateur sait seulement qu'elles
   reposent sur une valeur que sa fiche produit ne publie pas. Les messages
   sont RECOPIÉS tels quels — cet écran n'en reformule ni n'en filtre aucun.
   ========================================================================== */

/* ── LA TEINTE DES CHAÎNES — SERVIE PAR LE SERVEUR (ACAL324) ───────────────
   Chaque ligne de `electrique.affectation[]` porte `couleur_chaine` et
   `couleur_mppt` (gris pour un module non affecté) : la même valeur colore
   cet écran, la 3D et le plan de câblage PDF. Aucune palette n'est recopiée
   ici — une copie locale, c'est une couleur qui dérive. */

/** La couleur SERVIE d'une ligne pour le mode affiché, ou `null`. */
export function couleurServie(ligne, mode) {
  const couleur = mode === 'chaine' ? ligne.couleur_chaine : ligne.couleur_mppt
  return typeof couleur === 'string' && couleur ? couleur : null
}

/* ELEC-AFFECTATION — l'APERÇU d'une proposition reprend les teintes SERVIES de sa NOUVELLE chaîne (table enregistrée,
   sinon `chaines[]` de l'évaluation), jamais celles de l'ancienne. Teinte pas encore servie : `null`. */
export function recolorer(lignes, serveur, chaines) {
  const parChaine = new Map()
  const parEntree = new Map()
  let gris = null
  const entree = (l) => `${l.onduleur}/${l.mppt}`
  for (const l of serveur || []) {
    if (l.chaine == null) gris = l.couleur_chaine ?? gris
    else {
      parChaine.set(l.chaine, l.couleur_chaine)
      if (l.mppt != null) parEntree.set(entree(l), l.couleur_mppt)
    }
  }
  const servies = new Map((chaines || []).map((c) => [c.chaine, c]))
  return lignes.map((l) => {
    if (l.chaine == null) return { ...l, couleur_chaine: gris, couleur_mppt: gris }
    const c = servies.get(l.chaine)
    return {
      ...l,
      couleur_chaine: parChaine.get(l.chaine) ?? c?.couleur ?? null,
      couleur_mppt: l.mppt == null ? gris : parEntree.get(entree(l)) ?? (c?.mppt === l.mppt ? c.couleur_mppt : null) ?? null,
    }
  })
}

/* ELEC-AFFECTATION — « 177 V < démarrage 160 V » : le serveur dit non conforme aussi sous le bas de plage MPPT. Quand le
   démarrage est atteint (`demarrage_conforme`), la phrase nomme le seuil réellement manqué. */
function phraseDuSeuil(c) {
  const phrase = phraseChaine(c)
  if (c.vmp_chaud_conforme !== false || c.demarrage_conforme !== true) return phrase
  return phrase.replace(`< démarrage ${volts(c.demarrage_v)}`,
    `< bas de plage MPPT ${volts(c.mppt_min_v)} (démarrage ${volts(c.demarrage_v)} atteint)`)
}

/** Les phrases des seules chaînes `numeros` (affectées dans la session), dans l'ordre du serveur. */
export const phrasesAffectation = (chaines, numeros) => (Array.isArray(chaines) ? chaines : [])
  .filter((c) => numeros.has(c.chaine)).map(phraseDuSeuil)

/* ACAL725 — le drapeau « optimiseur » PAR MODULE (`affectation_manuelle[].optimiseur`, ACAL733) : vrai, faux,
   ou ABSENT (le module suit le produit déclaré pour le document) — jamais `null` envoyé. */

/** Le drapeau servi d'une ligne : `true`/`false`, ou `undefined` quand le serveur n'en porte pas. */
export function drapeauOptimiseur(ligne) {
  return typeof ligne?.optimiseur === 'boolean' ? ligne.optimiseur : undefined
}

/**
 * Le geste « marquer une LISTE de modules » : chaque ligne `{module, chaine, mppt, onduleur}` ressort avec
 * `optimiseur: valeur` (booléen) — ou SANS la clé quand `valeur` n'est pas un booléen.
 */
export function marquerModules(modules, valeur) {
  return (modules || []).map(({ module, chaine = null, mppt = null, onduleur = null }) => (
    typeof valeur === 'boolean'
      ? { module, chaine, mppt, onduleur, optimiseur: valeur }
      : { module, chaine, mppt, onduleur }))
}

/**
 * ACAL1509 — l'affectation COMPLÈTE à écrire : la table affichée (automatique comprise) sert de base, les lignes
 * déjà proposées (manuelles, éditions, obsolètes gardées) passent par-dessus, puis les modules marqués. Écrire
 * seulement les modules marqués laissait le serveur avec 6 modules en chaîne 1 (« minimum 9 »).
 */
export function affectationComplete(lignes, proposees, marques) {
  const parModule = new Map((lignes || []).map((l) => [l.module, marquerModules([l], drapeauOptimiseur(l))[0]]))
  for (const l of proposees || []) parModule.set(l.module, l)
  for (const l of marques || []) parModule.set(l.module, l)
  return Array.from(parModule.values())
}

/**
 * Lot 51 (point 4) — un onduleur saisi qui n'existe pas est dit AVANT le clic, avec la règle et la phrase du
 * serveur (`services/bornes_affectation.py::refus_numeros`) : le numéro est borné par le nombre d'onduleurs SERVI
 * (`electrique.onduleurs[0].nombre`, la même évaluation que la borne serveur). Nombre non servi : aucune phrase
 * (le serveur ne borne pas non plus). Une phrase par chaîne ; le numéro tapé n'est ni changé ni arrondi.
 */
export function onduleursInexistants(lignes, nombre, affiches = new Map()) {
  if (!Number.isInteger(nombre) || nombre < 1) return []
  const choix = nombre === 1 ? 'choisissez 1' : nombre === 2 ? 'choisissez 1 ou 2' : `choisissez un numéro de 1 à ${nombre}`
  const compte = nombre === 1 ? 'n\'en compte qu\'un' : `n'en compte que ${nombre}`
  const phrases = new Map()
  for (const { chaine, onduleur } of lignes || []) {
    if (chaine == null || onduleur == null || (onduleur >= 1 && onduleur <= nombre) || phrases.has(chaine)) continue
    phrases.set(chaine, `Chaîne ${affiches.get(chaine) ?? chaine} : l'onduleur ${onduleur} n'existe pas, le matériel désigné ${compte} : ${choix}.`)
  }
  return [...phrases.values()]
}

/* D-ACAL-315 (« sans trou ») — le numéro AFFICHÉ d'une chaîne est servi (`chaine_affichee`) ; `chaine` reste
   l'identifiant des clés et de ce qui est enregistré. */

/** `Map(identifiant → numéro affiché)` d'une table de lignes. */
export function numerosAffiches(lignes) {
  return new Map((lignes || []).filter((l) => l?.chaine != null).map((l) => [l.chaine, l.chaine_affichee ?? l.chaine]))
}

/** L'APERÇU d'une proposition non enregistrée : la même règle que le serveur (rang 1..n des identifiants). */
export function renumeroter(lignes) {
  const ids = [...new Set(lignes.map((l) => l.chaine).filter((n) => n != null))].sort((a, b) => a - b)
  const rangs = new Map(ids.map((n, i) => [n, i + 1]))
  return lignes.map((l) => (l.chaine == null ? { ...l, chaine_affichee: null } : { ...l, chaine_affichee: rangs.get(l.chaine) }))
}

/** L'identifiant de la chaîne que l'utilisateur TAPE (il tape un numéro AFFICHÉ) ; au-delà de la dernière, un
    identifiant libre. */
export function identifiantDeNumero(lignes, numero) {
  const affiches = numerosAffiches(lignes)
  for (const [id, affiche] of affiches) if (affiche === numero) return id
  return affiches.size === 0 ? numero : Math.max(...affiches.keys()) + numero - affiches.size
}

/** Clé de groupe d'une ligne. `null` = module non affecté (gris). */
export function cleGroupe(ligne, mode) {
  if (mode === 'chaine') return ligne.chaine == null ? null : `c${ligne.chaine}`
  if (ligne.mppt == null) return null
  return `o${ligne.onduleur ?? 1}m${ligne.mppt}`
}

/** Libellé lisible d'un groupe, pour la légende. */
export function libelleGroupe(ligne, mode) {
  if (mode === 'chaine') {
    return ligne.chaine == null ? 'Non affecté' : `Chaîne ${ligne.chaine_affichee ?? ligne.chaine}`
  }
  if (ligne.mppt == null) return 'Non affecté'
  return ligne.onduleur == null
    ? `MPPT ${ligne.mppt}`
    : `Onduleur ${ligne.onduleur} — MPPT ${ligne.mppt}`
}

/**
 * `module -> couleur` + légende, construits sur la SEULE table servie.
 * Ordre de première apparition, « Non affecté » en dernier — comme CAL126.
 */
export function couleurParModule(lignes, mode) {
  const couleurs = new Map()
  const parCle = new Map()
  const ordre = []
  for (const ligne of lignes || []) {
    if (!ligne || typeof ligne.module !== 'string') continue
    const cle = cleGroupe(ligne, mode)
    let entree = parCle.get(cle)
    if (!entree) {
      // ACAL324 — la pastille du groupe prend la couleur SERVIE par sa
      // première ligne (ordre de première apparition, comme le serveur).
      const couleur = couleurServie(ligne, mode)
      entree = { cle, libelle: libelleGroupe(ligne, mode), couleur, nombre: 0 }
      parCle.set(cle, entree)
      ordre.push(cle)
    }
    entree.nombre += 1
    couleurs.set(ligne.module, couleurServie(ligne, mode) || entree.couleur)
  }
  const legende = ordre
    .map((c) => parCle.get(c))
    .sort((a, b) => (a.cle === null ? 1 : 0) - (b.cle === null ? 1 : 0))
  return { couleurs, legende }
}

/* P100-04 — LA GRILLE SUIT LE TOIT DESSINÉ. Les centres (`zones[].geometry.panels[].cx/cy`, mètres, x vers l'est,
   y vers le nord) viennent du document enregistré ; les clés sont celles du serveur (`cle_de_pan` « zone.id » ou
   « PAN-<rang> », `cle_de_module` « <pan>#<n> », `n` = le numéro stable s'il est porté par tous, sinon le rang). */
const TOLERANCE_RANGEE_M = 0.25

export function positionsDesModules(document) {
  const positions = new Map()
  const zones = document?.zones ?? document?.areas ?? document?.pans
  if (!Array.isArray(zones)) return positions
  zones.forEach((zone, rangZone) => {
    const panneaux = zone?.geometry?.panels
    if (!Array.isArray(panneaux)) return
    const numeros = panneaux.map((p) => p?.n)
    const stables = numeros.every((n) => Number.isInteger(n) && n > 0) && new Set(numeros).size === numeros.length
    // Le côté vers lequel le pan regarde va en BAS de la grille (plein sud → nord en haut, comme le plan).
    const azimut = Number.isFinite(zone.geometry.azimuthDeg) ? zone.geometry.azimuthDeg : 180
    const a = (azimut * Math.PI) / 180
    const cle = String(zone.id || `PAN-${rangZone + 1}`)
    panneaux.forEach((p, i) => {
      if (!Number.isFinite(p?.cx) || !Number.isFinite(p?.cy)) return
      positions.set(`${cle}#${stables ? numeros[i] : i + 1}`, {
        u: p.cy * Math.sin(a) - p.cx * Math.cos(a),
        v: p.cx * Math.sin(a) + p.cy * Math.cos(a),
      })
    })
  })
  return positions
}

/** Rang et colonne (dès 1) de chaque module d'un groupe, ou `null` dès qu'UN module n'a pas de position connue. */
export function grilleDesModules(modules, positions) {
  if (!modules.length || modules.some((m) => !positions.has(m))) return null
  const tries = modules.map((module) => ({ module, ...positions.get(module) })).sort((x, y) => x.v - y.v)
  const rangees = []
  tries.forEach((t) => {
    const derniere = rangees[rangees.length - 1]
    if (derniere && t.v - derniere[0].v <= TOLERANCE_RANGEE_M) derniere.push(t)
    else rangees.push([t])
  })
  rangees.forEach((r) => r.sort((x, y) => x.u - y.u))
  const ecarts = rangees.flatMap((r) => r.slice(1).map((t, i) => t.u - r[i].u)).filter((e) => e > TOLERANCE_RANGEE_M)
  const pas = ecarts.length ? ecarts.reduce((min, e) => Math.min(min, e), ecarts[0]) : 1
  const gauche = tries.reduce((min, t) => Math.min(min, t.u), tries[0].u)
  const cases = new Map()
  let colonnes = 1
  rangees.forEach((r, indice) => {
    let precedente = 0
    r.forEach((t) => {
      // Un trou (obstacle, allée) laisse une colonne vide ; deux modules ne partagent jamais une case.
      precedente = Math.max(precedente + 1, Math.round((t.u - gauche) / pas) + 1)
      cases.set(t.module, { rang: indice + 1, colonne: precedente })
      colonnes = Math.max(colonnes, precedente)
    })
  })
  return { cases, colonnes }
}
