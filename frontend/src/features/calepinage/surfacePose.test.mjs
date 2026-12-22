import test from 'node:test'
import assert from 'node:assert/strict'
import {
  documentSurfacePose, saisieDepuisSurface, reponseDepuisSurface,
  remplacerSurface, retirerSurface, repereLibre, surfacesDuGenre,
  entreeMoteurChangee, nombre, pasMesure, tauxOccupation, contourTerrain, totalPose,
} from './surfacePose.js'
import { SAISIE_SOL } from '../../test/fixtures/saisiesSurfacePose.js'

/* ACAL25 (C-ACAL-034) — UNE fonction pour Terrain ET Ombrière : module et allée
   persistés puis relus. Test-du-test : retirer `moduleWc` de
   `documentSurfacePose` ⇒ l'aller-retour ombrière ci-dessous rougit. */

const REPONSE = {
  plans: [{
    modules: 24,
    tables: [{ x0: 0, x1: 4, y0: 0, y1: 2 }, { x0: 0, x1: 4, y0: 3, y1: 5 }],
    rangees: [{ y0: 0 }, { y0: 3 }],
  }],
  version_moteur: 'v1',
  hash_entree: 'h-123',
}

const OMBRIERE = {
  repere: 'OMB-1',
  label: 'Ombrière parking',
  buildingId: 'BAT-A',
  largeurM: '30',
  profondeurM: '10',
  clearHeightM: '2.5',
  tiltDeg: '7',
  flowAzimuthDeg: '180',
  moduleLongM: '2.38',
  moduleCourtM: '1.13',
  puissanceWc: '620',
  modulesParTable: '4',
  alleeM: '0',
}

/** ACAL345 — la saisie de référence partagée avec l'écran (`mode_terrain.test.jsx`). */
const SOL = SAISIE_SOL

test('documentSurfacePose(ombrière 620 Wc, allée 0) porte module et allée ; saisieDepuisSurface rend la saisie d’origine', () => {
  const s = documentSurfacePose(OMBRIERE, REPONSE, 'ombriere')
  assert.equal(s.kind, 'ombriere')
  assert.equal(s.moduleWc, 620)
  assert.equal(s.moduleLongM, 2.38)
  assert.equal(s.moduleCourtM, 1.13)
  assert.equal(s.modulesParTable, 4)
  assert.equal(s.alleeM, 0)
  assert.deepEqual(saisieDepuisSurface(s), OMBRIERE)
})

test('le champ au sol suit la même fonction : module et allée, saisie relue à l’identique', () => {
  const s = documentSurfacePose({ ...SOL, alleeM: '1.5' }, REPONSE, 'sol')
  assert.equal(s.kind, 'sol')
  assert.equal(s.terrainSlopeDeg, 3)
  assert.equal(s.moduleWc, 720)
  assert.equal(s.alleeM, 1.5)
  assert.deepEqual(saisieDepuisSurface(s), { ...SOL, alleeM: '1.5' })
})

test('contour tracé centré 12 × 4 m : cotes exactes et positives, relues stables', () => {
  const centre = [[-6.0000011, -2.0000001], [6.0000012, -2.0000001], [6.0000012, 1.9999999], [-6.0000011, 1.9999999]]
  const cotes = saisieDepuisSurface({ ...documentSurfacePose(SOL, REPONSE, 'sol'), contourM: centre })
  assert.equal(cotes.largeurM, '12')
  assert.equal(cotes.profondeurM, '4')
  const s2 = documentSurfacePose({ ...SOL, ...cotes }, REPONSE, 'sol')
  assert.equal(saisieDepuisSurface(s2).largeurM, '12')
  assert.equal(saisieDepuisSurface(s2).profondeurM, '4')
  const biais = [[0, 0], [5, 1], [5, 4], [0, 4]]
  assert.equal('largeurM' in saisieDepuisSurface({ contourM: biais }), false)
})

test('une allée vide est persistée null (jamais 0) et n’est pas relue', () => {
  const s = documentSurfacePose(SOL, REPONSE, 'sol')
  assert.equal(s.alleeM, null)
  assert.equal('alleeM' in saisieDepuisSurface(s), false)
})

test('enregistrer → rouvrir → enregistrer sans toucher : surface octet-identique (module, allée, engine, hashEntree)', () => {
  for (const [saisie, kind] of [[OMBRIERE, 'ombriere'], [SOL, 'sol']]) {
    const premiere = documentSurfacePose(saisie, REPONSE, kind)
    const rouverte = documentSurfacePose(
      { ...saisieDepuisSurface(premiere) }, reponseDepuisSurface(premiere), kind)
    assert.equal(JSON.stringify(rouverte), JSON.stringify(premiere), kind)
    assert.equal(rouverte.engine.hashEntree, 'h-123')
    assert.equal(rouverte.engine.rowPitchM, 3)
  }
})

test('le plan relu n’invente aucune rangée : le pas mesuré revient par _pasRecharge', () => {
  const s = documentSurfacePose(SOL, REPONSE, 'sol')
  const relu = reponseDepuisSurface(s)
  assert.equal(relu._pasRecharge, 3)
  assert.equal(relu.plans[0].rangees, undefined)
})

test('seules les entrées du moteur invalident le plan', () => {
  for (const cle of ['largeurM', 'profondeurM', 'rowAzimuthDeg', 'flowAzimuthDeg', 'tiltDeg',
    'moduleLongM', 'moduleCourtM', 'puissanceWc', 'modulesParTable', 'alleeM']) {
    assert.equal(entreeMoteurChangee(cle), true, cle)
  }
  for (const cle of ['penteTerrainDeg', 'clearHeightM', 'label', 'buildingId', 'repere']) {
    assert.equal(entreeMoteurChangee(cle), false, cle)
  }
})

test('remplacerSurface remplace PAR id (à sa place) et ne touche pas les autres', () => {
  const A = documentSurfacePose({ ...SOL, repere: 'S-A' }, REPONSE, 'sol')
  const B = documentSurfacePose({ ...SOL, repere: 'S-B' }, REPONSE, 'sol')
  const O = documentSurfacePose(OMBRIERE, REPONSE, 'ombriere')
  const B2 = documentSurfacePose({ ...SOL, repere: 'S-B', tiltDeg: '30' }, REPONSE, 'sol')
  const liste = remplacerSurface([A, O, B], B2)
  assert.deepEqual(liste, [A, O, B2])
  const C = documentSurfacePose({ ...SOL, repere: 'S-C' }, REPONSE, 'sol')
  assert.deepEqual(remplacerSurface([A], C), [A, C])
  assert.deepEqual(remplacerSurface(undefined, C), [C])
})

test('retirerSurface retire la surface (genre + id) et rien d’autre', () => {
  const A = documentSurfacePose({ ...SOL, repere: 'S-A' }, REPONSE, 'sol')
  const O = documentSurfacePose({ ...OMBRIERE, repere: 'S-A' }, REPONSE, 'ombriere')
  assert.deepEqual(retirerSurface([A, O], 'sol', 'S-A'), [O])
  assert.deepEqual(retirerSurface([A, O], 'ombriere', 'S-A'), [A])
  assert.deepEqual(retirerSurface(null, 'sol', 'S-A'), [])
})

test('repereLibre propose un repère non pris, par genre', () => {
  const T1 = documentSurfacePose({ ...SOL, repere: 'TERRAIN' }, REPONSE, 'sol')
  const T2 = documentSurfacePose({ ...SOL, repere: 'TERRAIN-2' }, REPONSE, 'sol')
  assert.equal(repereLibre([], 'sol'), 'TERRAIN')
  assert.equal(repereLibre([T1], 'sol'), 'TERRAIN-2')
  assert.equal(repereLibre([T1, T2], 'sol'), 'TERRAIN-3')
  assert.equal(repereLibre([T1], 'ombriere'), 'OMBRIERE')
  assert.equal(surfacesDuGenre([T1, T2], 'ombriere').length, 0)
})

test('les mesures pures restent : nombre, contour, pas, taux', () => {
  assert.equal(nombre(''), null)
  assert.equal(nombre('0'), 0)
  assert.equal(contourTerrain('0', '10'), null)
  assert.equal(pasMesure([{ y0: 0 }]), null)
  assert.equal(tauxOccupation(REPONSE.plans[0].tables, 200), 16 / 200)
})

/* T4-U4-016 / T4-U4-024 / T4-U4-018 — UN compte : pans + champs au sol + ombrières, lu sur le document. */
const PAN = (count, kwc) => ({ id: `z${count}`, vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count, kwc } })
const SURF_SOL = { kind: 'sol', id: 'sol-1', label: 'Champ au sol', moduleWc: 710, engine: { modules: 28 } }
const SURF_OMB = { kind: 'ombriere', id: 'omb-1', label: 'Ombrière parking', moduleWc: 710, engine: { modules: 16 } }

test('totalPose — pan (12) + champ au sol (28) + ombrière (16) = 56 panneaux, le kWc de chacun', () => {
  const t = totalPose({ zones: [PAN(12, 8.52)], poseSurfaces: [SURF_SOL, SURF_OMB] })
  assert.equal(t.panneaux, 56)
  assert.equal(Math.round(t.kwc * 100) / 100, 39.76)
  assert.deepEqual(t.toit, { panneaux: 12, kwc: 8.52 })
  assert.deepEqual(t.surfaces.map((s) => [s.kind, s.libelle, s.modules]), [['sol', 'Champ au sol', 28], ['ombriere', 'Ombrière parking', 16]])
})

test('totalPose — surfaces seules (aucun pan tracé) : 44 panneaux, 31,24 kWc ; un pan vide ne compte pas', () => {
  const vide = { id: 'z0', vertices: [], geometry: null }
  const t = totalPose({ zones: [vide], poseSurfaces: [SURF_SOL, SURF_OMB] })
  assert.equal(t.panneaux, 44)
  assert.equal(Math.round(t.kwc * 100) / 100, 31.24)
  assert.deepEqual(t.toit, { panneaux: 0, kwc: 0 })
})

test('totalPose — une surface sans puissance de module : le compte reste, le kWc n’est pas affirmé', () => {
  const t = totalPose({ zones: [PAN(10, 7.1)], poseSurfaces: [{ ...SURF_SOL, moduleWc: null }] })
  assert.equal(t.panneaux, 38)
  assert.equal(t.kwc, null)
})

/* ACAL1749 (D5) — l'en-tête compte un pan comme le serveur (`ventes/domain/geometrie.py::pans_du_document`, la liste
   des calepinages) : les modules POSÉS (`geometry.panels`) d'abord, `geometry.count` seulement à défaut. Un document copié
   dont le `count` (12) ne décrit pas ses modules posés (2) disait 164 en tête et 148 dans la liste ; son kWc, celui du
   `count`, n'est pas affirmé pour les modules posés. Test-du-test : relire `count` d'abord ⇒ 12 revient, rouge. */
test('totalPose — un pan compte ses modules posés (geometry.panels), comme la liste ; le kWc d’un autre compte n’est pas dit', () => {
  const pose = (n) => Array.from({ length: n }, (_, i) => ({ cx: i, cy: 0 }))
  const copie = { id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 12, kwc: 8.64, panels: pose(2) } }
  const t = totalPose({ zones: [copie], poseSurfaces: [] })
  assert.equal(t.panneaux, 2)
  assert.equal(t.kwc, null)
  // Un document de l'atelier (count = modules posés) garde son compte ET son kWc.
  const sain = { id: 'z2', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 12, kwc: 8.64, panels: pose(12) } }
  assert.deepEqual(totalPose({ zones: [sain], poseSurfaces: [] }).toit, { panneaux: 12, kwc: 8.64 })
})

/* Lot 73 (e) — toit à deux pans, 14 modules du MÊME module (715 Wc), 7 par pan : la somme des pans vaut la puissance
   du serveur (14 × 715 Wc), jamais un pan compté au 720 W par défaut. */
test('totalPose — deux pans de 7 modules 715 Wc : 14 panneaux, la somme des pans vaut 14 × 715 Wc', () => {
  const pose = (n) => Array.from({ length: n }, (_, i) => ({ cx: i, cy: 0 }))
  const pan = (id) => ({ id, vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 7, kwc: 7 * 0.715, moduleId: 'produit-715', panels: pose(7) } })
  const t = totalPose({ zones: [pan('z1'), pan('z2')], poseSurfaces: [] })
  assert.equal(t.panneaux, 14)
  assert.equal(Math.round(t.kwc * 1000), 14 * 715)
})

test('totalPose — aucun document : null', () => {
  assert.equal(totalPose(null), null)
})

/* « Prêt à envoyer ? » (ligne « Puissance annoncée cohérente ») sert le MÊME total que cet en-tête : le serveur
   (`KwcCoherentTest`, `test_pret_a_envoyer.py`) lit ce document exact — toit 6 modules / 4,26 kWc + champ au sol
   40 × 710 Wc — et attend « 32,66 kWc » ; le champ au sol seul : « 28,40 kWc ». Les deux fichiers portent les mêmes entrées. */
test('totalPose — toit 4,26 kWc + champ au sol 40 × 710 Wc = 32,66 kWc ; le champ au sol seul = 28,40 kWc', () => {
  const sol = { kind: 'sol', id: 's1', moduleWc: 710, engine: { modules: 40 } }
  assert.equal(totalPose({ zones: [PAN(6, 4.26)], poseSurfaces: [sol] }).kwc.toFixed(2), '32.66')
  assert.equal(totalPose({ zones: [], poseSurfaces: [sol] }).kwc.toFixed(2), '28.40')
})

/* Lot 25 — le marqueur `engine.repereTables = "rangees"` : écrit SEULEMENT quand la demande a été tournée (la réponse
   porte alors la clé d'écran `_repereTables`, posée par l'appelant du moteur), relu, recopié ; absent sinon, sans clé
   vide — un document sans marqueur reste octet-identique à celui d'avant. */
const TRACE_40_10 = {
  kind: 'sol', id: 'TERRAIN', areaM2: 400,
  vertices: [[-7.59, 33.57], [-7.58, 33.57], [-7.58, 33.56], [-7.59, 33.56]],
  contourM: [[-20, -5], [20, -5], [20, 5], [-20, 5]],
}

test('marqueur (lot 25) : réponse tournée ⇒ engine.repereTables = "rangees", gardé à la réouverture', () => {
  const s = documentSurfacePose({ ...SOL, rowAzimuthDeg: '90' }, { ...REPONSE, _repereTables: 'rangees' }, 'sol', TRACE_40_10)
  assert.equal(s.engine.repereTables, 'rangees')
  const relu = reponseDepuisSurface(s)
  assert.equal(relu._repereTables, 'rangees')
  const rouverte = documentSurfacePose(saisieDepuisSurface(s), relu, 'sol', s)
  assert.equal(JSON.stringify(rouverte), JSON.stringify(s))
})

test('marqueur (lot 25) : réponse non tournée ⇒ aucune clé, document identique à celui d’avant, relu sans marqueur', () => {
  const s = documentSurfacePose({ ...SOL, rowAzimuthDeg: '90' }, REPONSE, 'sol', TRACE_40_10)
  assert.equal('repereTables' in s.engine, false)
  assert.deepEqual(Object.keys(s.engine), ['modules', 'rowPitchM', 'tables', 'groundCoverageRatio', 'versionMoteur', 'hashEntree'])
  const relu = reponseDepuisSurface(s)
  assert.equal('_repereTables' in relu, false)
  const rouverte = documentSurfacePose(saisieDepuisSurface(s), relu, 'sol', s)
  assert.equal(JSON.stringify(rouverte), JSON.stringify(s))
  // Une valeur inconnue n'est pas le marqueur : rien n'est écrit.
  const autre = documentSurfacePose(SOL, { ...REPONSE, _repereTables: 'carte' }, 'sol')
  assert.equal('repereTables' in autre.engine, false)
})
