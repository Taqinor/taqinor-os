/* ============================================================================
   ACAL25 (C-ACAL-034) — UNE SEULE FONCTION DE SURFACE DE POSE POUR TERRAIN ET
   OMBRIÈRE.
   ----------------------------------------------------------------------------
   Constat : `documentTerrain` (champ au sol) persistait le module, mais
   `documentOmbriere` non — ni `moduleLongM`/`moduleCourtM`/`moduleWc`/
   `modulesParTable`, ni l'allée : à la réouverture, ces champs revenaient vides
   et « Générer le devis » composait au repli 550 W / kWc 0. Le correctif de
   `documentTerrain` (ERR-QAH-CALEPINAGE-SOL-MODULE-NON-PERSISTE) n'avait pas
   été généralisé. Deux copies divergentes d'un même aller-retour.

   Ce module est l'UNIQUE aller-retour saisie ⇄ surface persistée :
   * `documentSurfacePose(saisie, reponse, kind)` — la surface (`poseSurfaces[]`,
     contrat `roof_layout_v2.schema.json $defs.poseSurface`) ;
   * `saisieDepuisSurface(surface)` — la saisie d'ORIGINE, relue d'une surface ;
   * `reponseDepuisSurface(surface)` — le plan du moteur déjà calculé, réaffiché
     sans être refait.
   Tout ce qui vient du moteur est recopié tel quel sous `engine` ; rien n'y est
   recalculé. Persister puis rouvrir puis persister sans toucher à rien rend
   la MÊME surface, octet pour octet.

   Les fonctions pures de mesure (`nombre`, `pasMesure`, `tauxOccupation`,
   `contourTerrain`…) vivent ICI — `ModeTerrain.jsx` les ré-exporte.
   ========================================================================== */

/** Une saisie numérique, ou `null` — jamais un 0 de remplacement. */
export function nombre(brut) {
  if (brut === null || brut === undefined || brut === '') return null
  const v = Number(brut)
  return Number.isFinite(v) ? v : null
}

/**
 * CAL89 — le PAS INTER-RANGÉES, MESURÉ sur les rangées que le moteur a posées.
 * Le plus petit écart entre deux `y0` consécutifs distincts. Moins de deux
 * rangées ⇒ `null` : non mesurable, et on ne le remplace pas.
 */
export function pasMesure(rangees) {
  const y = Array.from(
    new Set((rangees ?? [])
      .map((r) => Number(r?.y0))
      .filter((v) => Number.isFinite(v))),
  ).sort((a, b) => a - b)
  if (y.length < 2) return null
  let min = Infinity
  for (let i = 1; i < y.length; i += 1) min = Math.min(min, y[i] - y[i - 1])
  return Number.isFinite(min) && min > 0 ? min : null
}

/** La phrase du placeur (`scene3d`) quand il ne lit pas deux rangées sur le plan qu'on lui donne. */
const PREFIXE_PAS_NON_MESURABLE = 'pas inter-rangées non mesurable'

/**
 * Un plan RELU n'a plus ses rangées : le placeur ne voit que ce plan et publie « pas inter-rangées non mesurable
 * (moins de deux rangées posées) », alors que l'écran affiche le pas mesuré à l'enregistrement (`_pasRecharge`).
 * Deux phrases contradictoires sur le même champ : quand le pas est connu, cette phrase-là est retirée de `nonMesure`
 * (le reste est inchangé) et le pas connu est reporté sur le champ. Pas connu absent ⇒ le champ est rendu tel quel.
 */
export function champAvecPasConnu(champ, pas) {
  if (!champ || !Array.isArray(champ.nonMesure) || !Number.isFinite(pas)) return champ
  return {
    ...champ,
    pasInterRangeeM: champ.pasInterRangeeM ?? pas,
    nonMesure: champ.nonMesure.filter((m) => !String(m).startsWith(PREFIXE_PAS_NON_MESURABLE)),
  }
}

/** Emprise totale (m²) des tables RENDUES par le moteur. */
export function empriseTablesM2(tables) {
  return (tables ?? []).reduce((acc, t) => {
    const l = Math.abs(Number(t?.x1) - Number(t?.x0))
    const p = Math.abs(Number(t?.y1) - Number(t?.y0))
    return Number.isFinite(l) && Number.isFinite(p) ? acc + l * p : acc
  }, 0)
}

/**
 * CAL89 — le TAUX D'OCCUPATION DU SOL (GCR), une SORTIE : emprises des tables
 * du moteur ÷ surface du terrain. L'un des deux termes manque ⇒ `null`.
 */
export function tauxOccupation(tables, aireTerrainM2) {
  const aire = nombre(aireTerrainM2)
  if (aire === null || aire <= 0) return null
  const emprise = empriseTablesM2(tables)
  if (!emprise) return null
  return emprise / aire
}

/** Le contour métrique du terrain, depuis les dimensions SAISIES. */
export function contourTerrain(largeurM, profondeurM) {
  const l = nombre(largeurM)
  const p = nombre(profondeurM)
  if (l === null || p === null || l <= 0 || p <= 0) return null
  return [[0, 0], [l, 0], [l, p], [0, p]]
}

export const KIND_SOL = 'sol'

/**
 * ACAL2073 — un champ au sol TRACÉ sur la carte : le marqueur persisté est `vertices` (contrat poseSurface : « présent
 * quand le terrain a été tracé sur la carte ») ; un rectangle largeur × profondeur n'en écrit jamais.
 */
export function estSurfaceTracee(surface) {
  return Boolean(surface) && surface.kind === KIND_SOL && Array.isArray(surface.vertices) && surface.vertices.length >= 3
}

/**
 * ACAL2073 — le contour MÉTRIQUE d'un champ tracé (`contourM`, le repère du moteur), ou `null` : pas tracé, ou moins
 * de trois sommets lisibles. Jamais un rectangle de remplacement.
 */
export function contourTraceM(surface) {
  if (!estSurfaceTracee(surface) || !Array.isArray(surface.contourM)) return null
  const contour = surface.contourM.map((p) => [Number(p?.[0]), Number(p?.[1])])
  if (contour.length < 3 || !contour.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return null
  return contour
}
export const KIND_OMBRIERE = 'ombriere'

/**
 * ENF19 — la fin de saisie commune au champ au sol et à l'ombrière : le module
 * (dimensions, puissance, modules par table) et l'allée imposée entre rangées.
 * Vide ⇒ rien n'est envoyé au moteur, aucune valeur par défaut inventée.
 */
export const SAISIE_MODULE_VIDE = {
  moduleLongM: '',
  moduleCourtM: '',
  puissanceWc: '',
  modulesParTable: '',
  alleeM: '',
}

const PAR_DEFAUT = {
  [KIND_SOL]: { repere: 'TERRAIN', label: 'Champ au sol' },
  [KIND_OMBRIERE]: { repere: 'OMBRIERE', label: 'Ombrière' },
}

/**
 * Les clés de saisie qui ENTRENT dans la demande du moteur : qu'une seule
 * change et le plan calculé ne correspond plus à la saisie. `flowAzimuthDeg`
 * (ombrière) est l'azimut d'empilement envoyé au moteur.
 */
export const CLES_ENTREE_MOTEUR = [
  'largeurM', 'profondeurM', 'rowAzimuthDeg', 'flowAzimuthDeg', 'tiltDeg',
  'moduleLongM', 'moduleCourtM', 'puissanceWc', 'modulesParTable', 'alleeM',
]

/** `true` si changer le champ `cle` rend le plan du moteur périmé. */
export function entreeMoteurChangee(cle) {
  return CLES_ENTREE_MOTEUR.includes(cle)
}

/**
 * Lot 25 — le marqueur `engine.repereTables` (contrat arrêté) : « les tables de cette surface sont dans le repère des
 * rangées », c.-à-d. `contourM` tourné par `versRepereRangees(·, ·, rowAzimuthDeg)`. Écrit SEULEMENT quand la demande
 * envoyée au moteur a réellement été tournée ; la réponse le porte alors sous la clé d'écran `_repereTables` (posée par
 * l'appelant du moteur, relue d'une surface par `reponseDepuisSurface`). Absent : aucune rotation, comme avant le lot.
 */
export const REPERE_RANGEES = 'rangees'

/** Le bloc `engine` : tout ce que le moteur a rendu, recopié sans calcul. */
function blocMoteur(reponse, aire) {
  const plan = (reponse?.plans ?? [])[0] ?? null
  const tables = plan?.tables ?? []
  return {
    modules: Number.isFinite(Number(plan?.modules)) ? Number(plan.modules) : null,
    // Un plan RELU n'a plus ses rangées : le pas mesuré à l'enregistrement
    // revient par `_pasRecharge` (jamais recalculé, jamais perdu).
    rowPitchM: pasMesure(plan?.rangees) ?? reponse?._pasRecharge ?? null,
    tables,
    groundCoverageRatio: tauxOccupation(tables, aire),
    versionMoteur: reponse?.version_moteur ?? null,
    hashEntree: reponse?.hash_entree ?? null,
    // Lot 25 — jamais une clé vide : un document sans marqueur reste octet-identique à celui d'avant.
    ...(reponse?._repereTables === REPERE_RANGEES ? { repereTables: REPERE_RANGEES } : {}),
  }
}

/**
 * La surface de pose PERSISTÉE (`poseSurfaces[]`), pour un champ au sol
 * (`kind: 'sol'`) ou une ombrière (`kind: 'ombriere'`). Aucune clé de
 * structure, de charge ni de prix : le contrat n'en déclare aucune.
 */
export function documentSurfacePose(saisie, reponse, kind, surfaceEnregistree = null) {
  const defauts = PAR_DEFAUT[kind] ?? PAR_DEFAUT[KIND_SOL]
  // ACAL2073 (« Garder le contour », 15/12/2026) — un champ au sol TRACÉ garde son contour, ses sommets et sa vraie
  // surface : le plan a été posé DANS ce contour (`demandeMoteur`), jamais dans le rectangle largeur × profondeur.
  const trace = kind === KIND_SOL ? contourTraceM(surfaceEnregistree) : null
  const aireTracee = trace ? nombre(surfaceEnregistree.areaM2) : null
  const contour = trace ?? contourTerrain(saisie.largeurM, saisie.profondeurM)
  const aire = trace ? aireTracee : (contour ? nombre(saisie.largeurM) * nombre(saisie.profondeurM) : null)
  const module = {
    moduleLongM: nombre(saisie.moduleLongM),
    moduleCourtM: nombre(saisie.moduleCourtM),
    moduleWc: nombre(saisie.puissanceWc),
    modulesParTable: nombre(saisie.modulesParTable),
    alleeM: nombre(saisie.alleeM),
  }
  const engine = blocMoteur(reponse, aire)
  if (kind === KIND_OMBRIERE) {
    return {
      kind,
      id: saisie.repere || defauts.repere,
      label: saisie.label || defauts.label,
      buildingId: saisie.buildingId || '',
      contourM: contour ?? [],
      areaM2: aire,
      tiltDeg: nombre(saisie.tiltDeg),
      clearHeightM: nombre(saisie.clearHeightM),
      flowAzimuthDeg: nombre(saisie.flowAzimuthDeg),
      rowAzimuthDeg: nombre(saisie.flowAzimuthDeg),
      ...module,
      engine,
    }
  }
  return {
    kind: KIND_SOL,
    id: saisie.repere || defauts.repere,
    label: saisie.label || defauts.label,
    contourM: contour ?? [],
    areaM2: aire,
    ...(trace ? { vertices: surfaceEnregistree.vertices } : {}),
    terrainSlopeDeg: nombre(saisie.penteTerrainDeg),
    rowAzimuthDeg: nombre(saisie.rowAzimuthDeg),
    tiltDeg: nombre(saisie.tiltDeg),
    ...module,
    engine,
  }
}

const texte = (v) => (v === null || v === undefined ? undefined : String(v))

/** Cotes [largeur, profondeur] d'un contour de 4 coins en rectangle droit, posé en [0,0]
 *  (formulaire) ou centré (contour tracé, arrondi au mm) ; sinon `null`. */
function cotesRectangle(contour) {
  if (contour.length !== 4) return null
  const [a, b, c, d] = contour
  if (![a, b, c, d].every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return null
  const egal = (x, y) => Math.abs(x - y) < 1e-3
  if (!(egal(a[1], b[1]) && egal(b[0], c[0]) && egal(c[1], d[1]) && egal(d[0], a[0]))) return null
  const l = Math.abs(b[0] - a[0])
  const p = Math.abs(c[1] - b[1])
  if (!(l > 0 && p > 0)) return null
  const mm = (v) => String(Math.round(v * 1000) / 1000)
  return a[0] === 0 && a[1] === 0 ? [String(l), String(p)] : [mm(l), mm(p)]
}

/**
 * La saisie d'ORIGINE relue d'une surface persistée (champs texte des
 * formulaires). Une valeur absente de la surface n'apparaît PAS dans le
 * résultat : la saisie courante reste, jamais écrasée par un « vide ».
 */
export function saisieDepuisSurface(surface) {
  const s = surface ?? {}
  const contour = Array.isArray(s.contourM) ? s.contourM : []
  const cotes = cotesRectangle(contour)
  const brut = {
    repere: s.id,
    label: s.label,
    buildingId: s.buildingId,
    largeurM: cotes?.[0],
    profondeurM: cotes?.[1],
    penteTerrainDeg: texte(s.terrainSlopeDeg),
    rowAzimuthDeg: s.kind === KIND_OMBRIERE ? undefined : texte(s.rowAzimuthDeg),
    flowAzimuthDeg: texte(s.flowAzimuthDeg),
    clearHeightM: texte(s.clearHeightM),
    tiltDeg: texte(s.tiltDeg),
    moduleLongM: texte(s.moduleLongM),
    moduleCourtM: texte(s.moduleCourtM),
    puissanceWc: texte(s.moduleWc),
    modulesParTable: texte(s.modulesParTable),
    alleeM: texte(s.alleeM),
  }
  const saisie = {}
  for (const [cle, valeur] of Object.entries(brut)) {
    if (valeur !== undefined) saisie[cle] = valeur
  }
  return saisie
}

/** Le plan du moteur RELU d'une surface : réaffiché tel quel, jamais refait. */
export function reponseDepuisSurface(surface) {
  const engine = surface?.engine ?? {}
  return {
    plans: [{ modules: engine.modules ?? null, tables: engine.tables ?? [] }],
    version_moteur: engine.versionMoteur ?? null,
    hash_entree: engine.hashEntree ?? null,
    _pasRecharge: engine.rowPitchM ?? null,
    // Lot 25 — le marqueur relu repart avec le plan : réenregistrer sans recalculer le garde, son absence aussi.
    ...(engine.repereTables === REPERE_RANGEES ? { _repereTables: REPERE_RANGEES } : {}),
  }
}

/** Les surfaces d'un genre, dans l'ordre du document. */
export function surfacesDuGenre(surfaces, kind) {
  return (Array.isArray(surfaces) ? surfaces : []).filter((s) => s?.kind === kind)
}

/**
 * Remplace la surface de MÊME genre et de MÊME id (à sa place, l'ordre du
 * document ne bouge pas) ; sinon l'ajoute en fin. Les autres surfaces — d'un
 * autre genre ou d'un autre id — ne sont JAMAIS touchées.
 */
export function remplacerSurface(surfaces, surface) {
  const liste = Array.isArray(surfaces) ? surfaces : []
  const rang = liste.findIndex((s) => s?.kind === surface.kind && (s?.id ?? '') === surface.id)
  if (rang < 0) return [...liste, surface]
  return liste.map((s, i) => (i === rang ? surface : s))
}

/** La liste SANS la surface (genre + id) ; le reste est rendu tel quel. */
export function retirerSurface(surfaces, kind, id) {
  return (Array.isArray(surfaces) ? surfaces : [])
    .filter((s) => !(s?.kind === kind && (s?.id ?? '') === id))
}

/** Un repère libre pour une NOUVELLE surface du genre (`TERRAIN`, `TERRAIN-2`…). */
export function repereLibre(surfaces, kind) {
  const base = (PAR_DEFAUT[kind] ?? PAR_DEFAUT[KIND_SOL]).repere
  const pris = new Set(surfacesDuGenre(surfaces, kind).map((s) => s.id))
  if (!pris.has(base)) return base
  for (let n = 2; ; n += 1) {
    if (!pris.has(`${base}-${n}`)) return `${base}-${n}`
  }
}

/* ============================================================================
   T4-U4-016 / T4-U4-024 / T4-U4-018 — UN SEUL COMPTE DE LA POSE : pans de toit + champs au sol + ombrières.
   ----------------------------------------------------------------------------
   La barre du projet disait « 28 panneaux » après l'ombrière enregistrée (total 44), « 12 » en éditant le pan
   (sans les 44 du sol et de l'ombrière), l'ancien total juste après l'enregistrement. Ce compte se LIT sur le
   document (celui que l'atelier sérialise, ou celui que le serveur sert) : `zones[].geometry.{count,kwc}` pour les
   pans tracés, `poseSurfaces[].engine.modules` × `moduleWc` pour les surfaces. Rien n'est recalculé : un kWc qui ne
   peut pas être dit (une surface sans puissance de module saisie) rend `kwc: null`, jamais une valeur supposée.
   ========================================================================== */

const LIBELLE_GENRE = { [KIND_SOL]: 'Champ au sol', [KIND_OMBRIERE]: 'Ombrière', facade: 'Façade' }

/** Un pan TRACÉ : un pan dont le contour est listé avec moins de trois sommets (le pan vide d'un calepinage neuf, ou
    resté vide à côté d'un champ au sol) n'est ni compté ni affiché ; une zone sans liste de sommets reste comptée. */
export function estPanTrace(zone) {
  return !(Array.isArray(zone?.vertices) && zone.vertices.length < 3)
}

/** L93F-11 — une somme de puissances au watt, comme le serveur (`geometrie.py`, trois décimales) : 21,45 + 6,435 donnait
    27,884999… et « 27,88 » à côté du « 27,89 » de l'en-tête. */
const auWatt = (kwc) => (kwc === null ? null : Math.round(kwc * 1000) / 1000)

/** `{ panneaux, kwc, toit: {panneaux, kwc}, surfaces: [{kind, id, libelle, modules, kwc}] }`, ou `null` sans document. */
export function totalPose(layout) {
  if (!layout || typeof layout !== 'object') return null
  const toit = { panneaux: 0, kwc: 0 }
  for (const zone of Array.isArray(layout.zones) ? layout.zones : []) {
    // ACAL1749 (D5) — le compte d'un pan comme le serveur (`ventes/domain/geometrie.py::pans_du_document`, la liste des
    // calepinages) : les modules POSÉS (`geometry.panels`) d'abord, `geometry.count` à défaut. Le kWc du document décrit
    // `count` : il n'est dit que si `count` est ce compte posé (jamais celui d'un autre nombre de modules).
    const posees = Array.isArray(zone?.geometry?.panels) ? zone.geometry.panels.length : null
    const declare = Number(zone?.geometry?.count)
    const count = posees ?? declare
    if (!estPanTrace(zone) || !(count > 0)) continue
    toit.panneaux += count
    const kwc = posees == null || posees === declare ? Number(zone.geometry.kwc) : NaN
    toit.kwc = toit.kwc === null || !Number.isFinite(kwc) ? null : toit.kwc + kwc
  }
  toit.kwc = auWatt(toit.kwc)
  const surfaces = (Array.isArray(layout.poseSurfaces) ? layout.poseSurfaces : [])
    .map((s) => {
      const modules = Number(s?.engine?.modules)
      const wc = Number(s?.moduleWc)
      return {
        kind: s?.kind ?? null,
        id: s?.id ?? null,
        libelle: (typeof s?.label === 'string' && s.label.trim()) || LIBELLE_GENRE[s?.kind] || 'Surface de pose',
        modules: modules > 0 ? modules : 0,
        kwc: modules > 0 && wc > 0 ? (modules * wc) / 1000 : (modules > 0 ? null : 0),
      }
    })
    .filter((s) => s.modules > 0)
  const kwcs = [toit.kwc, ...surfaces.map((s) => s.kwc)]
  return {
    panneaux: toit.panneaux + surfaces.reduce((n, s) => n + s.modules, 0),
    kwc: kwcs.some((k) => k === null) ? null : auWatt(kwcs.reduce((a, k) => a + k, 0)),
    toit,
    surfaces,
  }
}
