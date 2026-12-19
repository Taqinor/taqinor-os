// Fabrique de dossiers de rejeu — la TABLE des formes (lue par fabrique-dossiers.mjs).
//
// Ce fichier n'est PAS un rejeu et n'appelle aucune route : il décrit, une entrée par clé, le dossier
// que la fabrique doit trouver ou créer (lead « REJEU <clé> », calepinage du même nom, document de
// toiture, matériel électrique, plan de fond) et ce qu'elle RELIT pour dire que la forme est tenue.
// Pour ajouter une forme : une entrée de plus dans FORMES, rien d'autre (voir fabrique-carte.md).
//
// Toutes les clés du document viennent du contrat
// backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json (on part de son
// `exemple`, comme frontend/e2e/calepinage-perf.spec.js::documentA500, et on retire ce qui n'est vrai
// que pour l'exemple). Aucun chiffre de production, d'économie ou d'ombrage n'est écrit : seuls les
// comptes posés, les dimensions tracées et les saisies de la forme le sont.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ICI = dirname(fileURLToPath(import.meta.url))
const SCHEMA = join(ICI, '../../../backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json')

/** Préfixe commun du nom du lead et du titre du calepinage : c'est lui que la fabrique recherche. */
export const PREFIXE = 'REJEU'
export const titreDe = (cle) => `${PREFIXE} ${cle}`

// ── Géométrie : mètres locaux (x vers l'est, y vers le nord) autour de l'épingle de l'exemple ──
// Même conversion que frontend/e2e/calepinage-perf.spec.js (ORIGINE, DEG2M, versLngLat).
export const ORIGINE = [-7.6, 33.5]
const DEG2M = (Math.PI / 180) * 6378137
const COS = Math.cos((ORIGINE[1] * Math.PI) / 180)
export const versLngLat = (x, y) => [ORIGINE[0] + x / (DEG2M * COS), ORIGINE[1] + y / DEG2M]
export const versMetres = ([lng, lat]) => [(lng - ORIGINE[0]) * DEG2M * COS, (lat - ORIGINE[1]) * DEG2M]

/** Module de l'exemple du contrat (poseSurfaces[0] : 2,384 × 1,134 m), posé en portrait : 1,134 m est-ouest. */
const MODULE_LONG_M = 2.384
const MODULE_COURT_M = 1.134

/** Rangées de modules centrées sur (x0, y0) : `cols` par rangée au pas `pasX`, `rangs` rangées au pas `pasY`. */
export function rangees(cols, rangs, { pasX = 1.2, pasY = 2.5, x0 = 0, y0 = 0 } = {}) {
  const sortie = []
  for (let r = 0; r < rangs; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      sortie.push({ cx: x0 + (c - (cols - 1) / 2) * pasX, cy: y0 + (r - (rangs - 1) / 2) * pasY, rangee: String.fromCharCode(65 + r) })
    }
  }
  return sortie
}

const rect = (largeur, profondeur, x0 = 0, y0 = 0) => [
  [x0 - largeur / 2, y0 - profondeur / 2], [x0 + largeur / 2, y0 - profondeur / 2],
  [x0 + largeur / 2, y0 + profondeur / 2], [x0 - largeur / 2, y0 + profondeur / 2],
]

/** Obstacle de toit (contrat : `zones[].obstacles[]` — lengthM nord-sud, widthM est-ouest, heightM saisie). */
export function obstacle({ id, type, x, y, longueurM, largeurM, hauteurM }) {
  const [centerLng, centerLat] = versLngLat(x, y)
  return { id, centerLng, centerLat, lengthM: longueurM, widthM: largeurM, type, heightM: hauteurM, provenance: 'RELEVE' }
}

/**
 * Un pan de toit (contrat : `zones[]`). `sommetsM` en mètres locaux ; `modules` = sortie de `rangees()`.
 * Placement LIBRE (`geometry.mode: 'free'`, PV30) : les centres sont posés tels quels, en mètres autour de
 * `geometry.origin`, exactement comme calepinage-perf.spec.js::documentA500.
 */
export function pan({ id, label, sommetsM, azimut = 180, pente = 15, plat = false, besoin, modules = [], obstacles = [],
  existant = false, pitchSource = null, moduleId = null, sansBesoin = false }) {
  const zone = {
    id, label, buildingId: 'bat-1',
    vertices: sommetsM.map(([x, y]) => versLngLat(x, y)),
    obstacles,
    roofType: plat ? 'flat' : 'pitched',
    facingAzimuthDeg: azimut,
    facingManual: true,
    neededPanels: besoin ?? modules.length,
    neededAuto: false,
  }
  // `sansBesoin` : AUCUNE cible saisie (la cible vient alors de la facture du lead, E cible-estimee).
  if (sansBesoin) { delete zone.neededPanels; delete zone.neededAuto }
  if (!plat) zone.pitchDeg = pente
  if (existant) zone.existant = true
  if (pitchSource) zone.pitchSource = pitchSource
  if (modules.length) {
    zone.geometry = {
      azimuthDeg: azimut, tiltDeg: plat ? 0 : pente, family: 'south', flush: true,
      count: modules.length, poseManuelle: true, mode: 'free', origin: ORIGINE,
      panels: modules.map((m, i) => ({ cx: m.cx, cy: m.cy, n: i + 1, rangee: m.rangee })),
    }
    if (moduleId) zone.geometry.moduleId = moduleId
  }
  return zone
}

/** Champ au sol (contrat : `poseSurfaces[]` kind 'sol'). Le compte est `engine.modules` (lu par pans_du_document). */
export function champSol({ id, label, largeurM, profondeurM, modules, moduleWc = null }) {
  const contourM = [[0, 0], [largeurM, 0], [largeurM, profondeurM], [0, profondeurM]]
  return {
    kind: 'sol', id, label,
    vertices: contourM.map(([x, y]) => versLngLat(x - largeurM / 2, y - profondeurM / 2)),
    contourM, areaM2: largeurM * profondeurM, terrainSlopeDeg: null,
    rowAzimuthDeg: 180, tiltDeg: 20, moduleLongM: MODULE_LONG_M, moduleCourtM: MODULE_COURT_M,
    moduleWc, modulesParTable: 2, alleeM: 3,
    engine: { modules, hashEntree: null, tables: [] },
  }
}

/**
 * Ombrière (contrat : `poseSurfaces[]` kind 'ombriere'). Poteaux = `appuis {pasM, sectionM}` (CALX87) : leur
 * nombre est CALCULÉ par le serveur (fixation._positions_appuis), jamais écrit ici. `buildingId` la pose sur un pan.
 */
export function ombriere({ id, label, largeurM, profondeurM, modules, pasM, sectionM, x0 = 0, y0 = 0, buildingId = null }) {
  const contourM = [[0, 0], [largeurM, 0], [largeurM, profondeurM], [0, profondeurM]]
  const surface = {
    kind: 'ombriere', id, label,
    vertices: contourM.map(([x, y]) => versLngLat(x0 + x - largeurM / 2, y0 + y - profondeurM / 2)),
    contourM, areaM2: largeurM * profondeurM, terrainSlopeDeg: null,
    rowAzimuthDeg: 180, tiltDeg: 5, moduleLongM: MODULE_LONG_M, moduleCourtM: MODULE_COURT_M,
    moduleWc: null, modulesParTable: 2, clearHeightM: 2.5, appuis: { pasM, sectionM },
    engine: { modules, hashEntree: null, tables: [] },
  }
  if (buildingId) surface.buildingId = buildingId
  return surface
}

/**
 * Consommation SAISIE (contrat : `consumption`). `courbe24` en kWh/h ; `charges` ouvertes (services/courbe_charge.py).
 * Ce sont des saisies de la forme (comme la facture du lead), jamais un résultat de calcul.
 */
export function consommation({ methode, courbe24, charges, origine }) {
  const bloc = { methode, source: { origine, saisi_le: '2026-12-19' } }
  if (courbe24) bloc.courbe24 = courbe24
  if (charges) bloc.charges = charges
  return bloc
}
/** 33,4 kWh/jour saisis : 1,4 kWh/h de 8 h à 21 h (14 h), 1,38 kWh/h les 10 autres heures. */
export const COURBE_33_4 = Array.from({ length: 24 }, (_, h) => (h >= 8 && h <= 21 ? 1.4 : 1.38))

/** Module du document (contrat : `modules[]`, moduleDocument) relu sur la fiche choisie. */
export const moduleDuDocument = (id, m) => ({ id, produitId: m.produit, libelle: m.nom || `produit ${m.produit}`, pmaxWc: m.pmax_wc,
  longueurMm: null, largeurMm: null, epaisseurMm: null, poidsKg: null, sousChaines: null, source: 'fiche technique du catalogue' })

let exemple = null
/** L'`exemple` du contrat, débarrassé de tout ce qui n'est vrai que pour lui. */
function base() {
  if (exemple === null) exemple = JSON.parse(readFileSync(SCHEMA, 'utf8')).exemple
  const doc = structuredClone(exemple)
  // Listes vidées (même type que l'exemple) ; objets propres à l'exemple retirés (aucune clé requise à la racine).
  for (const cle of ['zones', 'poseSurfaces', 'environment', 'exclusionZones', 'measurements', 'shadeObstructions',
    'modules', 'reperesChantier']) {
    if (Array.isArray(doc[cle])) doc[cle] = []
    else delete doc[cle]
  }
  // underlay : pièce jointe 512 qui n'existe pas ; jeuReglages : préréglage 3 d'une autre société ; consumption,
  // billKwh, shading12x24, horizonProfile, scene, optimisation, choixConception, alleeTechnique, parcelle, battery :
  // saisies ou calculs de l'exemple ; devisId : devis de l'exemple ; electrical : repris vide ci-dessous.
  for (const cle of ['underlay', 'jeuReglages', 'consumption', 'billKwh', 'shading12x24', 'horizonProfile', 'scene',
    'optimisation', 'choixConception', 'alleeTechnique', 'parcelle', 'battery', 'devisId', 'imageCapture',
    'plafondsNumerotation', 'motifsPansVides']) delete doc[cle]
  doc.electrical = { equipements: [], cheminements: [] }
  doc.buildings = [{ id: 'bat-1', label: 'Bâtiment', hauteurM: null, etages: null, hauteurEtageM: null, source: null }]
  return doc
}

/**
 * Document de la forme. `wc` = Pmax LUE sur la fiche du module retenu (null : aucune puissance n'est écrite).
 * `retouche(doc)` ajoute ce que la forme seule porte (date de photo, hauteur de bâtiment…).
 */
export function documentRejeu({ mode, pans = [], surfaces = [], wc = null, retouche }) {
  const doc = base()
  doc.modePoseDeclare = mode
  doc.zones = pans
  doc.poseSurfaces = surfaces
  const sommets = [...pans.flatMap((z) => z.vertices), ...surfaces.flatMap((s) => s.vertices)]
  const lngs = sommets.map((p) => p[0])
  const lats = sommets.map((p) => p[1])
  const [lng0, lng1, lat0, lat1] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)]
  doc.outline = [[lat0, lng0], [lat0, lng1], [lat1, lng1], [lat1, lng0]]
  doc.pin = { lat: (lat0 + lat1) / 2, lng: (lng0 + lng1) / 2 }
  doc.repereAcquitte = { ...doc.pin }
  doc.activeAreaId = pans[0]?.id ?? surfaces[0]?.id ?? null
  const total = pans.reduce((s, z) => s + (z.geometry?.count || 0), 0) + surfaces.reduce((s, x) => s + (x.engine?.modules || 0), 0)
  doc.result = { panels: total }
  if (wc) {
    doc.panelWatt = wc
    doc.result.kwc = Math.round(total * wc) / 1000
    for (const z of pans) if (z.geometry) z.geometry.kwc = Math.round(z.geometry.count * wc) / 1000
    for (const s of surfaces) if (s.moduleWc === null || s.moduleWc === undefined) s.moduleWc = wc
  } else {
    delete doc.panelWatt
  }
  if (retouche) retouche(doc)
  return doc
}

// ── Relectures ──
const zoneDe = (doc, id) => (doc?.zones || []).find((z) => z.id === id) || null
const posesDe = (zone) => (zone?.geometry?.panels || []).length
const proche = (a, b, tol = 0.01) => typeof a === 'number' && Math.abs(a - b) <= tol

/** Largeur est-ouest et profondeur nord-sud d'un pan, recalculées depuis ses sommets [lng, lat] relus. */
export function dimensionsLues(zone) {
  const pts = (zone?.vertices || []).map(versMetres)
  if (!pts.length) return null
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  return { estOuestM: Math.round((Math.max(...xs) - Math.min(...xs)) * 1000) / 1000,
    nordSudM: Math.round((Math.max(...ys) - Math.min(...ys)) * 1000) / 1000 }
}

/** Marges libres gauche/droite de chaque rangée dans son pan (mètres, bord de module à bord de pan). */
export function margesDesRangees(zone) {
  const pts = (zone?.vertices || []).map(versMetres)
  const xs = pts.map((p) => p[0])
  const [gauche, droite] = [Math.min(...xs), Math.max(...xs)]
  const parRangee = {}
  for (const p of zone?.geometry?.panels || []) (parRangee[p.rangee] ||= []).push(p.cx)
  return Object.entries(parRangee).map(([rangee, cxs]) => ({
    rangee,
    gaucheM: Math.round((Math.min(...cxs) - MODULE_COURT_M / 2 - gauche) * 1000) / 1000,
    droiteM: Math.round((droite - Math.max(...cxs) - MODULE_COURT_M / 2) * 1000) / 1000,
  }))
}

/** Modules d'un pan rangés comme la primitive les nomme : `<id du pan>#<n>` (services/production.py::cle_de_module). */
export const cleModule = (zoneId, n) => `${zoneId}#${n}`

// ── La table ──
// Champs d'une forme :
//   cle, forme (texte exact, repris dans la carte)
//   lead                         { type_installation, facture_hiver (null : AUCUNE facture), ville, gps [lng, lat] }
//                                défaut : résidentiel, facture d'hiver 800, Casablanca, sans GPS
//   calepinage: false | 'vide'   false : lead seul ; 'vide' : calepinage créé, AUCUN document écrit
//   titreCalepinage              titre du calepinage s'il diffère du nom du lead (défaut : « REJEU <clé> »)
//   rapide: true                 né RAPIDE : POST ventes/devis/auto/ {lead} puis calepinages/depuis-modele/
//                                {devis_id} ; son document n'est JAMAIS écrit (un enregistrement le passe en complet)
//   document(ctx)                document de toiture ; ctx = { wc, choix } (wc : Pmax du module retenu ou null)
//   materiel                     { module: 'standard'|'fort_courant'|'pmax710'|'sans_vmp'|'deux',
//                                  onduleur: 'standard'|'entree_13a5'|'aucun', batterie: 'toute'|'dyness' }
//   entree(choix)                champs de plus de l'entrée électrique (protections, phases, batterie, hors_reseau)
//   affectation(doc)             lignes `affectation_manuelle` à écrire avec le matériel
//   plan: true                   un PNG de plan est téléversé en fond (calage laissé vide)
//   devis: 'brouillon'           POST calepinages/<id>/generer-devis/ (route existante) ; relu BROUILLON
//   a_faire                      ce qui reste à faire À LA MAIN (simulation : aucune route synchrone)
//   ecritPar                     script de rejeu qui ÉCRIT dans ce dossier : REFAIRE en crée une génération
//                                neuve (« REJEU <clé> #n »), jamais de suppression ni de remise par PATCH
//   alias                        même dossier qu'une autre clé (aucun script n'écrit dans la cible)
//   nonFabricable                raison : aucune route, la fabrique n'écrit rien pour cette clé
//   panneaux                     compte attendu en relecture serveur (`layout_nb_panneaux` du détail)
//   verifier(relu)               { ok, lu } ; relu = { doc, detail, entree, plan, lead, devis, choix }
const D = (cle) => ({ cle, titre: titreDe(cle) })
const SIMULER = 'lancer la simulation (bouton « Simuler », travail en file : aucune route synchrone) et attendre le résultat'

// Relectures communes.
const totalPoses = (doc) => (doc?.zones || []).reduce((s, z) => s + posesDe(z), 0)
  + (doc?.poseSurfaces || []).reduce((s, x) => s + (x.engine?.modules || 0), 0)
const verifPoses = (n, plus = () => ({ ok: true })) => (relu) => {
  const { ok, ...reste } = plus(relu)
  const lu = { poses: totalPoses(relu.doc), ...reste }
  return { ok: lu.poses === n && ok, lu }
}
const entreeLue = (relu) => relu.entree?.entree || {}
const leadLu = ({ lead }) => ({ type_installation: lead?.type_installation, facture_hiver: lead?.facture_hiver ?? null, ville: lead?.ville ?? null })
const sansFacture = (lead) => lead?.facture_hiver === null || lead?.facture_hiver === undefined || Number(lead.facture_hiver) === 0
const devisBrouillon = (relu) => ({ ok: relu.devis?.statut === 'brouillon', devis_statut: relu.devis?.statut ?? null })

// Pans types.
const unPan = ({ l = 8, p = 6, cols = 0, rangs = 1, mode = 'toiture_inclinee', retouche, ...opts } = {}) => ({ wc }) =>
  documentRejeu({ mode, wc, retouche,
    pans: [pan({ id: 'z1', label: opts.label || (opts.plat ? 'Toit' : 'Pan Sud'), sommetsM: rect(l, p), modules: cols ? rangees(cols, rangs, opts.pas) : [], ...opts })] })
const toitPlat = (l, p, opts = {}) => unPan({ l, p, plat: true, mode: 'toit_plat_fixe', ...opts })
const batterie = (choix, plus) => ({ batterie: { produit: choix.batterie.produit, packs: 1, ...plus } })
const HORS_RESEAU = { actif: true, jours_autonomie: 1 }
const ECRITS = {
  devisChampSol: 'lotA-devis-champ-sol', traceNeuf: 'lotA-trace-neuf-bureau', elecDossiers: 'lotB-electrique-dossiers',
  elecLecture: 'lotB-electrique-lecture', expertPose: 'lotB-expert-pose-bureau', ecrituresD: 'lotD-ecritures',
  pdfApi: 'lotD-pdf-api', telephone: 'lotE-telephone', resultatsO1: 'lotO1-resultats-gestes', toitO1: 'lotO1-toit-gestes',
  ecrituresO1: 'lotO1-ecritures', devisO2: 'lotO2-geste-devis-2047', socleO2: 'lotO2 (enregistrement depuis l’écran)',
}

const DE_PASSE = [
  {
    ...D('toit_plein_20'), ecritPar: ECRITS.ecrituresO1,
    forme: 'toit à un pan 8 × 12 m (sud, 15°), 20 panneaux posés en 4 rangées de 5 ; module 710 Wc du catalogue (Jinko de préférence) et onduleur du catalogue ; lead résidentiel, facture d’hiver 800',
    panneaux: 20,
    materiel: { module: 'pmax710', onduleur: 'standard' },
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(8, 12), modules: rangees(5, 4) })] }),
    verifier: (relu) => {
      const z = zoneDe(relu.doc, 'z1')
      const lu = { poses: posesDe(z), ...leadLu(relu), onduleur_produit: entreeLue(relu).onduleur_produit ?? null }
      return { ok: lu.poses === 20 && lu.type_installation === 'residentiel' && Number(lu.facture_hiver) > 0 && lu.onduleur_produit !== null, lu }
    },
  },
  {
    ...D('toit_etroit_1_sur_6'),
    forme: 'toit plat 3 × 1,5 m : 6 panneaux demandés (neededPanels), 1 posé ; module 710 Wc du catalogue (Jinko de préférence)',
    panneaux: 1,
    materiel: { module: 'pmax710', onduleur: 'aucun' },
    document: toitPlat(3, 1.5, { label: 'Toit étroit', besoin: 6, cols: 1 }),
    verifier: ({ doc, choix }) => {
      const z = zoneDe(doc, 'z1')
      const lu = { poses: posesDe(z), demandes: z?.neededPanels, roofType: z?.roofType, pmax_wc: choix?.module?.pmax_wc }
      return { ok: lu.poses === 1 && lu.demandes === 6 && lu.roofType === 'flat' && lu.pmax_wc === 710, lu }
    },
  },
  {
    ...D('toit_4_pans'),
    forme: 'toit à quatre pans 12 × 9 m, pente 25° : sud et nord trapèzes, est et ouest triangles ; 3 panneaux sur le pan sud',
    panneaux: 3,
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [
        pan({ id: 'z1', label: 'Pan Sud', pente: 25, azimut: 180, sommetsM: [[-6, -4.5], [6, -4.5], [1.5, 0], [-1.5, 0]],
          modules: rangees(3, 1, { y0: -2.8 }) }),
        pan({ id: 'z2', label: 'Pan Est', pente: 25, azimut: 90, sommetsM: [[6, -4.5], [6, 4.5], [1.5, 0]] }),
        pan({ id: 'z3', label: 'Pan Nord', pente: 25, azimut: 0, sommetsM: [[6, 4.5], [-6, 4.5], [-1.5, 0], [1.5, 0]] }),
        pan({ id: 'z4', label: 'Pan Ouest', pente: 25, azimut: 270, sommetsM: [[-6, 4.5], [-6, -4.5], [-1.5, 0]] }),
      ] }),
    verifier: ({ doc }) => {
      const zones = doc?.zones || []
      const lu = { pans: zones.length, azimuts: zones.map((z) => z.facingAzimuthDeg).sort((a, b) => a - b), posesSud: posesDe(zoneDe(doc, 'z1')) }
      return { ok: lu.pans === 4 && lu.azimuts.join(',') === '0,90,180,270' && lu.posesSud === 3, lu }
    },
  },
  {
    ...D('champ_sol_petit'), ecritPar: ECRITS.devisChampSol,
    forme: 'champ au sol 30 × 15 m (sud, tables à 20°), 50 modules (engine.modules)',
    panneaux: 50,
    document: () => documentRejeu({ mode: 'sol', surfaces: [champSol({ id: 'sol-1', label: 'Champ au sol', largeurM: 30, profondeurM: 15, modules: 50 })] }),
    verifier: ({ doc }) => {
      const s = (doc?.poseSurfaces || [])[0]
      const lu = { kind: s?.kind, modules: s?.engine?.modules, surfaceM2: s?.areaM2 }
      return { ok: lu.kind === 'sol' && lu.modules === 50, lu }
    },
  },
  {
    ...D('champ_sol_grand'),
    forme: 'champ au sol 80 × 55 m (sud, tables à 20°), 600 modules (engine.modules)',
    panneaux: 600,
    document: () => documentRejeu({ mode: 'sol', surfaces: [champSol({ id: 'sol-1', label: 'Champ au sol', largeurM: 80, profondeurM: 55, modules: 600 })] }),
    verifier: ({ doc }) => {
      const s = (doc?.poseSurfaces || [])[0]
      const lu = { kind: s?.kind, modules: s?.engine?.modules, surfaceM2: s?.areaM2 }
      return { ok: lu.kind === 'sol' && lu.modules === 600, lu }
    },
  },
  {
    ...D('pose_centree'),
    forme: 'pan 10 × 6 m (sud, 15°), 2 rangées de 5 modules centrées : même marge libre à gauche et à droite de chaque rangée',
    panneaux: 10,
    document: unPan({ l: 10, p: 6, cols: 5, rangs: 2 }),
    verifier: ({ doc }) => {
      const marges = margesDesRangees(zoneDe(doc, 'z1'))
      return { ok: marges.length === 2 && marges.every((m) => m.gaucheM > 0.5 && Math.abs(m.gaucheM - m.droiteM) <= 0.005), lu: { marges } }
    },
  },
  {
    ...D('fort_courant_13a5'),
    forme: 'pan sud 8 × 6 m, 10 panneaux ; module du catalogue dont Imp > 13,5 A sur un onduleur du catalogue dont l’entrée MPPT admet 13,5 A',
    panneaux: 10,
    materiel: { module: 'fort_courant', onduleur: 'entree_13a5' },
    document: unPan({ cols: 5, rangs: 2 }),
    verifier: ({ entree, choix }) => {
      const lu = { module_produit: entree?.entree?.module_produit, onduleur_produit: entree?.entree?.onduleur_produit,
        imp_a: choix?.module?.imp_a, ond_i_max_mppt_a: choix?.onduleur?.ond_i_max_mppt_a }
      return { ok: lu.module_produit === choix?.module?.produit && lu.onduleur_produit === choix?.onduleur?.produit
        && proche(lu.ond_i_max_mppt_a, 13.5, 0.05) && lu.imp_a > 13.5, lu }
    },
  },
  {
    ...D('sans_onduleur'),
    forme: 'pan sud 8 × 6 m, 10 panneaux posés, module choisi, onduleur_produit vide',
    panneaux: 10,
    materiel: { module: 'standard', onduleur: 'aucun' },
    document: unPan({ cols: 5, rangs: 2 }),
    verifier: ({ entree }) => {
      const lu = { onduleur_produit: entree?.entree?.onduleur_produit ?? null, materiel_onduleur: entree?.materiel?.onduleur ?? null }
      return { ok: lu.onduleur_produit === null && lu.materiel_onduleur === null, lu }
    },
  },
  {
    ...D('non_raccordes'),
    forme: 'pan sud 8 × 9 m, 15 panneaux (3 rangées de 5) ; module et onduleur choisis ; affectation_manuelle : z1#15 décâblé (chaîne, MPPT, onduleur null)',
    panneaux: 15,
    materiel: { module: 'standard', onduleur: 'standard' },
    affectation: () => [{ module: cleModule('z1', 15), chaine: null, mppt: null, onduleur: null }],
    a_faire: `C (production.hors_chaine) : ${SIMULER}`,
    document: unPan({ l: 8, p: 9, cols: 5, rangs: 3 }),
    verifier: ({ doc, entree }) => {
      const lignes = entree?.entree?.affectation_manuelle || []
      const decablee = lignes.find((l) => l.module === cleModule('z1', 15))
      const lu = { poses: posesDe(zoneDe(doc, 'z1')), decablee: decablee || null, onduleur_produit: entree?.entree?.onduleur_produit ?? null }
      return { ok: lu.poses === 15 && !!decablee && decablee.chaine === null && decablee.onduleur === null && lu.onduleur_produit !== null, lu }
    },
  },
  {
    ...D('plan_importe_a_completer'),
    forme: 'pan sud 10 × 8 m sans module ; plan PNG 800 × 600 téléversé en fond (underlay kind plan), calage null',
    panneaux: 0,
    plan: true,
    document: unPan({ l: 10, p: 8 }),
    verifier: ({ doc, plan }) => {
      const lu = { underlay: doc?.underlay || null, plan: plan ? { attachment: plan.attachment, largeur: plan.largeur, hauteur: plan.hauteur, motif: plan.motif } : null }
      return { ok: lu.underlay?.kind === 'plan' && !!lu.underlay?.attachmentId && lu.underlay?.calage == null && !!plan?.attachment, lu }
    },
  },
  {
    ...D('obstacles_relus'),
    forme: 'toit plat 12 × 10 m ; obstacles cheminee 0,8 × 0,6 m h 1,2 m, climatiseur 1,0 × 0,5 m h 0,8 m, lanterneau 1,2 × 1,2 m h 0,4 m (RELEVE) ; 4 panneaux',
    panneaux: 4,
    document: toitPlat(12, 10, { cols: 4, pas: { y0: -3 }, obstacles: [
      obstacle({ id: 'obs-1', type: 'cheminee', x: -3, y: 2, longueurM: 0.8, largeurM: 0.6, hauteurM: 1.2 }),
      obstacle({ id: 'obs-2', type: 'climatiseur', x: 0, y: 2.5, longueurM: 1.0, largeurM: 0.5, hauteurM: 0.8 }),
      obstacle({ id: 'obs-3', type: 'lanterneau', x: 3, y: 2, longueurM: 1.2, largeurM: 1.2, hauteurM: 0.4 }),
    ] }),
    verifier: ({ doc }) => {
      const obs = zoneDe(doc, 'z1')?.obstacles || []
      const lu = { obstacles: obs.map((o) => ({ type: o.type, lengthM: o.lengthM, widthM: o.widthM, heightM: o.heightM })) }
      return { ok: obs.length === 3 && obs.every((o) => o.type && o.lengthM > 0 && o.widthM > 0 && o.heightM > 0), lu }
    },
  },
  {
    ...D('photo_datee'),
    forme: 'pan sud 8 × 6 m, 4 panneaux ; imageCapture {date 2026-06-21, source « page du fournisseur »} ; bâtiment hauteurM 6, source « mesurée au télémètre »',
    panneaux: 4,
    document: unPan({ cols: 4, retouche: (doc) => {
      doc.imageCapture = { date: '2026-06-21', source: 'page du fournisseur' }
      doc.buildings[0] = { ...doc.buildings[0], hauteurM: 6, source: 'mesurée au télémètre' }
    } }),
    verifier: ({ doc }) => {
      const b = (doc?.buildings || [])[0]
      const lu = { imageCapture: doc?.imageCapture || null, batiment: b ? { hauteurM: b.hauteurM, source: b.source } : null }
      return { ok: lu.imageCapture?.date === '2026-06-21' && lu.imageCapture?.source === 'page du fournisseur'
        && b?.hauteurM === 6 && b?.source === 'mesurée au télémètre', lu }
    },
  },
  {
    ...D('toit_3x1_5'), ecritPar: ECRITS.toitO1,
    forme: 'toit plat tracé 3 m (est-ouest) × 1,5 m (nord-sud), aucun module',
    panneaux: 0,
    document: toitPlat(3, 1.5),
    verifier: ({ doc }) => {
      const z = zoneDe(doc, 'z1')
      const lu = { dimensions: dimensionsLues(z), roofType: z?.roofType }
      return { ok: lu.roofType === 'flat' && proche(lu.dimensions?.estOuestM, 3) && proche(lu.dimensions?.nordSudM, 1.5), lu }
    },
  },
  {
    ...D('toit_10x7'), ecritPar: ECRITS.toitO1,
    forme: 'toit plat tracé 10 m (est-ouest) × 7 m (nord-sud), aucun module ; lead facture d’hiver 1200',
    lead: { facture_hiver: '1200' },
    panneaux: 0,
    document: toitPlat(10, 7),
    verifier: (relu) => {
      const z = zoneDe(relu.doc, 'z1')
      const lu = { dimensions: dimensionsLues(z), roofType: z?.roofType, facture_hiver: relu.lead?.facture_hiver }
      return { ok: lu.roofType === 'flat' && proche(lu.dimensions?.estOuestM, 10) && proche(lu.dimensions?.nordSudM, 7) && Number(lu.facture_hiver) === 1200, lu }
    },
  },
  {
    ...D('pan_nord'),
    forme: 'un seul pan 8 × 6 m orienté au nord (facingAzimuthDeg 0, pente 22°), AUCUN module posé',
    panneaux: 0,
    document: unPan({ label: 'Pan Nord', azimut: 0, pente: 22 }),
    verifier: ({ doc }) => {
      const z = zoneDe(doc, 'z1')
      const lu = { azimut: z?.facingAzimuthDeg, pente: z?.pitchDeg, poses: posesDe(z) }
      return { ok: lu.azimut === 0 && lu.pente === 22 && lu.poses === 0, lu }
    },
  },
  {
    ...D('zones_multiples'),
    forme: 'trois zones de pose côte à côte « Zone 1 », « Zone 2 », « Zone 3 » (4 × 6 m chacune, sud, 15°), 2 panneaux chacune',
    panneaux: 6,
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [-5, 0, 5].map((x0, i) => pan({ id: `z${i + 1}`, label: `Zone ${i + 1}`, sommetsM: rect(4, 6, x0), modules: rangees(2, 1, { x0 }) })) }),
    verifier: ({ doc }) => {
      const zones = doc?.zones || []
      const lu = { zones: zones.map((z) => ({ id: z.id, label: z.label, poses: posesDe(z) })) }
      return { ok: zones.length === 3 && zones.every((z) => posesDe(z) === 2), lu }
    },
  },
  {
    ...D('lead_neuf'), ecritPar: ECRITS.traceNeuf,
    forme: 'lead résidentiel (facture d’hiver 800), AUCUN calepinage',
    calepinage: false,
    verifier: ({ lead, calepinagesDuLead }) => {
      const lu = { type_installation: lead?.type_installation, calepinages: calepinagesDuLead }
      return { ok: lu.type_installation === 'residentiel' && calepinagesDuLead === 0, lu }
    },
  },
]

// ── Passe 2 : clés des lots A-E et O ──
const standard = { module: 'standard', onduleur: 'standard' }
const jinko710 = { module: 'pmax710', onduleur: 'aucun' }
const avecMateriel = (n, plus) => verifPoses(n, (relu) => {
  const e = entreeLue(relu)
  const r = plus ? plus(relu) : { ok: true }
  return { ...r, ok: r.ok && e.module_produit === relu.choix?.module?.produit, module_produit: e.module_produit ?? null, onduleur_produit: e.onduleur_produit ?? null }
})
const DEUX_PANS = (pente, plus = {}) => ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
  pans: [pan({ id: 'z1', label: 'Pan Sud', pente, sommetsM: rect(8, 6, -4.5), modules: rangees(3, 2, { x0: -4.5 }), ...plus.z1 }),
    pan({ id: 'z2', label: 'Pan Ouest', pente, azimut: 270, sommetsM: rect(8, 6, 4.5), modules: rangees(3, 2, { x0: 4.5 }), ...plus.z2 })] })
const champSolDeuxModules = ({ choix }) => documentRejeu({ mode: 'sol', wc: choix.module.pmax_wc,
  surfaces: [champSol({ id: 'sol-1', label: 'Champ au sol', largeurM: 30, profondeurM: 15, modules: 50, moduleWc: choix.module2.pmax_wc })] })
const verifSubstitue = (relu) => {
  const s = (relu.doc?.poseSurfaces || [])[0]
  const lu = { modules: s?.engine?.modules, moduleWc_dessine: s?.moduleWc, module_produit: entreeLue(relu).module_produit ?? null,
    pmax_module_entree: relu.choix?.module?.pmax_wc }
  return { ok: lu.modules === 50 && lu.module_produit === relu.choix?.module?.produit && lu.moduleWc_dessine === relu.choix?.module2?.pmax_wc
    && lu.moduleWc_dessine !== lu.pmax_module_entree, lu }
}
const batterieLue = (relu, attendu) => {
  const b = entreeLue(relu).batterie || {}
  return { ok: b.produit === relu.choix?.batterie?.produit && Object.entries(attendu).every(([k, v]) => JSON.stringify(b[k]) === JSON.stringify(v)), batterie: b }
}
const horsReseauLu = (relu, attendu) => {
  const h = entreeLue(relu).hors_reseau || {}
  return { ok: h.actif === true && Object.entries(attendu).every(([k, v]) => JSON.stringify(h[k]) === JSON.stringify(v)), hors_reseau: h }
}
const SECOURS = { strategie: 'backup', appareils: [{ nom: 'Réfrigérateur', puissance_continue_kw: 0.2, puissance_pointe_kw: 0.8, quantite: 1 }], duree_secours_h: 4 }
const FENETRES = { strategie: 'autoconso', fenetres: { charge: [{ heures: [10, 11, 12, 13] }], decharge: [{ heures: [18, 19, 20, 21] }] } }
const GROUPE = { ...HORS_RESEAU, seuils: { veille_pct: 30, entretien_pct: 20, arret_pct: 10 },
  groupe: { actif: true, puissance_kw: 5, soc_demarrage_pct: 25, soc_arret_pct: 80, heures_max_par_jour: 8 } }
const VEHICULE = { type: 'vehicule', km_par_jour: 30, kwh_par_100km: 16 }
// Modules affleurant les rives NORD et OUEST d'un pan 8 × 6 m : bord ouest du 1er module à x = -4, bord nord de la rangée haute à y = 3.
const AFFLEURANTS = rangees(3, 2, { x0: -4 + 0.567 + 1.2, y0: 3 - 1.192 - 1.25 })
const TITRE_LONG = 'toiture terrasse du bâtiment B côté jardin, relevé de visite et plan de pose pour validation avant chantier'
const pasDeVmp = (relu) => {
  const m = (relu.entree?.candidats?.modules || []).find((c) => c.id === entreeLue(relu).module_produit)
  return { ok: !!m && (m.champs_manquants || []).some((c) => /vmp/i.test(c)), champs_manquants: m?.champs_manquants ?? null }
}

const NOUVELLES = [
  // A
  { ...D('villa_nador'), forme: 'lead à Nador ; pan sud 8 × 6 m, 6 panneaux 710 Wc (Jinko de préférence) posés en 2 rangées de 3',
    lead: { ville: 'Nador' }, panneaux: 6, materiel: jinko710, document: unPan({ cols: 3, rangs: 2 }),
    verifier: avecMateriel(6, (relu) => ({ ok: relu.lead?.ville === 'Nador' && relu.choix?.module?.pmax_wc === 710, ville: relu.lead?.ville })) },
  // B
  { ...D('lead_commercial_pose'), forme: 'lead COMMERCIAL ; pan sud 10 × 11 m, 20 panneaux (4 rangées de 5) ; module et onduleur du catalogue',
    lead: { type_installation: 'commercial' }, panneaux: 20, materiel: standard, document: unPan({ l: 10, p: 11, cols: 5, rangs: 4 }),
    verifier: avecMateriel(20, (relu) => ({ ok: relu.lead?.type_installation === 'commercial', ...leadLu(relu) })) },
  { ...D('lead_residentiel'), forme: 'lead résidentiel, facture d’hiver 800 ; pan sud 8 × 6 m, 10 panneaux ; module et onduleur du catalogue',
    panneaux: 10, materiel: standard, document: unPan({ cols: 5, rangs: 2 }),
    verifier: avecMateriel(10, (relu) => ({ ok: relu.lead?.type_installation === 'residentiel' && Number(relu.lead?.facture_hiver) > 0, ...leadLu(relu) })) },
  { ...D('elec_1969'), forme: 'pan sud 8 × 9 m, 15 panneaux (3 rangées de 5) ; module ET onduleur du catalogue (Imp ≤ entrée MPPT) ; chaînes laissées au serveur',
    panneaux: 15, materiel: standard, document: unPan({ l: 8, p: 9, cols: 5, rangs: 3 }),
    verifier: avecMateriel(15, (relu) => ({ ok: entreeLue(relu).onduleur_produit === relu.choix?.onduleur?.produit })) },
  { ...D('schema_complet'), alias: 'elec_1969', forme: 'même dossier que elec_1969 (lecture seule)' },
  { ...D('decisions_arret_rapide'), alias: 'elec_1969', forme: 'même dossier que elec_1969 (lecture seule)' },
  { ...D('arret_rapide_a_regler'), ecritPar: ECRITS.elecDossiers,
    forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; arrêt rapide NON renseigné (protections.exigences.arret_rapide absent)',
    panneaux: 10, materiel: standard, document: unPan({ cols: 5, rangs: 2 }),
    verifier: avecMateriel(10, (relu) => {
      const v = entreeLue(relu).protections?.exigences?.arret_rapide
      return { ok: v === undefined || v === null, arret_rapide: v ?? null }
    }) },
  { ...D('arret_rapide_oui'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; protections.exigences.arret_rapide « oui »',
    panneaux: 10, materiel: standard, entree: () => ({ protections: { exigences: { arret_rapide: 'oui' } } }), document: unPan({ cols: 5, rangs: 2 }),
    verifier: avecMateriel(10, (relu) => {
      const v = entreeLue(relu).protections?.exigences?.arret_rapide
      return { ok: v === 'oui' || v === true, arret_rapide: v ?? null }
    }) },
  { ...D('phase_saisie_1'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; phases saisies : 1 (monophasé)',
    panneaux: 10, materiel: standard, entree: () => ({ phases: 1 }), document: unPan({ cols: 5, rangs: 2 }),
    verifier: avecMateriel(10, (relu) => ({ ok: entreeLue(relu).phases === 1, phases: entreeLue(relu).phases ?? null })) },
  { ...D('modules_ombres_6'), ecritPar: ECRITS.elecDossiers,
    forme: 'pan sud 8 × 6 m, 6 panneaux (2 rangées de 3) au nord d’une cheminée relevée 0,8 × 0,8 m h 1,5 m posée au bas du pan ; module et onduleur',
    panneaux: 6, materiel: standard, a_faire: `ombrage des 6 modules : ${SIMULER}`,
    document: unPan({ cols: 3, rangs: 2, pas: { y0: 0.4 }, obstacles: [obstacle({ id: 'obs-1', type: 'cheminee', x: 0, y: -2.4, longueurM: 0.8, largeurM: 0.8, hauteurM: 1.5 })] }),
    verifier: avecMateriel(6, (relu) => ({ ok: (zoneDe(relu.doc, 'z1')?.obstacles || []).length === 1 })) },
  { ...D('pan_14_modules'), ecritPar: ECRITS.elecDossiers, forme: 'pan sud 10 × 6 m, 14 panneaux (2 rangées de 7) ; module et onduleur ; aucun cheminement saisi',
    panneaux: 14, materiel: standard, document: unPan({ l: 10, p: 6, cols: 7, rangs: 2 }), verifier: avecMateriel(14) },
  { ...D('sans_module_electrique'), ecritPar: ECRITS.elecLecture, forme: 'pan sud 8 × 6 m, 10 panneaux posés ; AUCUN matériel électrique (entrée vide)',
    panneaux: 10, document: unPan({ cols: 5, rangs: 2 }), verifier: verifPoses(10) },
  { ...D('toit_plat_a_remplir'), ecritPar: ECRITS.expertPose, forme: 'toit plat 20 × 12 m, AUCUNE pose enregistrée',
    panneaux: 0, document: toitPlat(20, 12),
    verifier: verifPoses(0, ({ doc }) => ({ ok: zoneDe(doc, 'z1')?.roofType === 'flat', dimensions: dimensionsLues(zoneDe(doc, 'z1')) })) },
  { ...D('pose_5_panneaux'), ecritPar: ECRITS.expertPose, forme: 'toit plat tracé 28 × 12 m, 5 panneaux 710 Wc (Jinko de préférence) en une rangée, aucun châssis réglé',
    panneaux: 5, materiel: jinko710, document: toitPlat(28, 12, { cols: 5 }),
    verifier: avecMateriel(5, (relu) => ({ ok: relu.choix?.module?.pmax_wc === 710 })) },
  { ...D('sans_devis_rail_300'), forme: 'pan sud 8 × 6 m, 6 panneaux 710 Wc (Jinko de préférence) ; aucun devis', panneaux: 6, materiel: jinko710,
    a_faire: 'distance du rail au bord 300 mm (distance_rail_bord_mm) : saisie de pose, aucune route de la fabrique ne l’écrit',
    document: unPan({ cols: 3, rangs: 2 }), verifier: avecMateriel(6, (relu) => ({ ok: relu.choix?.module?.pmax_wc === 710 })) },
  { ...D('seuil_98_cheminee'), forme: 'pan sud 8 × 6 m, cheminée relevée 0,8 × 0,8 m h 1,1 m ; cible 6, 3 panneaux posés',
    panneaux: 3, a_faire: 'accès solaire minimal 98 % : réglage de l’étape Toit à poser puis enregistrer (la fabrique n’écrit pas de seuil)',
    document: unPan({ besoin: 6, cols: 3, pas: { y0: -1.6 }, obstacles: [obstacle({ id: 'obs-1', type: 'cheminee', x: 0, y: 1.2, longueurM: 0.8, largeurM: 0.8, hauteurM: 1.1 })] }),
    verifier: verifPoses(3, ({ doc }) => ({ ok: zoneDe(doc, 'z1')?.neededPanels === 6 && zoneDe(doc, 'z1')?.obstacles?.[0]?.heightM === 1.1 })) },
  { ...D('pan_existant'), forme: 'pan sud 8 × 6 m DÉJÀ POSÉ (existant true), 6 panneaux', panneaux: 6, document: unPan({ cols: 3, rangs: 2, existant: true }),
    verifier: verifPoses(6, ({ doc }) => ({ ok: zoneDe(doc, 'z1')?.existant === true })) },
  { ...D('cheminee_toit_plat'), forme: 'toit plat 10 × 8 m, cheminée relevée 0,8 × 0,8 m h 1,2 m au centre, aucun module', panneaux: 0,
    document: toitPlat(10, 8, { obstacles: [obstacle({ id: 'obs-1', type: 'cheminee', x: 0, y: 0, longueurM: 0.8, largeurM: 0.8, hauteurM: 1.2 })] }),
    verifier: verifPoses(0, ({ doc }) => ({ ok: (zoneDe(doc, 'z1')?.obstacles || []).length === 1 && zoneDe(doc, 'z1')?.roofType === 'flat' })) },
  { ...D('pose_partielle_6'), forme: 'pan sud 8 × 6 m, cible 8, 6 panneaux posés (2 rangées de 3) : place pour 2 de plus', panneaux: 6,
    document: unPan({ besoin: 8, cols: 3, rangs: 2, pas: { x0: -1.2 } }), verifier: verifPoses(6, ({ doc }) => ({ ok: zoneDe(doc, 'z1')?.neededPanels === 8 })) },
  // A, B, E : villes
  { ...D('ville_casablanca'), forme: 'lead à Casablanca ; pan sud 8 × 6 m, 6 panneaux', panneaux: 6, lead: { ville: 'Casablanca' },
    document: unPan({ cols: 3, rangs: 2 }), verifier: verifPoses(6, ({ lead }) => ({ ok: lead?.ville === 'Casablanca', ville: lead?.ville })) },
  { ...D('ville_fes'), forme: 'lead à Fès ; MÊME toit que ville_casablanca', panneaux: 6, lead: { ville: 'Fès' },
    document: unPan({ cols: 3, rangs: 2 }), verifier: verifPoses(6, ({ lead }) => ({ ok: lead?.ville === 'Fès', ville: lead?.ville })) },
  // C
  { ...D('batterie_secours'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; batterie Dyness du catalogue, 1 pack, stratégie secours (un réfrigérateur 0,2 / 0,8 kW, 4 h)',
    panneaux: 10, materiel: { ...standard, batterie: 'dyness' }, entree: (choix) => batterie(choix, SECOURS), a_faire: SIMULER,
    document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10, (relu) => batterieLue(relu, { strategie: 'backup', duree_secours_h: 4 })) },
  { ...D('voiture_electrique'), forme: 'pan sud 8 × 6 m, 10 panneaux ; consommation saisie en courbe (33,4 kWh/jour) + charge véhicule 30 km/jour à 16 kWh/100 km',
    panneaux: 10, materiel: standard, a_faire: SIMULER,
    document: unPan({ cols: 5, rangs: 2, retouche: (doc) => { doc.consumption = consommation({ methode: 'courbe', courbe24: COURBE_33_4, charges: [VEHICULE], origine: 'saisie de la fabrique de rejeu' }) } }),
    verifier: avecMateriel(10, ({ doc }) => ({ ok: (doc?.consumption?.charges || []).some((c) => c.type === 'vehicule' && c.km_par_jour === 30), consumption: doc?.consumption?.methode })) },
  { ...D('hors_reseau_2j'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module, onduleur et batterie du catalogue ; hors réseau actif, 2 jours d’autonomie',
    panneaux: 10, materiel: { ...standard, batterie: 'toute' }, a_faire: SIMULER,
    entree: (choix) => ({ ...batterie(choix, { strategie: 'autoconso' }), hors_reseau: { actif: true, jours_autonomie: 2 } }),
    document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10, (relu) => horsReseauLu(relu, { jours_autonomie: 2 })) },
  { ...D('acces_solaire'), forme: 'pan sud 8 × 6 m, 6 panneaux au nord d’une cheminée h 1,5 m ; module et onduleur', panneaux: 6, materiel: standard,
    a_faire: `accès solaire (calculé, jamais écrit) puis rapport d’ombrage : ${SIMULER}`,
    document: unPan({ cols: 3, rangs: 2, pas: { y0: 0.4 }, obstacles: [obstacle({ id: 'obs-1', type: 'cheminee', x: 0, y: -2.4, longueurM: 0.8, largeurM: 0.8, hauteurM: 1.5 })] }),
    verifier: avecMateriel(6) },
  { ...D('fiche_incomplete_vmp'), forme: 'pan sud 8 × 6 m, 6 panneaux ; module du catalogue dont la fiche n’a PAS de Vmp (champs_manquants), aucun onduleur',
    panneaux: 6, materiel: { module: 'sans_vmp', onduleur: 'aucun' }, document: unPan({ cols: 3, rangs: 2 }), verifier: avecMateriel(6, pasDeVmp) },
  { ...D('fiche_module_incomplete'), alias: 'fiche_incomplete_vmp', forme: 'même dossier que fiche_incomplete_vmp (lecture seule)' },
  { ...D('resultat_incomplet'), forme: 'pan sud 8 × 6 m, 6 panneaux ; module SANS Vmp (fiche incomplète) et onduleur du catalogue', panneaux: 6,
    materiel: { module: 'sans_vmp', onduleur: 'standard' }, a_faire: `${SIMULER} ; le résultat doit lister la fiche à renseigner`,
    document: unPan({ cols: 3, rangs: 2 }), verifier: avecMateriel(6, pasDeVmp) },
  { ...D('conception_rapide'), ecritPar: 'aucun script (sécurité : un enregistrement le passe en complet)',
    forme: 'lead résidentiel, facture d’hiver 800 ; devis BROUILLON par ventes/devis/auto/, calepinage né RAPIDE par depuis-modele, jamais enregistré',
    rapide: true, verifier: (relu) => {
      const lu = { etat_conception: relu.detail?.etat_conception ?? null, devis_statut: relu.devis?.statut ?? null }
      return { ok: lu.etat_conception === 'rapide' && lu.devis_statut === 'brouillon', lu }
    } },
  { ...D('champ_sol_non_composable'), forme: 'champ au sol 30 × 15 m, 50 modules DESSINÉS avec la Pmax d’un module B ; entrée électrique : module A (Pmax différente) et onduleur',
    panneaux: 50, materiel: { module: 'deux', onduleur: 'standard' }, document: champSolDeuxModules, verifier: verifSubstitue },
  // D
  { ...D('champ_sol_module_substitue'), ecritPar: ECRITS.pdfApi, forme: 'même forme que champ_sol_non_composable (dossier séparé : le script tente generer-devis et attend 409 module_substitue)',
    panneaux: 50, materiel: { module: 'deux', onduleur: 'standard' }, document: champSolDeuxModules, verifier: verifSubstitue },
  { ...D('rapport_pertes_non_renseignees'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; aucune perte saisie', panneaux: 10, materiel: standard,
    a_faire: SIMULER, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('rapport_sans_simulation'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; JAMAIS simulé', panneaux: 10, materiel: standard,
    document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('note_calcul_sans_simulation'), alias: 'rapport_sans_simulation', forme: 'même dossier que rapport_sans_simulation (lecture seule)' },
  { ...D('plan_pose_ombriere_12_poteaux'), forme: 'ombrière 12 × 6 m, 24 modules, poteaux au pas de 3 m, section 0,15 m (le serveur en compte 12 sur le périmètre de 36 m)',
    panneaux: 24, document: ({ wc }) => documentRejeu({ mode: 'ombriere', wc,
      surfaces: [ombriere({ id: 'omb-1', label: 'Ombrière', largeurM: 12, profondeurM: 6, modules: 24, pasM: 3, sectionM: 0.15 })] }),
    verifier: verifPoses(24, ({ doc }) => {
      const s = (doc?.poseSurfaces || [])[0]
      return { ok: s?.kind === 'ombriere' && s?.appuis?.pasM === 3 && s?.appuis?.sectionM === 0.15, appuis: s?.appuis ?? null }
    }) },
  { ...D('plan_pose_titre_long'), titreCalepinage: `${titreDe('plan_pose_titre_long')} — ${TITRE_LONG}`,
    forme: `pan sud 8 × 6 m, 6 panneaux ; titre du calepinage long : « REJEU plan_pose_titre_long — ${TITRE_LONG} »`,
    panneaux: 6, document: unPan({ cols: 3, rangs: 2 }), verifier: verifPoses(6) },
  { ...D('pose_touchant_rives_no'), forme: 'pan sud 8 × 6 m, 6 panneaux (2 rangées de 3) dont les bords touchent la rive NORD et la rive OUEST',
    panneaux: 6, document: unPan({ modules: AFFLEURANTS }),
    verifier: verifPoses(6, ({ doc }) => {
      const m = margesDesRangees(zoneDe(doc, 'z1'))
      return { ok: m.length === 2 && m.every((r) => Math.abs(r.gaucheM) <= 0.005), marges: m }
    }) },
  { ...D('rapport_consommation_layout'), forme: 'pan sud 8 × 6 m, 10 panneaux ; consommation SAISIE dans le document (méthode courbe, 33,4 kWh/jour)',
    panneaux: 10, materiel: standard, a_faire: SIMULER,
    document: unPan({ cols: 5, rangs: 2, retouche: (doc) => { doc.consumption = consommation({ methode: 'courbe', courbe24: COURBE_33_4, origine: 'saisie de la fabrique de rejeu' }) } }),
    verifier: avecMateriel(10, ({ doc }) => ({ ok: doc?.consumption?.methode === 'courbe' && (doc?.consumption?.courbe24 || []).length === 24 })) },
  { ...D('rapport_consommation_facture'), forme: 'lead facture d’hiver 800, AUCUNE consommation dans le document ; pan sud 8 × 6 m, 10 panneaux ; module et onduleur',
    panneaux: 10, materiel: standard, a_faire: SIMULER, document: unPan({ cols: 5, rangs: 2 }),
    verifier: avecMateriel(10, (relu) => ({ ok: !relu.doc?.consumption && Number(relu.lead?.facture_hiver) > 0 })) },
  { ...D('documents_pret_a_envoyer'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; aucun point à régler connu', panneaux: 10, materiel: standard,
    a_faire: SIMULER, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('documents_trois_points_a_regler'), forme: 'pan sud 8 × 6 m, 6 panneaux ; un obstacle relevé HORS du pan (x = 7 m) ; module SANS onduleur',
    panneaux: 6, materiel: { module: 'standard', onduleur: 'aucun' },
    document: unPan({ cols: 3, rangs: 2, obstacles: [obstacle({ id: 'obs-1', type: 'climatiseur', x: 7, y: 0, longueurM: 1, largeurM: 0.5, hauteurM: 0.8 })] }),
    verifier: avecMateriel(6, (relu) => ({ ok: entreeLue(relu).onduleur_produit == null && (zoneDe(relu.doc, 'z1')?.obstacles || []).length === 1 })) },
  { ...D('obstacle_fautif'), alias: 'documents_trois_points_a_regler', forme: 'même dossier que documents_trois_points_a_regler (lecture seule)' },
  { ...D('inclinaison_22'), forme: 'pan sud 8 × 6 m, pente 22° CONFIRMÉE (pitchSource mode degres, 22), 6 panneaux', panneaux: 6,
    document: unPan({ cols: 3, rangs: 2, pente: 22, pitchSource: { mode: 'degres', degres: 22 } }),
    verifier: verifPoses(6, ({ doc }) => ({ ok: zoneDe(doc, 'z1')?.pitchDeg === 22 && zoneDe(doc, 'z1')?.pitchSource?.mode === 'degres' })) },
  { ...D('quatre_cartes_panneaux'), forme: 'pan sud 10 × 6 m, 10 panneaux (2 rangées de 5) ; module du catalogue', panneaux: 10,
    materiel: { module: 'standard', onduleur: 'aucun' }, document: unPan({ l: 10, cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('production_p90_non_publie'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur', panneaux: 10, materiel: standard,
    a_faire: `${SIMULER} ; le P90 non publié dépend de la météo servie`, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('cheminement_omissions'), alias: 'production_p90_non_publie', forme: 'même dossier que production_p90_non_publie (lecture seule)' },
  { ...D('economie_horizon'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; lead facture d’hiver 800', panneaux: 10, materiel: standard,
    a_faire: `${SIMULER}, puis saisir l’horizon d’analyse 25 ans à l’étape Économie`, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('deux_pans_pente_a_confirmer'), ecritPar: ECRITS.ecrituresD, forme: 'deux pans 8 × 6 m (sud et ouest), pente 22° JAMAIS confirmée (pas de pitchSource), 6 panneaux chacun',
    panneaux: 12, document: DEUX_PANS(22),
    verifier: verifPoses(12, ({ doc }) => ({ ok: (doc?.zones || []).length === 2 && (doc?.zones || []).every((z) => z.pitchDeg === 22 && !z.pitchSource) })) },
  { ...D('toit_a_passer_en_deux_pans'), ecritPar: ECRITS.ecrituresD, forme: 'UN pan 10 × 8 m (sud, 22°), 6 panneaux : le script le scinde en deux pans', panneaux: 6,
    document: unPan({ l: 10, p: 8, pente: 22, cols: 3, rangs: 2 }), verifier: verifPoses(6, ({ doc }) => ({ ok: (doc?.zones || []).length === 1 })) },
  { ...D('variantes_deux_modules_complets'), ecritPar: ECRITS.ecrituresD,
    forme: 'pan sud 8 × 6 m, 10 panneaux ; DEUX modules du catalogue à fiches complètes et Pmax distinctes (A dans l’entrée, B noté dans la fiche) ; onduleur',
    panneaux: 10, materiel: { module: 'deux', onduleur: 'standard' }, document: unPan({ cols: 5, rangs: 2 }),
    verifier: avecMateriel(10, (relu) => ({ ok: !!relu.choix?.module2 && relu.choix.module2.pmax_wc !== relu.choix.module.pmax_wc })) },
  { ...D('variantes_rail'), ecritPar: ECRITS.ecrituresD, forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur', panneaux: 10, materiel: standard,
    document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('lead_sans_facture'), ecritPar: ECRITS.ecrituresD, forme: 'lead résidentiel SANS facture ; pan sud 8 × 6 m, 6 panneaux', panneaux: 6,
    lead: { facture_hiver: null }, document: unPan({ cols: 3, rangs: 2 }), verifier: verifPoses(6, ({ lead }) => ({ ok: sansFacture(lead), ...leadLu({ lead }) })) },
  { ...D('modules_vides_148'), forme: 'pan sud 46 × 12 m, 148 panneaux posés (4 rangées de 37), `modules[]` VIDE', panneaux: 148,
    document: unPan({ l: 46, p: 12, cols: 37, rangs: 4 }), verifier: verifPoses(148, ({ doc }) => ({ ok: (doc?.modules || []).length === 0 })) },
  { ...D('lead_gps_corrige'), forme: 'lead avec GPS à 250 m au nord de l’épingle ; épingle déplacée à la main (pinSource manuel), repère NON acquitté ; pan sud 8 × 6 m, 6 panneaux ; module SANS onduleur',
    lead: { gps: versLngLat(0, 250) }, panneaux: 6, materiel: { module: 'standard', onduleur: 'aucun' },
    document: unPan({ cols: 3, rangs: 2, retouche: (doc) => { doc.pinSource = 'manuel'; delete doc.repereAcquitte } }),
    verifier: avecMateriel(6, ({ doc, lead }) => {
      const ecart = lead?.gps_lat == null ? null : Math.round(Math.hypot(...[versMetres([Number(lead.gps_lng), Number(lead.gps_lat)]), versMetres([doc?.pin?.lng, doc?.pin?.lat])].reduce((a, b) => [a[0] - b[0], a[1] - b[1]])))
      return { ok: doc?.pinSource === 'manuel' && !doc?.repereAcquitte && ecart > 100, ecart_m: ecart }
    }) },
  // E
  { ...D('cible_estimee_facture'), forme: 'lead résidentiel, facture d’hiver 800 ; pan sud 10 × 8 m SANS cible saisie (pas de neededPanels) ni module', panneaux: 0,
    document: unPan({ l: 10, p: 8, sansBesoin: true }), verifier: verifPoses(0, ({ doc, lead }) => ({ ok: zoneDe(doc, 'z1')?.neededPanels === undefined && Number(lead?.facture_hiver) > 0 })) },
  { ...D('lead_commercial_ci'), forme: 'lead COMMERCIAL ; pan sud 10 × 8 m sans cible ni module', lead: { type_installation: 'commercial' }, panneaux: 0,
    document: unPan({ l: 10, p: 8, sansBesoin: true }), verifier: verifPoses(0, ({ lead }) => ({ ok: lead?.type_installation === 'commercial' })) },
  { ...D('releve_visite'), ecritPar: ECRITS.telephone, forme: 'deux pans 8 × 6 m (sud, ouest, 15°) avec un obstacle chacun ; 11 panneaux (6 + 5)', panneaux: 11,
    a_faire: 'le relevé de visite lui-même (photos, mesures au téléphone) : aucune route de la fabrique ne l’écrit',
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc, pans: [
      pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(8, 6, -4.5), modules: rangees(3, 2, { x0: -4.5 }),
        obstacles: [obstacle({ id: 'obs-1', type: 'cheminee', x: -6.5, y: 2.2, longueurM: 0.6, largeurM: 0.6, hauteurM: 1 })] }),
      pan({ id: 'z2', label: 'Pan Ouest', azimut: 270, sommetsM: rect(8, 6, 4.5), modules: rangees(3, 2, { x0: 4.5 }).slice(0, 5),
        obstacles: [obstacle({ id: 'obs-2', type: 'lanterneau', x: 6.5, y: 2.2, longueurM: 1, largeurM: 1, hauteurM: 0.4 })] })] }),
    verifier: verifPoses(11, ({ doc }) => ({ ok: (doc?.zones || []).length === 2 && (doc?.zones || []).every((z) => (z.obstacles || []).length === 1) })) },
  // O1
  { ...D('calepinage_sans_toit'), forme: 'lead résidentiel ; calepinage créé, AUCUN document de toiture écrit', calepinage: 'vide', panneaux: 0,
    verifier: ({ doc }) => ({ ok: !doc || (!(doc.zones || []).length && !(doc.poseSurfaces || []).length), lu: { zones: (doc?.zones || []).length } }) },
  { ...D('hors_reseau_sans_facture'), ecritPar: ECRITS.ecrituresO1, forme: 'lead SANS facture ; pan sud 8 × 6 m, 10 panneaux ; module, onduleur, batterie ; hors réseau actif (1 jour)',
    lead: { facture_hiver: null }, panneaux: 10, materiel: { ...standard, batterie: 'toute' },
    entree: (choix) => ({ ...batterie(choix, { strategie: 'autoconso' }), hors_reseau: HORS_RESEAU }), document: unPan({ cols: 5, rangs: 2 }),
    verifier: avecMateriel(10, (relu) => { const h = horsReseauLu(relu, {}); return { ...h, ok: h.ok && sansFacture(relu.lead) } }) },
  { ...D('lead_lie_sans_devis_envoye'), ecritPar: ECRITS.resultatsO1, forme: 'lead résidentiel, facture d’hiver 800 ; pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; AUCUN devis',
    panneaux: 10, materiel: standard, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('modifie_puis_enregistre'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur', panneaux: 10, materiel: standard,
    a_faire: `${SIMULER}, puis modifier à l’écran et Enregistrer (aucun brouillon en attente)`, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('hors_reseau_groupe_sous_veille'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module, onduleur, batterie ; hors réseau actif, seuils 30/20/10 %, groupe 5 kW démarrage 25 % (SOUS la veille 30 %), arrêt 80 %, 8 h/jour',
    panneaux: 10, materiel: { ...standard, batterie: 'toute' }, entree: (choix) => ({ ...batterie(choix, { strategie: 'autoconso' }), hors_reseau: GROUPE }),
    document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10, (relu) => horsReseauLu(relu, { seuils: GROUPE.seuils, groupe: GROUPE.groupe })) },
  { ...D('batterie_fenetres_autoconso'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module, onduleur, batterie ; autoconsommation, charge 10-13 h, décharge 18-21 h',
    panneaux: 10, materiel: { ...standard, batterie: 'toute' }, entree: (choix) => batterie(choix, FENETRES),
    document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10, (relu) => batterieLue(relu, FENETRES)) },
  { ...D('jumeau_27_panneaux'), forme: 'pan sud 16 × 14 m, 27 panneaux (3 rangées de 9) ; même toit que jumeau_60_panneaux (autre lead)', panneaux: 27,
    document: unPan({ l: 16, p: 14, cols: 9, rangs: 3 }), verifier: verifPoses(27) },
  { ...D('jumeau_60_panneaux'), forme: 'pan sud 16 × 14 m, 60 panneaux (5 rangées de 12) ; même toit que jumeau_27_panneaux (autre lead)', panneaux: 60,
    document: unPan({ l: 16, p: 14, cols: 12, rangs: 5 }), verifier: verifPoses(60) },
  { ...D('facture_900_mad'), forme: 'lead facture d’hiver 900 ; pan sud 8 × 6 m, 10 panneaux ; module et onduleur', lead: { facture_hiver: '900' }, panneaux: 10,
    materiel: standard, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10, ({ lead }) => ({ ok: Number(lead?.facture_hiver) === 900 })) },
  { ...D('lie_devis_900_mad'), forme: 'même forme que facture_900_mad + devis BROUILLON par generer-devis', lead: { facture_hiver: '900' }, panneaux: 10,
    materiel: standard, devis: 'brouillon', a_faire: SIMULER, document: unPan({ cols: 5, rangs: 2 }),
    verifier: avecMateriel(10, (relu) => { const d = devisBrouillon(relu); return { ...d, ok: d.ok && Number(relu.lead?.facture_hiver) === 900 } }) },
  { ...D('champ_sol_devise'), forme: 'champ au sol 30 × 15 m, 50 modules ; module et onduleur ; devis BROUILLON par generer-devis', panneaux: 50,
    materiel: standard, devis: 'brouillon',
    document: ({ wc }) => documentRejeu({ mode: 'sol', wc, surfaces: [champSol({ id: 'sol-1', label: 'Champ au sol', largeurM: 30, profondeurM: 15, modules: 50 })] }),
    verifier: avecMateriel(50, devisBrouillon) },
  // O2
  { ...D('atelier_2030'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module à fiche COMPLÈTE et onduleur du catalogue', panneaux: 10, materiel: standard,
    document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('calepinage_sans_devis_lie'), ecritPar: ECRITS.devisO2, forme: 'pan sud 8 × 6 m, 10 panneaux ; module et onduleur ; AUCUN devis', panneaux: 10,
    materiel: standard, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('deux_modules_simule'), forme: 'deux pans 8 × 6 m (sud, ouest), 6 panneaux chacun ; `modules[]` porte DEUX modules du catalogue (Pmax distinctes), un par pan (geometry.moduleId)',
    panneaux: 12, materiel: { module: 'deux', onduleur: 'standard' }, a_faire: SIMULER,
    document: (ctx) => {
      const doc = DEUX_PANS(15, { z1: { moduleId: 'mod-a' }, z2: { moduleId: 'mod-b' } })(ctx)
      doc.modules = [moduleDuDocument('mod-a', ctx.choix.module), moduleDuDocument('mod-b', ctx.choix.module2)]
      return doc
    },
    verifier: verifPoses(12, ({ doc }) => ({ ok: (doc?.modules || []).length === 2 && zoneDe(doc, 'z2')?.geometry?.moduleId === 'mod-b' })) },
  { ...D('lead_sans_facture_ni_socle'), ecritPar: ECRITS.socleO2, forme: 'lead SANS facture ; pan sud 8 × 6 m, 6 panneaux ; aucune consommation', panneaux: 6,
    lead: { facture_hiver: null }, document: unPan({ cols: 3, rangs: 2 }), verifier: verifPoses(6, ({ lead, doc }) => ({ ok: sansFacture(lead) && !doc?.consumption })) },
  { ...D('resultat_complet'), forme: 'pan sud 8 × 6 m, 10 panneaux ; module à fiche complète et onduleur', panneaux: 10, materiel: standard,
    a_faire: SIMULER, document: unPan({ cols: 5, rangs: 2 }), verifier: avecMateriel(10) },
  { ...D('tableau_par_pan'), forme: 'deux pans 8 × 6 m (sud, ouest), 6 panneaux chacun ; module et onduleur', panneaux: 12, materiel: standard,
    document: DEUX_PANS(15), verifier: avecMateriel(12, ({ doc }) => ({ ok: (doc?.zones || []).length === 2 })) },
  { ...D('pan_anneau_vide'), forme: 'pan sud 2 × 2 m sans module ; retraits de rive 1,2 m (latéral et extrémité) : aucun anneau posable', panneaux: 0,
    document: unPan({ l: 2, p: 2, besoin: 0, retouche: (doc) => { doc.setbacksM = { lateralM: 1.2, extremityM: 1.2, parapetM: 0, jointM: 0 } } }),
    verifier: verifPoses(0, ({ doc }) => ({ ok: doc?.setbacksM?.lateralM === 1.2, setbacksM: doc?.setbacksM ?? null })) },
  { ...D('pan_avec_ombriere'), forme: 'pan sud 10 × 8 m sans module, portant une ombrière 6 × 4 m (bâtiment bat-1, 8 modules, poteaux au pas de 3 m, section 0,15 m)',
    panneaux: 8, document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc, pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(10, 8) })],
      surfaces: [ombriere({ id: 'omb-1', label: 'Ombrière', largeurM: 6, profondeurM: 4, modules: 8, pasM: 3, sectionM: 0.15, buildingId: 'bat-1' })] }),
    verifier: verifPoses(8, ({ doc }) => ({ ok: (doc?.poseSurfaces || []).some((s) => s.kind === 'ombriere' && s.buildingId === 'bat-1') })) },
]

// ── Non fabricables : aucune route, aucun contournement ──
const NF = (cle, raison) => ({ ...D(cle), forme: '—', nonFabricable: raison })
const NON_FABRICABLES = [
  NF('calepinage_lead_1742_devis_envoye', 'exige un devis ENVOYÉ : la fabrique n’envoie ni n’accepte jamais'),
  NF('module_hors_catalogue', 'exige un module retiré du catalogue : l’entrée électrique n’accepte que des candidats actifs, et retirer un produit est une écriture produit interdite'),
  NF('gabarit_verifie_19_10_2025', 'exige un gabarit de zone vérifié : réglage de société'),
  NF('temperatures_proposees', 'exige la météo type (TMY) de la société : réglage de société'),
  NF('ecretage_non_nul', 'exige la météo pluriannuelle de la société (étape écrêtage) : réglage de société ; le script retombe sur non_raccordes'),
  NF('pluriannuel_ecretage_hors_reseau', 'exige la météo pluriannuelle de la société : réglage de société'),
  NF('plan_pose_echafaudage', 'exige un réglage de fixation (échafaudage) de la société : réglage de société'),
  NF('chaine_au_dessus_pvgis', 'le dépassement d’une chaîne au-dessus de PVGIS est un RÉSULTAT de calcul : aucune saisie ne le commande'),
  NF('tableau_site_2_ensembles', 'forme non établie (déduit sans preuve : 176 × 710 Wc + 208 × 670 Wc sur deux ensembles) : à décrire avant de fabriquer'),
]

export const FORMES = [...DE_PASSE, ...NOUVELLES, ...NON_FABRICABLES]
