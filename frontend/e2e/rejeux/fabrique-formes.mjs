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
export function pan({ id, label, sommetsM, azimut = 180, pente = 15, plat = false, besoin, modules = [], obstacles = [] }) {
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
  if (!plat) zone.pitchDeg = pente
  if (modules.length) {
    zone.geometry = {
      azimuthDeg: azimut, tiltDeg: plat ? 0 : pente, family: 'south', flush: true,
      count: modules.length, poseManuelle: true, mode: 'free', origin: ORIGINE,
      panels: modules.map((m, i) => ({ cx: m.cx, cy: m.cy, n: i + 1, rangee: m.rangee })),
    }
  }
  return zone
}

/** Champ au sol (contrat : `poseSurfaces[]` kind 'sol'). Le compte est `engine.modules` (lu par pans_du_document). */
export function champSol({ id, label, largeurM, profondeurM, modules }) {
  const contourM = [[0, 0], [largeurM, 0], [largeurM, profondeurM], [0, profondeurM]]
  return {
    kind: 'sol', id, label,
    vertices: contourM.map(([x, y]) => versLngLat(x - largeurM / 2, y - profondeurM / 2)),
    contourM, areaM2: largeurM * profondeurM, terrainSlopeDeg: null,
    rowAzimuthDeg: 180, tiltDeg: 20, moduleLongM: MODULE_LONG_M, moduleCourtM: MODULE_COURT_M,
    moduleWc: null, modulesParTable: 2, alleeM: 3,
    engine: { modules, hashEntree: null, tables: [] },
  }
}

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
    for (const s of surfaces) s.moduleWc = wc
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
//   calepinage: false            lead seul (aucun calepinage)
//   document(ctx)                document de toiture ; ctx = { wc } (Pmax du module retenu ou null)
//   materiel                     { module: 'standard'|'fort_courant', onduleur: 'standard'|'entree_13a5'|'aucun' }
//   affectation(doc)             lignes `affectation_manuelle` à écrire avec le matériel
//   plan: true                   un PNG de plan est téléversé en fond (calage laissé vide)
//   panneaux                     compte attendu en relecture serveur (`layout_nb_panneaux` du détail)
//   verifier(relu)               { ok, lu } ; relu = { doc, detail, entree, plan, lead }
const D = (cle) => ({ cle, titre: titreDe(cle) })

export const FORMES = [
  {
    ...D('toit_plein_20'),
    forme: 'toit à un pan 8 × 12 m (sud, 15°), 20 panneaux posés en 4 rangées de 5 ; lead résidentiel, facture d’hiver 800',
    panneaux: 20,
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(8, 12), modules: rangees(5, 4) })] }),
    verifier: ({ doc, lead }) => {
      const z = zoneDe(doc, 'z1')
      const lu = { poses: posesDe(z), type_installation: lead?.type_installation, facture_hiver: lead?.facture_hiver }
      return { ok: lu.poses === 20 && lu.type_installation === 'residentiel' && Number(lu.facture_hiver) > 0, lu }
    },
  },
  {
    ...D('toit_etroit_1_sur_6'),
    forme: 'toit étroit 2 × 3,5 m (sud, 15°) : 6 panneaux demandés (neededPanels), 1 posé',
    panneaux: 1,
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan étroit', sommetsM: rect(2, 3.5), besoin: 6, modules: rangees(1, 1) })] }),
    verifier: ({ doc }) => {
      const z = zoneDe(doc, 'z1')
      const lu = { poses: posesDe(z), demandes: z?.neededPanels }
      return { ok: lu.poses === 1 && lu.demandes === 6, lu }
    },
  },
  {
    ...D('toit_4_pans'),
    forme: 'toit à quatre pans 12 × 8 m, pente 25° : sud et nord trapèzes, est et ouest triangles ; 3 panneaux sur le pan sud',
    panneaux: 3,
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [
        pan({ id: 'z1', label: 'Pan Sud', pente: 25, azimut: 180, sommetsM: [[-6, -4], [6, -4], [2, 0], [-2, 0]],
          modules: rangees(3, 1, { y0: -2.4 }) }),
        pan({ id: 'z2', label: 'Pan Est', pente: 25, azimut: 90, sommetsM: [[6, -4], [6, 4], [2, 0]] }),
        pan({ id: 'z3', label: 'Pan Nord', pente: 25, azimut: 0, sommetsM: [[6, 4], [-6, 4], [-2, 0], [2, 0]] }),
        pan({ id: 'z4', label: 'Pan Ouest', pente: 25, azimut: 270, sommetsM: [[-6, 4], [-6, -4], [-2, 0]] }),
      ] }),
    verifier: ({ doc }) => {
      const zones = doc?.zones || []
      const lu = { pans: zones.length, azimuts: zones.map((z) => z.facingAzimuthDeg).sort((a, b) => a - b), posesSud: posesDe(zoneDe(doc, 'z1')) }
      return { ok: lu.pans === 4 && lu.azimuts.join(',') === '0,90,180,270' && lu.posesSud === 3, lu }
    },
  },
  {
    ...D('champ_sol_petit'),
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
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(10, 6), modules: rangees(5, 2) })] }),
    verifier: ({ doc }) => {
      const marges = margesDesRangees(zoneDe(doc, 'z1'))
      const lu = { marges }
      return { ok: marges.length === 2 && marges.every((m) => m.gaucheM > 0.5 && Math.abs(m.gaucheM - m.droiteM) <= 0.005), lu }
    },
  },
  {
    ...D('fort_courant_13a5'),
    forme: 'pan sud 8 × 6 m, 10 panneaux ; module du catalogue dont Imp > 13,5 A sur un onduleur du catalogue dont l’entrée MPPT admet 13,5 A',
    panneaux: 10,
    materiel: { module: 'fort_courant', onduleur: 'entree_13a5' },
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(8, 6), modules: rangees(5, 2) })] }),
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
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(8, 6), modules: rangees(5, 2) })] }),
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
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(8, 9), modules: rangees(5, 3) })] }),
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
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(10, 8) })] }),
    verifier: ({ doc, plan }) => {
      const lu = { underlay: doc?.underlay || null, plan: plan ? { attachment: plan.attachment, largeur: plan.largeur, hauteur: plan.hauteur, motif: plan.motif } : null }
      return { ok: lu.underlay?.kind === 'plan' && !!lu.underlay?.attachmentId && lu.underlay?.calage == null && !!plan?.attachment, lu }
    },
  },
  {
    ...D('obstacles_relus'),
    forme: 'toit plat 12 × 10 m ; obstacles cheminee 0,8 × 0,6 m h 1,2 m, climatiseur 1,0 × 0,5 m h 0,8 m, lanterneau 1,2 × 1,2 m h 0,4 m (RELEVE) ; 4 panneaux',
    panneaux: 4,
    document: ({ wc }) => documentRejeu({ mode: 'toit_plat_fixe', wc,
      pans: [pan({ id: 'z1', label: 'Toit', plat: true, sommetsM: rect(12, 10), modules: rangees(4, 1, { y0: -3 }),
        obstacles: [
          obstacle({ id: 'obs-1', type: 'cheminee', x: -3, y: 2, longueurM: 0.8, largeurM: 0.6, hauteurM: 1.2 }),
          obstacle({ id: 'obs-2', type: 'climatiseur', x: 0, y: 2.5, longueurM: 1.0, largeurM: 0.5, hauteurM: 0.8 }),
          obstacle({ id: 'obs-3', type: 'lanterneau', x: 3, y: 2, longueurM: 1.2, largeurM: 1.2, hauteurM: 0.4 }),
        ] })] }),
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
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Sud', sommetsM: rect(8, 6), modules: rangees(4, 1) })],
      retouche: (doc) => {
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
    ...D('toit_3x1_5'),
    forme: 'toit plat tracé 3 m (est-ouest) × 1,5 m (nord-sud), aucun module',
    panneaux: 0,
    document: () => documentRejeu({ mode: 'toit_plat_fixe', pans: [pan({ id: 'z1', label: 'Toit', plat: true, sommetsM: rect(3, 1.5) })] }),
    verifier: ({ doc }) => {
      const z = zoneDe(doc, 'z1')
      const lu = { dimensions: dimensionsLues(z), roofType: z?.roofType }
      return { ok: lu.roofType === 'flat' && proche(lu.dimensions?.estOuestM, 3) && proche(lu.dimensions?.nordSudM, 1.5), lu }
    },
  },
  {
    ...D('toit_10x7'),
    forme: 'toit plat tracé 10 m (est-ouest) × 7 m (nord-sud), aucun module',
    panneaux: 0,
    document: () => documentRejeu({ mode: 'toit_plat_fixe', pans: [pan({ id: 'z1', label: 'Toit', plat: true, sommetsM: rect(10, 7) })] }),
    verifier: ({ doc }) => {
      const z = zoneDe(doc, 'z1')
      const lu = { dimensions: dimensionsLues(z), roofType: z?.roofType }
      return { ok: lu.roofType === 'flat' && proche(lu.dimensions?.estOuestM, 10) && proche(lu.dimensions?.nordSudM, 7), lu }
    },
  },
  {
    ...D('pan_nord'),
    forme: 'un seul pan 8 × 6 m orienté au nord (facingAzimuthDeg 0, 15°), 6 panneaux posés',
    panneaux: 6,
    document: ({ wc }) => documentRejeu({ mode: 'toiture_inclinee', wc,
      pans: [pan({ id: 'z1', label: 'Pan Nord', azimut: 0, sommetsM: rect(8, 6), modules: rangees(3, 2) })] }),
    verifier: ({ doc }) => {
      const z = zoneDe(doc, 'z1')
      const lu = { azimut: z?.facingAzimuthDeg, azimutPose: z?.geometry?.azimuthDeg, poses: posesDe(z) }
      return { ok: lu.azimut === 0 && lu.azimutPose === 0 && lu.poses === 6, lu }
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
    ...D('lead_neuf'),
    forme: 'lead résidentiel (facture d’hiver 800), AUCUN calepinage',
    calepinage: false,
    verifier: ({ lead, calepinagesDuLead }) => {
      const lu = { type_installation: lead?.type_installation, calepinages: calepinagesDuLead }
      return { ok: lu.type_installation === 'residentiel' && calepinagesDuLead === 0, lu }
    },
  },
]
