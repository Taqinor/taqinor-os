// CAL56 — préréts de forme de toiture (2/4 pans, appentis, plat) : géométrie PURE qui
// GÉNÈRE les pans depuis un contour fermé + une pente saisie, au lieu du choix binaire
// plat/pente par zone. Testé hors DOM/Three (pure geometry in, geometry out).
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { numeroterDocument, poserEtiquettesNumeros, registreAtelier } from './numerotation'; // R3 (visuel lot 7)
import { identifiantsModulesParCellule, numerosStablesDuPan } from './libellesAffectation'; // R3 (visuel lot 7)
import { creerCanalTeinte } from './canalTeinte'; // ACAL1621
import { cibleVue, appliquerVue } from './vuesCamera';
import { dimensionsTexture, makeCanadianPanelTexture } from './panelTexture'; // ACAL1839
import { teintesBatiment, TEINTES_PRESENTATION, jeuDeLaScene, presentationClient, ombresObstacles, porteeOmbreSolM, solOmbreClient, cadreOmbreClient, MARGE_POSE_M, PORTEE_OMBRE_SOL_MAX_M } from './jeuPresentation'; // ACAL1839, lot 8
import { ELEVATION_AFFICHAGE_MIN_DEG } from './threeShared'; // lot 8
import { cielSuitLeSoleil } from './ciel'; // lot 8
import * as THREE from 'three'; // ACAL1984
import { aplatirEnPlan, poserOeil, verreEtOeilAtelier } from './oeilCamera'; // ACAL1984, T4-U1-017, LOT 6
import { boiteObstacle } from './obstacle3d'; // ACAL1820
import {
  generateRoofShapePans,
  computeRidgeLifts,
  computeMixedAltitudeOffsets,
  type RoofShapePan,
  type RidgePan,
  hdTargetSize,
  HD_MAX_SIDE_PX,
  HD_SCALES,
  buildAffectationColoring,
  affectationColorFn,
  affectationGroupKey,
  couleurParAffectation,
  lireCouleurServie,
  AFFECTATION_UNASSIGNED,
  type AffectationRow,
  projectPlanView,
  type MixedRidgePan,
  construireChampPose,
  construireOmbriere,
  pasInterRangeeMesure,
  type PlanMoteurSurface,
  capturerApresRendu,
  imageEntierementTransparente,
  ecrireTeintesPanneaux, // ACAL1408
  GAIN_TEINTE_PANNEAU, // ACAL1408
  clePanAffectation, // ACAL1516
  materiauVerre, // ACAL1984
  srgbVersLineaire, teinteDalleSelonTheme, creerTeintesDalle, suivreThemeDalles, OPACITE_VOILE_NUIT, // ACAL1828
  ouverturesDesMurs, geometrieOuvertures, materiauxOuvertures, OUVERTURES, GROUPE_OUVERTURES, type Ouverture, // ACAL1839 (suite)
} from './scene3d';
import { couleurAccesActive } from '../../lib/shadingEngine'; // ACAL1408
import { TEINTE_OMBRAGE_NON_CALCULE } from './legendeAcces'; // ACAL1984
import { buildAreasFromShape } from './zones';
import { coinLePlusProche, positionsPoignees, projeterPoignees } from './poigneesSommets3d'; // ACAL1185
import { DEG2M } from './constants'; // ACAL1185
import { poseMasqueeSurCoque, celluleDessinee } from './poseMasquee'; // ACAL1945 (revue)
import { decouperContour, monterFormesToit } from './formesToit';
import { geodesicAreaM2, type LngLat } from '../../lib/roof';
import { rectRing } from './harnaisAtelier';
import { modulesDuDocument, panelQuadsLngLat } from './modulesGeo'; // ACAL528
import { porteeAppliquee, poserTrianglesDeRangee } from './piedsChassis'; // ACAL579
import { readFileSync } from 'node:fs'; // ACAL579
import { resolve } from 'node:path'; // ACAL579
import { panelQuadsLngLat as panelQuadsViaScene3d } from './scene3d';
import { MODULE_ATELIER_PAR_DEFAUT } from '../../lib/roofPro2';
import { createScene3d } from './scene3d'; // T4-X7-015
import { creerCoucheElectrique, ID_CALQUE_ELECTRIQUE } from './electrique3d'; // T4-X7-015
import type { Ctx } from './context'; // T4-X7-015
import { poserEtapeAtelier, poserPresentation, CALQUES_EDITION } from './presentationCarte'; // T4-X7-015 ; ACAL1839

const sumAreaM2 = (pans: RoofShapePan[]): number => pans.reduce((s, p) => s + geodesicAreaM2(p.vertices), 0);

describe('CAL56 — generateRoofShapePans', () => {
  it('contour < 3 sommets → aucun pan', () => {
    expect(generateRoofShapePans([[0, 0], [1, 1]], 'hip')).toEqual([]);
  });

  it('plat : un seul pan = le contour entier', () => {
    const ring = rectRing(8, 6);
    const pans = generateRoofShapePans(ring, 'flat');
    expect(pans).toHaveLength(1);
    expect(pans[0].vertices).toEqual(ring);
    expect(sumAreaM2(pans)).toBeCloseTo(geodesicAreaM2(ring), 3);
  });

  it('appentis : un seul pan, azimut = perpendiculaire au grand côté', () => {
    const ring = rectRing(10, 6); // grand côté E-O → face nord/sud
    const pans = generateRoofShapePans(ring, 'shed');
    expect(pans).toHaveLength(1);
    expect(sumAreaM2(pans)).toBeCloseTo(geodesicAreaM2(ring), 3);
    // La face est perpendiculaire au grand côté (E-O) → un azimut proche de 0°/180° (± petit écart).
    const az = pans[0].facingAzimuthDeg;
    const nearNorthOrSouth = Math.min(Math.abs(az - 0), Math.abs(az - 180), Math.abs(az - 360));
    expect(nearNorthOrSouth).toBeLessThan(5);
  });

  it('4 pans (croupe) : la somme des surfaces égale EXACTEMENT la surface au sol projetée', () => {
    const ring = rectRing(8, 6);
    const pans = generateRoofShapePans(ring, 'hip');
    expect(pans).toHaveLength(4); // un pan par arête du contour à 4 sommets
    expect(sumAreaM2(pans)).toBeCloseTo(geodesicAreaM2(ring), 2);
    // E110-6 — un rectangle non carré : deux croupes triangulaires et deux longs pans trapézoïdaux (voir croupes.test.ts).
    expect(pans.map((p) => p.vertices.length).sort()).toEqual([3, 3, 4, 4]);
  });

  it('2 pans (gable) : deux pans qui se font face, faîtière centrale — aire conservée', () => {
    const ring = rectRing(10, 6);
    const pans = generateRoofShapePans(ring, 'gable');
    expect(pans).toHaveLength(2);
    expect(sumAreaM2(pans)).toBeCloseTo(geodesicAreaM2(ring), 2);
    // Les deux pans se font face (azimuts opposés à ~180° l'un de l'autre).
    const diff = Math.abs(pans[0].facingAzimuthDeg - pans[1].facingAzimuthDeg);
    const opposed = Math.min(diff, 360 - diff);
    expect(opposed).toBeGreaterThan(170);
  });

  it('un contour carré redécoupé en 4 pans reste cohérent (surfaces positives, aucun pan dégénéré)', () => {
    const ring = rectRing(6, 6);
    const pans = generateRoofShapePans(ring, 'hip');
    for (const p of pans) expect(geodesicAreaM2(p.vertices)).toBeGreaterThan(0);
    expect(sumAreaM2(pans)).toBeCloseTo(geodesicAreaM2(ring), 2);
  });
});

// ═══════════ CALX96 — préréts EN L / EN T (contour concave) ═══════════
/** Contour EN L (6 sommets, même convention que `rectRing` : anneau ouvert) : un rectangle
 *  plein widthM × depthM dont le coin NORD-EST est amputé d'une encoche
 *  notchWidthM × notchDepthM — le coin réflexe est le sommet intérieur de l'encoche. */
function lShapeRing(widthM: number, depthM: number, notchWidthM: number, notchDepthM: number, lng0 = -7.6, lat0 = 33.5): LngLat[] {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const at = (xM: number, yM: number): LngLat => [lng0 + xM / mPerDegLng, lat0 + yM / mPerDegLat];
  const xNotch = widthM - notchWidthM;
  const yNotch = depthM - notchDepthM;
  return [at(0, 0), at(widthM, 0), at(widthM, yNotch), at(xNotch, yNotch), at(xNotch, depthM), at(0, depthM)];
}

/** Contour EN T (8 sommets) : une barre pleine barWidthM × barDepthM posée SUR un montant
 *  (stem) stemWidthM × stemDepthM centré sous elle — DEUX sommets réflexes, un de chaque côté
 *  du montant. */
function tShapeRing(barWidthM: number, barDepthM: number, stemWidthM: number, stemDepthM: number, lng0 = -7.6, lat0 = 33.5): LngLat[] {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const at = (xM: number, yM: number): LngLat => [lng0 + xM / mPerDegLng, lat0 + yM / mPerDegLat];
  const stemX0 = (barWidthM - stemWidthM) / 2;
  const stemX1 = stemX0 + stemWidthM;
  return [
    at(stemX0, 0),
    at(stemX1, 0),
    at(stemX1, stemDepthM),
    at(barWidthM, stemDepthM),
    at(barWidthM, stemDepthM + barDepthM),
    at(0, stemDepthM + barDepthM),
    at(0, stemDepthM),
    at(stemX0, stemDepthM),
  ];
}

describe('CALX96 — generateRoofShapePans (l_gable/t_gable, contour concave)', () => {
  it('L à 6 sommets : la somme des aires des pans égale l’aire du contour à 10⁻⁶ près', () => {
    const ring = lShapeRing(10, 10, 4, 4);
    const pans = generateRoofShapePans(ring, 'l_gable');
    const total = geodesicAreaM2(ring);
    expect(sumAreaM2(pans) / total).toBeCloseTo(1, 6);
  });

  it('L à 6 sommets : 2 ailes (2 axes de faîtière) → 4 pans, tous d’aire positive', () => {
    const ring = lShapeRing(10, 10, 4, 4);
    const pans = generateRoofShapePans(ring, 'l_gable');
    expect(pans).toHaveLength(4);
    for (const p of pans) expect(geodesicAreaM2(p.vertices)).toBeGreaterThan(0);
  });

  it('L asymétrique (encoche décentrée) : aire conservée quelle que soit la position du coin', () => {
    const ring = lShapeRing(14, 9, 6, 5);
    const pans = generateRoofShapePans(ring, 'l_gable');
    expect(sumAreaM2(pans) / geodesicAreaM2(ring)).toBeCloseTo(1, 6);
  });

  it('T à 8 sommets : 3 ailes (3 axes de faîtière) → 6 pans, aire conservée', () => {
    const ring = tShapeRing(12, 4, 4, 6);
    const pans = generateRoofShapePans(ring, 't_gable');
    expect(pans).toHaveLength(6);
    expect(sumAreaM2(pans) / geodesicAreaM2(ring)).toBeCloseTo(1, 6);
  });

  it('un contour CONVEXE soumis à l_gable est refusé en nommant la raison (jamais un découpage faux)', () => {
    const ring = rectRing(10, 6);
    expect(() => generateRoofShapePans(ring, 'l_gable')).toThrow(/concave|convexe/i);
  });

  it('un contour CONVEXE soumis à t_gable est refusé en nommant la raison', () => {
    const ring = rectRing(10, 6);
    expect(() => generateRoofShapePans(ring, 't_gable')).toThrow(/concave|convexe/i);
  });

  it('buildAreasFromShape (zones.ts) traduit l_gable SANS changement — roofType pitched pour chaque pan', () => {
    const ring = lShapeRing(10, 10, 4, 4);
    const pans = generateRoofShapePans(ring, 'l_gable');
    let n = 0;
    const areas = buildAreasFromShape(pans, 'l_gable', 28, () => `wing${n++}`);
    expect(areas).toHaveLength(pans.length);
    expect(new Set(areas.map((a) => a.id)).size).toBe(pans.length);
    for (const a of areas) {
      expect(a.roofType).toBe('pitched');
      expect(a.pitchDeg).toBe(28);
    }
  });
});

describe('CAL56 — buildAreasFromShape (zones.ts)', () => {
  it("traduit chaque pan en AreaRecord — 'flat' → roofType plat, sinon pente saisie inchangée", () => {
    const ring = rectRing(8, 6);
    const pans = generateRoofShapePans(ring, 'hip');
    let n = 0;
    const areas = buildAreasFromShape(pans, 'hip', 30, () => `a${n++}`);
    expect(areas).toHaveLength(4);
    expect(new Set(areas.map((a) => a.id)).size).toBe(4); // ids distincts
    for (const a of areas) {
      expect(a.roofType).toBe('pitched');
      expect(a.pitchDeg).toBe(30); // jamais réinventée — celle saisie par l'utilisateur
      expect(a.result).toBeNull();
      expect(a.neededAuto).toBe(true);
    }
  });

  it("préré 'flat' → roofType flat pour chaque pan (ici un seul)", () => {
    const ring = rectRing(8, 6);
    const pans = generateRoofShapePans(ring, 'flat');
    const areas = buildAreasFromShape(pans, 'flat', 0, () => 'z0');
    expect(areas).toHaveLength(1);
    expect(areas[0].roofType).toBe('flat');
  });
});

// ═══════════ CAL61 — calage d'altitude MIXTE (pans plats + pans en pente) ═══════════
/** Rectangle ENU (m), x ∈ [x0, x0+w], y ∈ [y0, y0+h] — anneau ouvert. */
function enuRect(x0: number, y0: number, w: number, h: number): [number, number][] {
  return [
    [x0, y0],
    [x0 + w, y0],
    [x0 + w, y0 + h],
    [x0, y0 + h],
  ];
}

describe('CAL61 — computeMixedAltitudeOffsets', () => {
  it('NON-RÉGRESSION : un ensemble 100 % pente donne EXACTEMENT computeRidgeLifts (au mm près)', () => {
    // Deux pans en pente accolés sur leur côté est/ouest, faces opposées (même géométrie
    // que le test W107 existant côté scene3d).
    const a: RidgePan = { ringENU: enuRect(0, 0, 10, 6), facingAzimuthDeg: 90, tiltDeg: 20 };
    const b: RidgePan = { ringENU: enuRect(10, 0, 10, 6), facingAzimuthDeg: 270, tiltDeg: 20 };
    const expected = computeRidgeLifts([a, b]);
    const mixed: MixedRidgePan[] = [
      { ...a, pitched: true },
      { ...b, pitched: true },
    ];
    const got = computeMixedAltitudeOffsets(mixed);
    expect(got[0]).toBeCloseTo(expected[0], 9);
    expect(got[1]).toBeCloseTo(expected[1], 9);
  });

  it('un pan plat ISOLÉ (aucun voisin en pente) garde un offset de 0 (rendu inchangé)', () => {
    const flat: MixedRidgePan = { ringENU: enuRect(0, 0, 8, 6), facingAzimuthDeg: 180, tiltDeg: 0, pitched: false };
    const other: MixedRidgePan = { ringENU: enuRect(100, 100, 8, 6), facingAzimuthDeg: 180, tiltDeg: 0, pitched: false };
    expect(computeMixedAltitudeOffsets([flat, other])).toEqual([0, 0]);
  });

  it('un pan plat accolé à l’ÉGOUT d’un pan en pente (le point le plus bas) reste au niveau 0', () => {
    // Face sud (180°) : l'égout est le côté SUD (y minimal). Pan en pente y∈[0,6], pan
    // plat accolé juste au sud, y∈[-6,0] — arête partagée exactement à l'égout.
    const pitched: MixedRidgePan = { ringENU: enuRect(0, 0, 10, 6), facingAzimuthDeg: 180, tiltDeg: 30, pitched: true };
    const flat: MixedRidgePan = { ringENU: enuRect(0, -6, 10, 6), facingAzimuthDeg: 180, tiltDeg: 0, pitched: false };
    const offsets = computeMixedAltitudeOffsets([pitched, flat]);
    expect(offsets[0]).toBeCloseTo(0, 9); // pan en pente isolé → aucun lift
    expect(offsets[1]).toBeCloseTo(0, 6); // accolé à l'égout → aucune marche
  });

  it('un pan plat accolé au FAÎTAGE d’un pan en pente monte à sa hauteur exacte (tan(pente)×profondeur)', () => {
    // Même pan en pente, mais le pan plat est accolé au NORD (côté haut de pente).
    const pitched: MixedRidgePan = { ringENU: enuRect(0, 0, 10, 6), facingAzimuthDeg: 180, tiltDeg: 30, pitched: true };
    const flat: MixedRidgePan = { ringENU: enuRect(0, 6, 10, 6), facingAzimuthDeg: 180, tiltDeg: 0, pitched: false };
    const offsets = computeMixedAltitudeOffsets([pitched, flat]);
    const expectedH = 6 * Math.tan((30 * Math.PI) / 180);
    expect(offsets[1]).toBeCloseTo(expectedH, 6);
  });

  it('un pan plat touchant DEUX pans en pente de hauteurs différentes monte au niveau du PLUS HAUT (jamais transpercé)', () => {
    const low: MixedRidgePan = { ringENU: enuRect(0, 0, 10, 3), facingAzimuthDeg: 180, tiltDeg: 15, pitched: true };
    const high: MixedRidgePan = { ringENU: enuRect(10, 0, 10, 3), facingAzimuthDeg: 180, tiltDeg: 45, pitched: true };
    // Pan plat qui longe l'égout (y=0) des deux pans en pente, sur toute leur largeur.
    const flat: MixedRidgePan = { ringENU: enuRect(0, -6, 20, 6), facingAzimuthDeg: 180, tiltDeg: 0, pitched: false };
    const offsets = computeMixedAltitudeOffsets([low, high, flat]);
    // Les deux pans en pente touchent l'égout du plat exactement à leur propre hauteur 0
    // (aucun lift, isolés l'un de l'autre — pas de faîtière commune) : le plat reste à 0.
    expect(offsets[2]).toBeCloseTo(0, 6);
  });

  it('moins de 2 pans → aucun offset (garde-fou)', () => {
    const solo: MixedRidgePan = { ringENU: enuRect(0, 0, 8, 6), facingAzimuthDeg: 180, tiltDeg: 20, pitched: true };
    expect(computeMixedAltitudeOffsets([solo])).toEqual([0]);
  });
});

// CAL180 — dimensions de la cible HORS ÉCRAN. Partie PURE du rendu haute résolution :
// le facteur est RABAISSÉ quand le plafond l'impose, et le facteur effectif est rendu
// à l'appelant (il ne le suppose jamais).
describe('CAL180 — hdTargetSize', () => {
  it('2× et 3× sont les facteurs proposés', () => {
    expect([...HD_SCALES]).toEqual([2, 3]);
  });

  it('agrandit exactement du facteur demandé quand le plafond le permet', () => {
    expect(hdTargetSize(1280, 720, 2)).toEqual({ width: 2560, height: 1440, scale: 2 });
    expect(hdTargetSize(1280, 720, 3)).toEqual({ width: 3840, height: 2160, scale: 3 });
  });

  it('rabaisse le facteur plutôt que de dépasser le plafond', () => {
    const t = hdTargetSize(4000, 2000, 3)!;
    expect(t.width).toBeLessThanOrEqual(HD_MAX_SIDE_PX);
    expect(t.height).toBeLessThanOrEqual(HD_MAX_SIDE_PX);
    expect(t.scale).toBeLessThan(3);
    expect(t.width).toBe(HD_MAX_SIDE_PX);
  });

  it('un canvas déjà plus grand que le plafond n’est jamais réduit sous 1×', () => {
    const t = hdTargetSize(10000, 800, 2)!;
    expect(t.scale).toBe(1);
    expect(t.width).toBe(10000);
  });

  it('un canvas sans surface ne produit aucune cible (jamais une taille inventée)', () => {
    expect(hdTargetSize(0, 720, 2)).toBeNull();
    expect(hdTargetSize(1280, 0, 2)).toBeNull();
    expect(hdTargetSize(Number.NaN, 720, 2)).toBeNull();
    expect(hdTargetSize(1280, 720, 0)).toBeNull();
  });
});

// CAL126 — TEINTE PAR CHAÎNE / PAR MPPT. Les couleurs viennent EXCLUSIVEMENT de la table
// `electrique.affectation` du serveur (CAL125) : aucun calcul de partition côté écran.
// Un module non affecté est GRIS et COMPTÉ dans la légende. Les lignes ci-dessous sont
// exactement celles de `contract_samples/calepinage_resultat.json`.
const BLEU = 'rgb(30, 144, 255)';
const ORANGE = 'rgb(255, 140, 0)';
const GRIS = 'rgb(140, 143, 148)';
const AFFECTATION: AffectationRow[] = [
  { module: 'PAN-A#1', pan: 'PAN-A', chaine: 1, onduleur: 1, mppt: 1, couleur_chaine: BLEU, couleur_mppt: ORANGE },
  { module: 'PAN-A#2', pan: 'PAN-A', chaine: 1, onduleur: 1, mppt: 1, couleur_chaine: BLEU, couleur_mppt: ORANGE },
  { module: 'PAN-B#1', pan: 'PAN-B', chaine: 2, onduleur: 1, mppt: 2, couleur_chaine: ORANGE, couleur_mppt: BLEU },
  { module: 'PAN-B#2', pan: 'PAN-B', chaine: 2, onduleur: 1, mppt: 2, couleur_chaine: ORANGE, couleur_mppt: BLEU },
  { module: 'PAN-B#3', pan: 'PAN-B', chaine: null, onduleur: null, mppt: null, couleur_chaine: GRIS, couleur_mppt: GRIS },
];

describe('CAL126 — la couleur vient de la table, jamais d’un calcul d’écran', () => {
  it('deux modules de la MÊME chaîne ont la MÊME couleur, deux chaînes en ont deux', () => {
    const { colorByModule } = buildAffectationColoring(AFFECTATION, 'chaine');
    expect(colorByModule.get('PAN-A#1')).toEqual(colorByModule.get('PAN-A#2'));
    expect(colorByModule.get('PAN-B#1')).toEqual(colorByModule.get('PAN-B#2'));
    expect(colorByModule.get('PAN-A#1')).not.toEqual(colorByModule.get('PAN-B#1'));
  });

  it('la couleur est celle de la ligne SERVIE, selon le mode — jamais une palette locale', () => {
    const chaine = buildAffectationColoring(AFFECTATION, 'chaine').colorByModule;
    expect(chaine.get('PAN-A#1')).toEqual(lireCouleurServie(BLEU));
    expect(chaine.get('PAN-B#1')).toEqual(lireCouleurServie(ORANGE));
    // Mode MPPT : la couleur d'entrée, pas celle de chaîne (échanger les deux champs ⇒ rouge).
    const mppt = buildAffectationColoring(AFFECTATION, 'mppt').colorByModule;
    expect(mppt.get('PAN-A#1')).toEqual(lireCouleurServie(ORANGE));
    expect(mppt.get('PAN-B#1')).toEqual(lireCouleurServie(BLEU));
  });

  it('une couleur servie illisible ou absente laisse le module gris', () => {
    expect(lireCouleurServie('rgb(300, 0, 0)')).toBeNull();
    expect(lireCouleurServie(null)).toBeNull();
    const { colorByModule } = buildAffectationColoring(
      [{ module: 'X#1', chaine: 1, mppt: 1 }], 'chaine');
    expect(colorByModule.get('X#1')).toEqual(AFFECTATION_UNASSIGNED);
  });

  it('un module NON affecté est gris et COMPTÉ dans la légende (il ne disparaît pas)', () => {
    const { colorByModule, legend } = buildAffectationColoring(AFFECTATION, 'chaine');
    expect(colorByModule.get('PAN-B#3')).toEqual(AFFECTATION_UNASSIGNED);
    const nonAffecte = legend.find((e) => e.key === null)!;
    expect(nonAffecte.label).toBe('Non affecté');
    expect(nonAffecte.count).toBe(1);
    expect(legend.at(-1)).toBe(nonAffecte); // toujours en fin de légende
    expect(legend.reduce((n, e) => n + e.count, 0)).toBe(AFFECTATION.length); // rien de perdu
  });

  it('la légende nomme les chaînes et compte leurs modules', () => {
    const { legend } = buildAffectationColoring(AFFECTATION, 'chaine');
    expect(legend.filter((e) => e.key !== null).map((e) => [e.label, e.count])).toEqual([
      ['Chaîne 1', 2],
      ['Chaîne 2', 2],
    ]);
  });
});

describe('ACAL286 — la teinte atteint le canal instanceColor du module PAN-A#1', () => {
  /** Un buffer `instanceColor` minimal : on lit ce qui a été écrit, comme le canal réel. */
  const tampon = (n: number) => {
    const rgb: number[][] = Array.from({ length: n }, () => [1, 1, 1]);
    return { rgb, setXYZ: (i: number, r: number, g: number, b: number) => { rgb[i] = [r, g, b]; } };
  };

  it('setStringColoring appliquée : la couleur d’instance du module PAN-A#1 est la couleur_chaine de sa ligne', () => {
    const coloring = buildAffectationColoring(AFFECTATION, 'chaine');
    // Cellules de lattice occupées 4, 7, 9 du pan « PAN-A » : rangs 1, 2, 3.
    const cellules = [4, 7, 9];
    const fn = couleurParAffectation(coloring, cellules, 'PAN-A')!;
    const buf = tampon(cellules.length);
    cellules.forEach((c, i) => { const col = fn(c); buf.setXYZ(i, col.r, col.g, col.b); });
    const bleu = lireCouleurServie(BLEU)!;
    expect(buf.rgb[0]).toEqual([bleu.r, bleu.g, bleu.b]); // PAN-A#1
    expect(buf.rgb[1]).toEqual([bleu.r, bleu.g, bleu.b]); // PAN-A#2 : même chaîne
    // PAN-A#3 n'est pas dans la table : gris, jamais une couleur de groupe au hasard.
    expect(buf.rgb[2]).toEqual([AFFECTATION_UNASSIGNED.r, AFFECTATION_UNASSIGNED.g, AFFECTATION_UNASSIGNED.b]);
  });

  it('table vide ou non servie ⇒ aucune coloration (null)', () => {
    expect(couleurParAffectation(null, [0, 1], 'PAN-A')).toBeNull();
    expect(couleurParAffectation(buildAffectationColoring([], 'chaine'), [0, 1], 'PAN-A')).toBeNull();
  });
});

// R3 (visuel lot 7) — le serveur nomme chaque module `<pan>#<n>`, `n` le numéro STABLE du document
// (`production.py::cle_de_module`) ; la scène nommait par le RANG. Pose dont le compteur a grandi
// (n = 2236…2275) : aucun module teinté. Les clés de la scène viennent désormais des `panels[].n` du
// document absorbé (`registreAtelier`), avec le même repli que le serveur (rang).
describe('R3 — la clé de module de la scène est celle du serveur (`panels[].n`)', () => {
  const COULEURS = [BLEU, ORANGE, 'rgb(44, 160, 44)', 'rgb(214, 39, 40)', 'rgb(148, 103, 189)']; // forme servie
  const docDe = (pans: { id: string; numeros: (number | undefined)[] }[]) => ({
    version: 2,
    zones: pans.map(({ id, numeros }) => ({
      id,
      label: `Zone ${id}`,
      geometry: { panels: numeros.map((n, i) => ({ cx: i * 1.2, cy: 0, ...(n === undefined ? {} : { n }) })) },
    })),
  });
  /** Les lignes servies d'un pan : chaînes de `parChaine` modules, couleur servie par chaîne. */
  const lignesServies = (pan: string, numeros: number[], parChaine: number, decalage = 0): AffectationRow[] =>
    numeros.map((n, i) => {
      const chaine = Math.floor(i / parChaine) + 1 + decalage;
      return { module: `${pan}#${n}`, chaine, mppt: 1, couleur_chaine: COULEURS[(chaine - 1) % COULEURS.length] };
    });
  const plage = (debut: number, compte: number) => Array.from({ length: compte }, (_, i) => debut + i);
  afterEach(() => registreAtelier.oublier());

  it('n = 2236…2275, 5 chaînes servies `area-2#2236…` ⇒ chaque module a la couleur de SA chaîne', () => {
    const numeros = plage(2236, 40);
    registreAtelier.absorberDocument(docDe([{ id: 'area-2', numeros }]));
    const coloring = buildAffectationColoring(lignesServies('area-2', numeros, 8), 'chaine');
    const cellules = plage(10, 40).map((c) => c * 2); // cellules de lattice non contiguës, rangs 1…40
    const fn = couleurParAffectation(coloring, cellules, clePanAffectation({ id: 'area-2' }))!;
    cellules.forEach((cellule, i) => {
      expect(fn(cellule)).toEqual(lireCouleurServie(COULEURS[Math.floor(i / 8)]));
    });
    expect(identifiantsModulesParCellule(cellules, 'area-2')[cellules[0]]).toBe('area-2#2236');
  });

  it('pose neuve n = 1…16 : clés et teintes identiques à celles du rang (inchangé)', () => {
    const numeros = plage(1, 16);
    registreAtelier.absorberDocument(docDe([{ id: 'area-2', numeros }]));
    const cellules = plage(0, 16);
    const parRang = cellules.map((c, i) => [c, `area-2#${i + 1}`]);
    const ids = identifiantsModulesParCellule(cellules, 'area-2');
    expect(cellules.map((c) => [c, ids[c]])).toEqual(parRang);
    const fn = couleurParAffectation(buildAffectationColoring(lignesServies('area-2', numeros, 8), 'chaine'), cellules, 'area-2')!;
    expect(cellules.map(fn)).toEqual(cellules.map((_, i) => lireCouleurServie(COULEURS[Math.floor(i / 8)])));
  });

  it('deux pans, chacun sa numérotation : chaque module prend la couleur de SA ligne, aucun échange', () => {
    const a = [101, 102, 103, 104];
    const b = [7, 8, 10, 11]; // le 9 a été retiré : numéro vacant
    registreAtelier.absorberDocument(docDe([{ id: 'area-1', numeros: a }, { id: 'area-2', numeros: b }]));
    const lignes = [...lignesServies('area-1', a, 2), ...lignesServies('area-2', b, 2, 2)];
    const coloring = buildAffectationColoring(lignes, 'chaine');
    const fnA = couleurParAffectation(coloring, [3, 1, 2, 0], 'area-1')!; // ordre de rendu ≠ ordre trié
    const fnB = couleurParAffectation(coloring, [0, 1, 2, 3], 'area-2')!;
    expect([0, 1, 2, 3].map(fnA)).toEqual([0, 0, 1, 1].map((k) => lireCouleurServie(COULEURS[k])));
    expect([0, 1, 2, 3].map(fnB)).toEqual([2, 2, 3, 3].map((k) => lireCouleurServie(COULEURS[k])));
    expect(identifiantsModulesParCellule([0, 1, 2, 3], 'area-2')).toEqual(b.map((n) => `area-2#${n}`));
  });

  it('repli = le RANG, comme le serveur : document sans n, n partiel, n en double, pose non enregistrée', () => {
    const rang = (pan: string, compte: number) => plage(1, compte).map((i) => `${pan}#${i}`);
    const cellules = plage(0, 3);
    expect(identifiantsModulesParCellule(cellules, 'jamais-lu')).toEqual(rang('jamais-lu', 3)); // estimateur public
    registreAtelier.absorberDocument(docDe([
      { id: 'sans-n', numeros: [undefined, undefined, undefined] },
      { id: 'partiel', numeros: [40, undefined, 42] },
      { id: 'double', numeros: [5, 5, 6] },
      { id: 'repave', numeros: [2236, 2237] }, // 2 au document, 3 cellules à l'écran
    ]));
    for (const pan of ['sans-n', 'partiel', 'double', 'repave']) {
      expect(identifiantsModulesParCellule(cellules, pan)).toEqual(rang(pan, 3));
    }
    expect(numerosStablesDuPan([{ n: 3 }, { n: 0 }])).toEqual([]);
    expect(numerosStablesDuPan(null)).toEqual([]);
  });

  // R3 point 2 — appariement par EMPLACEMENT. Le document stocké est dans un ordre ≠ celui des instances.
  const stockeMelange = (id: string, places: [number, number][], numeros: (number | undefined)[]) => ({
    zones: [{ id, geometry: { panels: places.map(([cx, cy], i) => ({ cx, cy, ...(numeros[i] === undefined ? {} : { n: numeros[i] }) })) } }],
  });

  it('chaîne réelle (rendu → coloration) : stocké dans un AUTRE ordre, chaque module prend la couleur de SA ligne', () => {
    const rendus = plage(0, 40).map((i) => ({ cx: (i % 10) * 1.2, cy: Math.floor(i / 10) * 2.1 }));
    const ordre = plage(0, 40).reverse(); // document écrit à l'envers
    const nDe = (i: number) => 2236 + i; // le module rendu i porte n = 2236 + i
    registreAtelier.absorberDocument(stockeMelange('rendu-reel', ordre.map((i) => [rendus[i].cx, rendus[i].cy]), ordre.map(nDe)));
    poserEtiquettesNumeros({ three: THREE, racine: new THREE.Group(), panId: 'rendu-reel', modules: rendus, matrices: [], zoom: null });
    const cellules = plage(0, 40).map((i) => 3 * i + 1); // cellules de lattice, ordre des instances
    const coloring = buildAffectationColoring(lignesServies('rendu-reel', plage(2236, 40), 8), 'chaine');
    const fn = couleurParAffectation(coloring, cellules, 'rendu-reel')!;
    cellules.forEach((cellule, i) => expect(fn(cellule)).toEqual(lireCouleurServie(COULEURS[Math.floor(i / 8)])));
  });

  it('une cellule sans panneau stocké à son emplacement est GRISE, jamais nommée par un rang d’un autre module', () => {
    // Stocké : n = 1, 2, 3 à x = 1,2 / 2,4 / 3,6 ; à l'écran un module de plus à x = 0 (pose non enregistrée).
    registreAtelier.absorberDocument(stockeMelange('neuf', [[1.2, 0], [2.4, 0], [3.6, 0]], [1, 2, 3]));
    const rendus = [{ cx: 0, cy: 0 }, { cx: 1.2, cy: 0 }, { cx: 2.4, cy: 0 }, { cx: 3.6, cy: 0 }];
    const ids = identifiantsModulesParCellule([0, 1, 2, 3], 'neuf', rendus);
    expect(ids).toEqual([undefined, 'neuf#1', 'neuf#2', 'neuf#3']);
    const lignes = [1, 2, 3].map((n) => ({ module: `neuf#${n}`, chaine: n, mppt: 1, couleur_chaine: COULEURS[n - 1] }));
    const fn = affectationColorFn(buildAffectationColoring(lignes, 'chaine'), ids)!;
    expect([0, 1, 2, 3].map(fn)).toEqual([AFFECTATION_UNASSIGNED, ...[0, 1, 2].map((k) => lireCouleurServie(COULEURS[k]))]);
  });

  // ACAL1299 / ACAL1984 (R60, S2) — forme RÉELLE servie : pan de 16 modules en paysage (4 colonnes × 4 rangées), `n` de 1 à
  // 16 écrits rangée par rangée du sud au nord ; au rechargement le dossier est REPOSÉ sur la lattice fraîchement pavée
  // (`hydrateLayout`, re-snap au plus proche) : les centres RENDUS ne tombent plus au centimètre des centres STOCKÉS. Seule la
  // colonne est coïncidait : 4 modules colorés sur 16, 12 gris alors que la table servie les raccordait (8 + 8).
  // Fixture réduite : seuls les indices, `n` et centres du repère du pan ; les centres rendus (colonne est identique, trois
  // autres décalées de 2 à 6 cm sur l'axe de la rangée) reproduisent l'écart observé, pas des valeurs relevées sur la pile.
  const COLONNES_STOCKEES = [-3.808, -1.404, 1.0, 3.404];
  const COLONNES_RENDUES = [-3.748, -1.364, 1.02, 3.404];
  const RANGEES = [-1.7105, -0.3575, 0.9955, 2.3485];
  const centres = (colonnes: number[]) => RANGEES.flatMap((cy) => colonnes.map((cx) => ({ cx, cy })));
  const NUMEROS_16 = plage(1, 16);

  it('ACAL1299 — centres rendus décalés de quelques centimètres des centres stockés : les 16 modules gardent LEUR clé', () => {
    registreAtelier.absorberDocument(stockeMelange('area-2', centres(COLONNES_STOCKEES).map((c) => [c.cx, c.cy]), NUMEROS_16));
    const cellules = plage(0, 16);
    const ids = identifiantsModulesParCellule(cellules, 'area-2', centres(COLONNES_RENDUES));
    expect(ids).toEqual(NUMEROS_16.map((n) => `area-2#${n}`));
    // Deux chaînes de 8 servies (n 9–16 chaîne 1, n 1–8 chaîne 2) : les 16 modules prennent la couleur de la leur.
    const lignes = NUMEROS_16.map((n) => ({ module: `area-2#${n}`, chaine: n > 8 ? 1 : 2, mppt: 1, couleur_chaine: n > 8 ? BLEU : ORANGE }));
    const fn = affectationColorFn(buildAffectationColoring(lignes, 'chaine'), ids)!;
    cellules.forEach((c) => expect(fn(c)).toEqual(lireCouleurServie(c + 1 > 8 ? BLEU : ORANGE)));
  });

  it('ACAL1299 — un module rendu à plus d’un demi-pas de tout module stocké reste GRIS, et deux modules ne partagent jamais une clé', () => {
    registreAtelier.absorberDocument(stockeMelange('area-2', centres(COLONNES_STOCKEES).map((c) => [c.cx, c.cy]), NUMEROS_16));
    const rendus = [...centres(COLONNES_RENDUES), { cx: 3.404, cy: 5.0 }]; // un 17e module posé là où rien n'est stocké
    const ids = identifiantsModulesParCellule(plage(0, 17), 'area-2', rendus);
    expect(ids[16]).toBeUndefined();
    expect(new Set(ids.slice(0, 16)).size).toBe(16);
  });

  // Lot 22 (reprise 1aecb0790, critique R60 question 4) — le pas RENDU (1,1 m) n'est plus le pas STOCKÉ (1,2 m) : stockés
  // 0 / 1,2 / 2,4, rendus −0,55 / 0,55 / 1,65 / 2,75. Le panneau stocké à 0 a DEUX modules rendus à moins d'un demi-pas
  // (−0,55 et 0,55) : qui est qui ne se sait pas. Avant : −0,55 prenait la clé de S0, 1,65 celle de S1, 2,75 celle de S2 —
  // la chaîne d'un panneau peinte sur son voisin. Attendu : aucun module apparié au plus proche, les quatre restent GRIS.
  it('pas rendu ≠ pas stocké : aucun module ne prend la clé d’un voisin, tous restent GRIS (aucune couleur au hasard)', () => {
    registreAtelier.absorberDocument(stockeMelange('pas-change', [[0, 0], [1.2, 0], [2.4, 0]], [1, 2, 3]));
    const rendus = [-0.55, 0.55, 1.65, 2.75].map((cx) => ({ cx, cy: 0 }));
    const ids = identifiantsModulesParCellule([0, 1, 2, 3], 'pas-change', rendus);
    expect(ids).toEqual([undefined, undefined, undefined, undefined]);
    const lignes = [1, 2, 3].map((n) => ({ module: `pas-change#${n}`, chaine: n, mppt: 1, couleur_chaine: COULEURS[n - 1] }));
    const fn = affectationColorFn(buildAffectationColoring(lignes, 'chaine'), ids)!;
    expect([0, 1, 2, 3].map(fn)).toEqual([0, 1, 2, 3].map(() => AFFECTATION_UNASSIGNED));
  });

  it('même pas, pose simplement décalée de quelques centimètres et un module en plus : les trois stockés gardent LEUR clé', () => {
    registreAtelier.absorberDocument(stockeMelange('decale', [[0, 0], [1.2, 0], [2.4, 0]], [4, 5, 6]));
    const rendus = [0.04, 1.24, 2.44, 3.64].map((cx) => ({ cx, cy: 0 }));
    expect(identifiantsModulesParCellule([0, 1, 2, 3], 'decale', rendus)).toEqual(['decale#4', 'decale#5', 'decale#6', undefined]);
  });

  it('document ancien sans n : la clé est le rang AU DOCUMENT du panneau au même endroit (règle serveur)', () => {
    registreAtelier.absorberDocument(stockeMelange('ancien', [[2.4, 0], [0, 0], [1.2, 0]], [undefined, 7, undefined]));
    const ids = identifiantsModulesParCellule([0, 1, 2], 'ancien', [{ cx: 0, cy: 0 }, { cx: 1.2, cy: 0 }, { cx: 2.4, cy: 0 }]);
    expect(ids).toEqual(['ancien#2', 'ancien#3', 'ancien#1']);
  });

  it('placement libre : cellules = index de `freeState.panels`, positions hors lattice, appariées par emplacement', () => {
    const libres = [{ cx: 0.37, cy: 1.91 }, { cx: 2.05, cy: 0.12 }, { cx: 4.4, cy: 3.33 }];
    registreAtelier.absorberDocument(stockeMelange('libre', [[4.4, 3.33], [0.37, 1.91], [2.05, 0.12]], [12, 10, 11]));
    expect(identifiantsModulesParCellule([0, 1, 2], 'libre', libres)).toEqual(['libre#10', 'libre#11', 'libre#12']);
  });

  it('sans table servie (estimateur public) : aucune teinte, comme avant', () => {
    registreAtelier.absorberDocument(docDe([{ id: 'area-2', numeros: plage(2236, 3) }]));
    expect(couleurParAffectation(null, [0, 1, 2], 'area-2')).toBeNull();
    expect(couleurParAffectation(buildAffectationColoring([], 'chaine'), [0, 1, 2], 'area-2')).toBeNull();
  });

  it('lire les clés n’écrit rien : le document rouvert puis ré-enregistré sans geste est octet-identique', () => {
    const doc = docDe([{ id: 'area-2', numeros: plage(2236, 4) }]);
    const avant = JSON.stringify(doc);
    const copie = JSON.parse(avant);
    registreAtelier.absorberDocument(copie);
    const coloring = buildAffectationColoring(lignesServies('area-2', plage(2236, 4), 2), 'chaine');
    couleurParAffectation(coloring, [0, 1, 2, 3], 'area-2');
    identifiantsModulesParCellule([0, 1, 2, 3], 'area-2');
    expect(numeroterDocument(copie, undefined, registreAtelier)).toBeNull(); // chemin d'enregistrement, bascule éteinte
    expect(JSON.stringify(copie)).toBe(avant);
  });
});

// ACAL1408 — la carte d'accès écrivait la teinte brute dans `instanceColor`, que le matériau MULTIPLIE à une texture
// de panneau quasi noire (≈ 0,05, panelTexture.ts / PV31) : « bleu nuit × noir = noir », aucun panneau ne changeait.
describe('ACAL1408 — la teinte d’accès modifie la couleur effective du panneau, pas seulement instanceColor', () => {
  const FOND_PANNEAU = 0.05; // luminance de la texture du verre (PV31)
  const tampon = (n: number) => {
    const rgb: number[][] = Array.from({ length: n }, () => [1, 1, 1]);
    return { rgb, needsUpdate: false, setXYZ(i: number, r: number, g: number, b: number) { rgb[i] = [r, g, b]; } };
  };
  const effective = (c: number[]) => c.map((v) => Math.min(1, FOND_PANNEAU * v));

  it('plein soleil ⇒ teinte lisible ; panneau ombré ⇒ nettement plus sombre ; éteinte ⇒ teinte d’origine', () => {
    const acces = [1, 0.944, 0.1]; // cellule → accès solaire
    const buf = tampon(3);
    ecrireTeintesPanneaux(buf, [0, 1, 2], (cell) => couleurAccesActive(acces[cell], 'atelier'), true); // rampe bleu nuit → or (ERP)
    expect(buf.needsUpdate).toBe(true);
    const soleil = effective(buf.rgb[0]);
    const ombre = effective(buf.rgb[2]);
    expect(Math.max(...soleil)).toBeGreaterThan(0.3); // or lisible, pas un noir à peine plus chaud
    const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    expect(lum(soleil) - lum(ombre)).toBeGreaterThan(0.1);
    ecrireTeintesPanneaux(buf, [0, 1, 2], null);
    expect(buf.rgb).toEqual([[1, 1, 1], [1, 1, 1], [1, 1, 1]]);
  });

  // ACAL1984 — cause lue à l'écran (Chromium sans tête, pile de revue, 24/11) : la teinte atteignait bien l'instance (les
  // CHANTS du cadre s'allumaient en or) mais le VERRE restait noir. La caméra Three.js de la couche MapLibre est l'identité :
  // le shader croit l'œil à l'ORIGINE de la scène (sous le toit), la vue du verre est rasante (N·V ≤ 0), le Fresnel du vernis
  // vaut 1 et `couleur × (1 − clearcoat × F)` éteint la couleur de base. Sans vernis (clearcoat 0), même rendu : panneaux teintés.
  it('la couleur rendue d’un panneau non ombré n’est pas noire (verre de l’atelier ERP, vue rasante de la caméra identité)', () => {
    const fresnel = (f0: number, cos: number) => f0 + (1 - f0) * (1 - Math.max(0, cos)) ** 5; // F_Schlick, f90 = 1
    const rendu = (verre: { clearcoat: number }, teinte: number[]) =>
      teinte.map((v) => Math.min(1, FOND_PANNEAU * v * GAIN_TEINTE_PANNEAU) * (1 - verre.clearcoat * fresnel(0.04, 0)));
    const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const or = couleurAccesActive(1, 'atelier');
    const erp = materiauVerre(null, true);
    expect(lum(rendu(erp, [or.r, or.g, or.b]))).toBeGreaterThan(0.3);
    expect(erp.clearcoat).toBe(0);
    // F28-5 — pan incliné de 30° face au soleil d'hiver (≈ 33°), vue du dessus : l'œil est au MIROIR (N·H = 1). Le pic GGX
    // du verre (α = rugosité², D = 1/(π α²), F0 = mélange(0,04 × specularIntensity, blanc, metalness)) × soleil 2,5 noyait la teinte en blanc.
    const reflet = (m: typeof erp) => ((0.04 * m.specularIntensity * (1 - m.metalness) + m.metalness) / (4 * Math.PI * m.roughness ** 4)) * 2.5;
    expect(reflet(erp)).toBeLessThan(lum(rendu(erp, [or.r, or.g, or.b])));
    // Site public : le verre garde son vernis (son rendu ne change pas).
    const pub = materiauVerre(null, false);
    expect([pub.clearcoat, pub.clearcoatRoughness, pub.roughness, pub.metalness]).toEqual([1, 0.08, 0.22, 0.1]);
    expect(lum(rendu(pub, [or.r, or.g, or.b]))).toBeLessThan(0.01); // la panne d'origine, gardée hors ERP
  });

  it('LOT 6 — `teinteAccesVisible` (visionneuse au soleil) prend le verre sans vernis ; absent, le site public garde le sien', () => {
    const params = (m: { clearcoat: number; clearcoatRoughness: number; roughness: number; metalness: number }) =>
      [m.clearcoat, m.clearcoatRoughness, m.roughness, m.metalness];
    // Défaut (pages publiques, page sans la clé, visionneuse simplifiée) : inchangé.
    expect(verreEtOeilAtelier(undefined)).toBe(false);
    expect(verreEtOeilAtelier({})).toBe(false);
    expect(verreEtOeilAtelier({ teinteAccesVisible: false })).toBe(false);
    expect(params(materiauVerre(null, verreEtOeilAtelier({})))).toEqual([1, 0.08, 0.22, 0.1]);
    // Visionneuse au soleil qui teinte : le verre de l'atelier, la teinte devient lisible.
    expect(verreEtOeilAtelier({ teinteAccesVisible: true })).toBe(true);
    expect(params(materiauVerre(null, verreEtOeilAtelier({ teinteAccesVisible: true })))).toEqual([0, 0.08, 0.22, 0]); // F28-5 : sans reflet
    // ERP : inchangé (toujours le verre de l'atelier, avec ou sans le drapeau).
    expect(verreEtOeilAtelier({ productionAtelier: null })).toBe(true);
  });

  it('lot 8 — `presentationClient` : l’habit client sur le lien de confiance ; l’ERP IGNORE le drapeau, le standard est inchangé', () => {
    const erp = { productionAtelier: null, presentationClient: true };
    // ERP : son jeu ne dépend QUE de son interrupteur « Montrer au client » (enPresentation), jamais du drapeau.
    expect(presentationClient(erp)).toBe(false);
    expect(jeuDeLaScene(erp, false)).toBe('atelier');
    expect(jeuDeLaScene(erp, true)).toBe('presentation');
    expect(jeuDeLaScene({ productionAtelier: null }, false)).toBe('atelier');
    expect(cielSuitLeSoleil(false, erp)).toBe(true); // l'atelier a toujours son ciel
    // Lien de confiance (lecture seule) : jeu « presentation », ciel qui suit le soleil, verre sans vernis.
    expect(jeuDeLaScene({ presentationClient: true }, false)).toBe('presentation');
    expect(cielSuitLeSoleil(true, { presentationClient: true })).toBe(true);
    expect(verreEtOeilAtelier({ presentationClient: true })).toBe(true);
    // Lien standard : rien ne change.
    expect(jeuDeLaScene({}, false)).toBe('atelier');
    expect(cielSuitLeSoleil(true, {})).toBe(false);
    expect(verreEtOeilAtelier({ presentationClient: false })).toBe(false);
  });

  it('lot 8 — ombres des obstacles : ERP oui (inchangé), lien de confiance oui, lien standard non (inchangé)', () => {
    expect(ombresObstacles({ productionAtelier: null })).toBe(true);
    expect(ombresObstacles({ productionAtelier: null, presentationClient: false })).toBe(true);
    expect(ombresObstacles({ presentationClient: true })).toBe(true);
    expect(ombresObstacles({})).toBe(false);
    expect(ombresObstacles(undefined)).toBe(false);
  });

  it('lot 8 (B2) — sol d’ombre : lien de confiance seulement, ombre seule, étendue = ombre la plus longue plafonnée', () => {
    const anneau: [number, number][] = [[-12, -12], [12, -12], [12, 12], [-12, 12]];
    // L'ombre la plus longue : (mur + pose) ÷ tan(soleil le plus bas affiché), plafonnée.
    expect(porteeOmbreSolM(6)).toBeCloseTo((6 + MARGE_POSE_M) / Math.tan((ELEVATION_AFFICHAGE_MIN_DEG * Math.PI) / 180), 6);
    expect(porteeOmbreSolM(40)).toBe(PORTEE_OMBRE_SOL_MAX_M);
    // ERP (même avec le drapeau) et liens standard : aucun sol, cadre d'ombre inchangé.
    for (const o of [{}, { productionAtelier: null, presentationClient: true }]) {
      expect(solOmbreClient(o, [anneau], 6)).toEqual([]);
      expect(cadreOmbreClient(o, 32, [anneau], 6)).toBe(32);
    }
    const [sol] = solOmbreClient({ presentationClient: true }, [anneau], 6);
    const mat = sol.material as THREE.ShadowMaterial;
    expect(mat.isShadowMaterial).toBe(true); // transparent hors de l'ombre : l'imagerie n'est ni couverte ni teintée
    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(sol.receiveShadow && !sol.castShadow).toBe(true);
    const demi = Math.hypot(24, 24) / 2 + porteeOmbreSolM(6);
    const g = (sol.geometry as THREE.PlaneGeometry).parameters;
    expect(g.width / 2).toBeCloseTo(demi, 6);
    expect(cadreOmbreClient({ presentationClient: true }, 32, [anneau], 6)).toBeCloseTo(demi, 6);
  });

  it('la teinte de chaîne (setStringColoring, même canal) est gainée de la même façon', () => {
    const buf = tampon(1);
    const bleu = lireCouleurServie(BLEU)!;
    ecrireTeintesPanneaux(buf, [7], () => bleu, true);
    // ACAL1515 — la couleur servie (sRGB) est écrite en LINÉAIRE : ramenée en sRGB, c'est la couleur servie.
    const servie = buf.rgb[0].map((v) => Math.round(versSrgb(v / GAIN_TEINTE_PANNEAU) * 255));
    expect(servie).toEqual([30, 144, 255]);
    expect(Math.max(...effective(buf.rgb[0]))).toBeGreaterThan(0.3);
  });

  // ACAL1984 — carte allumée, la couleur RENDUE d'un panneau non ombré (accès 1) n'est pas noire, et un panneau dont l'accès
  // est inconnu prend la teinte neutre « ombrage non calculé » (shadingUi.ts::buildHeatmapColorFn), lisible elle aussi.
  it('la couleur rendue d’un panneau non ombré n’est pas noire ; l’accès inconnu prend la teinte neutre, lisible', () => {
    const buf = tampon(2);
    ecrireTeintesPanneaux(buf, [0, 1], (cell) => (cell === 0 ? couleurAccesActive(1, 'atelier') : { ...TEINTE_OMBRAGE_NON_CALCULE }), true);
    const [soleil, neutre] = [effective(buf.rgb[0]), effective(buf.rgb[1])];
    expect(Math.max(...soleil)).toBeGreaterThan(0.3);
    expect(Math.min(...neutre)).toBeGreaterThan(0.2); // gris moyen (≈ 0,24 linéaire) : aucun canal éteint
    const vue = buf.rgb[1].map((v) => Math.round(versSrgb(v / GAIN_TEINTE_PANNEAU) * 255));
    expect(vue).toEqual([TEINTE_OMBRAGE_NON_CALCULE.r, TEINTE_OMBRAGE_NON_CALCULE.g, TEINTE_OMBRAGE_NON_CALCULE.b].map((v) => Math.round(v * 255)));
  });

  // ACAL1515 / ACAL1408 — la rampe (D-ACAL-193) donne des couleurs sRGB (celles de la légende) ; elles étaient écrites
  // TELLES QUELLES dans `instanceColor`, que Three.js lit comme du LINÉAIRE puis réencode en sRGB à la sortie : chaque
  // canal remonte (0,41 → ≈ 0,67), la teinte pâlit vers le crème et 72,5 % / 80,3 % se ressemblent à l'écran.
  it('la teinte écrite, ramenée en sRGB, est la couleur de la légende pour sa valeur ; deux valeurs distantes donnent deux teintes', () => {
    const valeurs = [0, 0.1, 0.5, 0.725, 0.803, 1];
    const buf = tampon(valeurs.length);
    ecrireTeintesPanneaux(buf, valeurs.map((_, i) => i), (cell) => couleurAccesActive(valeurs[cell], 'atelier'), true);
    const vue = buf.rgb.map((c) => c.map((v) => Math.round(versSrgb(v / GAIN_TEINTE_PANNEAU) * 255)));
    const legende = valeurs.map((a) => { const c = couleurAccesActive(a, 'atelier'); return [c.r, c.g, c.b].map((v) => Math.round(v * 255)); });
    expect(vue).toEqual(legende);
    const ecart = Math.max(...vue[3].map((v, k) => Math.abs(v - vue[4][k])));
    expect(ecart).toBeGreaterThanOrEqual(20); // 72,5 % et 80,3 % : deux teintes, pas une
  });
});

/** Encodage linéaire → sRGB (IEC 61966-2-1), celui de la sortie du rendu (`outputColorSpace = SRGBColorSpace`). */
function versSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

// Demande croisée (ACAL1621) — la carte d'accès et la teinte par chaîne écrivent le MÊME tampon : un maillage reconstruit
// (ou une table de chaînes arrivée) pendant la capture de la carte de chaleur repeignait les chaînes par-dessus l'accès.
// ACAL1984 (suite) — même cause, second symptôme : une TACHE sombre sur les panneaux teintés au-dessus de l'origine de la
// scène (diffus éteint par la vue rasante). L'atelier pose l'œil RÉEL tiré de la matrice de la carte.
describe('ACAL1984 — l’œil de la caméra de la couche est celui de la carte, l’image reste la même', () => {
  it('œil retrouvé, vue × projection = matrice de la carte ; une matrice dégénérée laisse la caméra', () => {
    const vraie = new THREE.PerspectiveCamera(36, 1.6, 0.5, 4000);
    vraie.position.set(12, -40, 55);
    vraie.lookAt(0, 0, 6);
    vraie.updateMatrixWorld(true);
    const carte = vraie.projectionMatrix.clone().multiply(vraie.matrixWorldInverse);
    const couche = new THREE.Camera();
    expect(poserOeil(couche, carte)).toBe(true);
    expect(couche.position.distanceTo(vraie.position)).toBeLessThan(1e-6);
    const recomposee = couche.projectionMatrix.clone().multiply(couche.matrixWorldInverse);
    recomposee.elements.forEach((v: number, i: number) => expect(v).toBeCloseTo(carte.elements[i], 9));
    // un panneau au-dessus de l'origine est vu d'en haut (N·V > 0), plus de vue rasante
    const versOeil = couche.position.clone().sub(new THREE.Vector3(0, 0, 6)).normalize();
    expect(versOeil.dot(new THREE.Vector3(0, 0, 1))).toBeGreaterThan(0.5);
    const intacte = new THREE.Camera();
    expect(poserOeil(intacte, new THREE.Matrix4().makeScale(0, 0, 0))).toBe(false);
    expect(intacte.position.toArray()).toEqual([0, 0, 0]);
  });
});

// T4-U1-017 — vue Plan (pente 0) : la caméra de la carte est une PERSPECTIVE (œil ≈ 1,5 hauteur d'écran au-dessus du centre) ;
// la dalle et les panneaux posés à la hauteur du bâtiment sortaient grossis autour du centre de la carte — décalés d'environ
// 1 m vers la gauche et le haut d'un toit posé à gauche du panneau d'étape, hors du contour or et des cotes tracés au sol.
// En Plan la scène est aplatie (hauteurs × 0,01) : un point du toit retombe sur son empreinte au sol. En 3D, rien ne change.
describe('T4-U1-017 — vue Plan : la dalle du toit retombe sur le contour tracé au sol', () => {
  const carte = () => {
    const oeil = new THREE.PerspectiveCamera(36.87, 1440 / 900, 1, 4000);
    oeil.position.set(0, 0, 167); // pente 0 : l'œil à la verticale du centre de la carte (zoom 20)
    oeil.lookAt(0, 0, 0);
    oeil.updateMatrixWorld(true);
    return oeil.projectionMatrix.clone().multiply(oeil.matrixWorldInverse);
  };
  const ecran = (m: THREE.Matrix4, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const ecartPx = (m: THREE.Matrix4) => {
    // un coin du toit à 30 m à gauche et 8 m au-dessus du centre, la dalle à 6 m de haut
    const sol = ecran(m, -30, 8, 0);
    const dalle = ecran(m, -30, 8, 6);
    return Math.hypot((dalle.x - sol.x) * 720, (dalle.y - sol.y) * 450);
  };

  it('Plan : moins d’un demi-pixel entre la dalle et son empreinte ; 3D (pente 60°) : la hauteur est gardée', () => {
    const m = carte();
    expect(ecartPx(m)).toBeGreaterThan(8); // le défaut : ≈ 1 m (≈ 8 px à 0,12 m/px)
    expect(ecartPx(m.clone().multiply(aplatirEnPlan(0)))).toBeLessThan(0.5);
    expect(aplatirEnPlan(60).equals(new THREE.Matrix4())).toBe(true);
    expect(poserOeil(new THREE.Camera(), m.clone().multiply(aplatirEnPlan(0)))).toBe(true); // l'éclairage garde son œil
  });
});

// ACAL1820 — la cheminée de 1,2 m d'un pan en pente était ENFOUIE sous le plan incliné (assise au mur) et ne portait
// aucune ombre : rien ne changeait à 12 h ni à 16 h.
describe('ACAL1820 — un obstacle de la zone active porte et reçoit les ombres', () => {
  const cheminee = { widthM: 0.6, lengthM: 0.6, heightM: 1.2 };
  it('atelier ERP : posé SUR la dalle inclinée, ombre portée et reçue ; site public : la boîte d’avant', () => {
    const erp = boiteObstacle(cheminee, { x: 4, y: 3.3, murM: 6, dessusDalleM: 7.49, teinte: 0xff6b6b, opacite: 0.42, ombres: true });
    expect([erp.castShadow, erp.receiveShadow]).toEqual([true, true]);
    expect(erp.position.z - 0.6).toBeGreaterThan(7.49); // la base est au-dessus du toit : la cheminée dépasse de 1,2 m
    expect(erp.position.toArray()).toEqual([4, 3.3, 7.49 + 0.6 + 0.05]);
    const pub = boiteObstacle(cheminee, { x: 4, y: 3.3, murM: 6, dessusDalleM: 7.49, teinte: 0xff6b6b, opacite: 0.42, ombres: false });
    expect([pub.castShadow, pub.receiveShadow]).toEqual([false, false]);
    expect(pub.position.z).toBe(6 + 0.6 + 0.05);
    // sans hauteur saisie : le repli visuel d'avant (0,8 m), même en ERP
    expect((boiteObstacle({ widthM: 1, lengthM: 1 }, { x: 0, y: 0, murM: 3, teinte: 0, opacite: 0.4, ombres: true }).geometry as THREE.BoxGeometry).parameters.depth).toBe(0.8);
  });
});

// ACAL1839 — la vue client réutilisait la scène de l'atelier telle quelle : boîte grise, dalle grise, panneaux noirs.
describe('ACAL1839 — jeu « présentation » : maison à murs clairs, toit coloré, panneaux bleu nuit à cellules', () => {
  /** Un canevas qui ENREGISTRE ce qui y est peint (le canevas 2D n'existe pas sous vitest). */
  const peint = (jeu?: 'atelier' | 'presentation') => {
    const traces: string[] = [];
    const ctx2d = {
      createLinearGradient: () => ({ addColorStop: (_: number, c: string) => traces.push(`degrade:${c}`) }),
      fillRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {}, stroke: () => {}, strokeRect: () => {},
      set fillStyle(_v: unknown) {}, set lineWidth(_v: unknown) {},
      set strokeStyle(v: string) { traces.push(`trait:${v}`); },
    };
    const avant = globalThis.document;
    (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
    try {
      const tex = makeCanadianPanelTexture(1.83, jeu);
      return { traces, tex };
    } finally {
      (globalThis as { document?: unknown }).document = avant;
    }
  };
  it('jeu présentation : matériau de panneau à texture de cellules, distinct du jeu atelier', () => {
    const atelier = peint();
    const client = peint('presentation');
    expect(atelier.traces).toEqual(['degrade:#0c0c0f', 'degrade:#050507', 'trait:rgba(40,46,60,0.55)', 'trait:rgba(20,24,34,0.9)', 'trait:rgba(150,156,168,0.85)']); // atelier : octet pour octet
    expect(client.traces.slice(0, 2)).toEqual(['degrade:#22306d', 'degrade:#0f1a48']); // verre bleu nuit (maquette)
    expect(client.traces).toContain('trait:#dfe5f3'); // cadre clair
    expect(client.traces).not.toEqual(atelier.traces);
    expect(client.tex.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(atelier.tex.colorSpace).not.toBe(THREE.SRGBColorSpace);
  });
  it('murs clairs, toit tuile en pente et béton à plat ; l’atelier garde ses matériaux de travail', () => {
    expect(teintesBatiment('presentation', true)).toEqual({ mur: TEINTES_PRESENTATION.mur, pignon: TEINTES_PRESENTATION.pignon, dalle: TEINTES_PRESENTATION.tuile });
    expect(teintesBatiment('presentation', false)?.dalle).toBe(TEINTES_PRESENTATION.beton);
    expect(teintesBatiment('atelier', true)).toBeNull();
  });
});

describe('ACAL1621 — canal de teinte : la carte d’accès allumée passe avant la teinte par chaîne', () => {
  it('accès allumé : la reconstruction / les chaînes réécrivent l’accès ; éteint : les chaînes reviennent', () => {
    const ecrits: Array<string | null> = [];
    const nomme = (nom: string) => Object.assign(() => ({ r: 0, g: 0, b: 0 }), { nom });
    const canal = creerCanalTeinte((c) => ecrits.push(c ? (c as unknown as { nom: string }).nom : null));
    const chaines = nomme('chaînes');
    const acces = nomme('accès');
    canal.chaines(chaines);
    canal.acces(acces, () => chaines); // « Joindre la carte de chaleur » allume l'accès
    canal.chaines(chaines); // maillage reconstruit pendant la capture
    expect(canal.accesActive()).toBe(true);
    canal.acces(null, () => chaines); // capture finie : l'accès s'éteint
    canal.acces(null, () => null); // ni accès ni chaînes : teinte d'origine
    expect(ecrits).toEqual(['chaînes', 'accès', 'accès', 'chaînes', null]);
  });
});

// ACAL1516 — la carte de l'étape Électrique restait noire : le serveur sert `'<zone.id>#<n>'` (ACAL265) et la scène
// cherchait `'<libellé>#<n>'` (« Zone 1#1 ») : aucune ligne trouvée, tous les modules au gris « non affecté ».
describe('ACAL1516 — deux chaînes ⇒ deux teintes de module sur la carte', () => {
  it('pan « Zone 1 » d’id z1, lignes servies z1#1 (chaîne 1, bleu) et z1#2 (chaîne 2, orange)', () => {
    const lignes: AffectationRow[] = [
      { module: 'z1#1', pan: 'z1', chaine: 1, onduleur: 1, mppt: 1, couleur_chaine: BLEU, couleur_mppt: BLEU },
      { module: 'z1#2', pan: 'z1', chaine: 2, onduleur: 1, mppt: 2, couleur_chaine: ORANGE, couleur_mppt: ORANGE },
    ];
    const cle = clePanAffectation({ id: 'z1', label: 'Zone 1' } as { id: string }, 'z1');
    expect(cle).toBe('z1');
    const fn = couleurParAffectation(buildAffectationColoring(lignes, 'chaine'), [3, 8], cle)!;
    expect(fn(3)).toEqual(lireCouleurServie(BLEU));
    expect(fn(8)).toEqual(lireCouleurServie(ORANGE));
    expect(fn(3)).not.toEqual(fn(8));
    expect(clePanAffectation(undefined, 'z9')).toBe('z9'); // pan pas encore relu : l'id actif
  });
});

describe('CAL126 — bascule chaîne / MPPT', () => {
  it('le mode MPPT regroupe par entrée, onduleur compris', () => {
    expect(affectationGroupKey(AFFECTATION[0], 'mppt')).toBe('o1m1');
    expect(affectationGroupKey(AFFECTATION[2], 'mppt')).toBe('o1m2');
    // Deux onduleurs ont chacun leur entrée 1 : ce ne sont PAS le même groupe.
    expect(affectationGroupKey({ module: 'x', chaine: 9, onduleur: 2, mppt: 1 }, 'mppt')).toBe('o2m1');
    const { legend } = buildAffectationColoring(AFFECTATION, 'mppt');
    expect(legend.filter((e) => e.key !== null).map((e) => e.label)).toEqual([
      'Onduleur 1 — MPPT 1',
      'Onduleur 1 — MPPT 2',
    ]);
  });

  it('une chaîne nulle / un MPPT nul est « non affecté » dans les deux modes', () => {
    expect(affectationGroupKey(AFFECTATION[4], 'chaine')).toBeNull();
    expect(affectationGroupKey(AFFECTATION[4], 'mppt')).toBeNull();
  });
});

describe('CAL126 — alimentation du canal de couleur existant', () => {
  it('la fonction rend la couleur du module de CETTE cellule', () => {
    const coloring = buildAffectationColoring(AFFECTATION, 'chaine');
    const fn = affectationColorFn(coloring, ['PAN-A#1', 'PAN-B#1', 'PAN-B#3'])!;
    expect(fn(0)).toEqual(coloring.colorByModule.get('PAN-A#1'));
    expect(fn(1)).toEqual(coloring.colorByModule.get('PAN-B#1'));
    expect(fn(2)).toEqual(AFFECTATION_UNASSIGNED);
  });

  it('une cellule sans module connu est grise, jamais d’une couleur de groupe au hasard', () => {
    const coloring = buildAffectationColoring(AFFECTATION, 'chaine');
    const fn = affectationColorFn(coloring, [null, 'INCONNU'])!;
    expect(fn(0)).toEqual(AFFECTATION_UNASSIGNED);
    expect(fn(1)).toEqual(AFFECTATION_UNASSIGNED);
  });

  it('table vide ⇒ aucune coloration (comportement d’avant CAL126, heatmap intacte)', () => {
    expect(buildAffectationColoring([], 'chaine').legend).toEqual([]);
    expect(buildAffectationColoring(null, 'chaine').colorByModule.size).toBe(0);
    expect(affectationColorFn(buildAffectationColoring([], 'chaine'), [])).toBeNull();
    expect(affectationColorFn(buildAffectationColoring(undefined, 'mppt'), ['a'])).toBeNull();
  });

  it('NON-RÉGRESSION : la coloration électrique ne touche pas la carte d’accès solaire', () => {
    // Les deux sources sont indépendantes : construire l'une ne modifie pas l'autre.
    // Une fonction d'accès solaire (verte/rouge) reste exactement ce qu'elle était.
    const heat = (i: number) => ({ r: i / 10, g: 1 - i / 10, b: 0 });
    const avant = [0, 1, 2].map(heat);
    const coloring = buildAffectationColoring(AFFECTATION, 'chaine');
    affectationColorFn(coloring, ['PAN-A#1', 'PAN-B#1', 'PAN-B#3']);
    expect([0, 1, 2].map(heat)).toEqual(avant);
  });
});

// CAL104 — PROJECTION PLAN ORTHOGRAPHIQUE. Ce que ce bloc prouve : même échelle sur les
// deux axes (une cote lue est la cote réelle), nord EN HAUT, et surtout — le compte de
// modules est celui de la 3D RECOPIÉ, jamais recalculé.
describe('CAL104 — projectPlanView', () => {
  const ring = rectRing(20, 10); // 20 m E-O × 10 m N-S
  const opts = { widthPx: 800, heightPx: 400, marginPx: 20 };

  it('projette le contour, orthographique et nord en haut', () => {
    const plan = projectPlanView(ring, [], opts)!;
    expect(plan.outline).toHaveLength(4);
    // rectRing : sommet 0 = sud-ouest, sommet 2 = nord-est. Nord en haut ⇒ y plus PETIT.
    expect(plan.outline[2][1]).toBeLessThan(plan.outline[0][1]);
    // Est à droite ⇒ x plus GRAND.
    expect(plan.outline[1][0]).toBeGreaterThan(plan.outline[0][0]);
  });

  it('une SEULE échelle : la cote lue est la cote réelle', () => {
    const plan = projectPlanView(ring, [], opts)!;
    expect(plan.spanEastWestM).toBeCloseTo(20, 1);
    expect(plan.spanNorthSouthM).toBeCloseTo(10, 1);
    const [c0, c1] = plan.cotes;
    // Le côté sud mesure ~20 m et le côté est ~10 m — mesurés sur la géométrie réelle.
    expect(c0.lengthM).toBeCloseTo(20, 1);
    expect(c1.lengthM).toBeCloseTo(10, 1);
    // Rapport des longueurs À L'ÉCRAN = rapport des longueurs RÉELLES (pas d'anamorphose).
    const l0 = Math.hypot(c0.to[0] - c0.from[0], c0.to[1] - c0.from[1]);
    const l1 = Math.hypot(c1.to[0] - c1.from[0], c1.to[1] - c1.from[1]);
    expect(l0 / l1).toBeCloseTo(c0.lengthM / c1.lengthM, 2);
  });

  it('le dessin tient dans la zone, marges comprises', () => {
    const plan = projectPlanView(ring, [], opts)!;
    for (const [x, y] of plan.outline) {
      expect(x).toBeGreaterThanOrEqual(opts.marginPx - 1e-6);
      expect(x).toBeLessThanOrEqual(opts.widthPx - opts.marginPx + 1e-6);
      expect(y).toBeGreaterThanOrEqual(opts.marginPx - 1e-6);
      expect(y).toBeLessThanOrEqual(opts.heightPx - opts.marginPx + 1e-6);
    }
  });

  it('LE COMPTE EST CELUI DE LA 3D : autant de modules projetés qu’entrés, ni plus ni moins', () => {
    const modules = [rectRing(2, 1), rectRing(2, 1, -7.5999), rectRing(2, 1, -7.5998)];
    const plan = projectPlanView(ring, modules, opts)!;
    expect(plan.panelCount).toBe(3);
    expect(plan.panels).toHaveLength(3);
    expect(projectPlanView(ring, [], opts)!.panelCount).toBe(0);
  });

  it('rien à dessiner ⇒ null, jamais un plan inventé', () => {
    expect(projectPlanView([], [], opts)).toBeNull();
    expect(projectPlanView(null, [], opts)).toBeNull();
    expect(projectPlanView(ring.slice(0, 2), [], opts)).toBeNull();
    expect(projectPlanView(ring, [], { widthPx: 0, heightPx: 400 })).toBeNull();
  });
});

// CAL89 — le CHAMP AU SOL est POSÉ par le moteur : l'atelier le place, il ne le
// décide pas. Ce que ces tests interdisent : une seconde formule de pas
// inter-rangées côté client (le pas est MESURÉ sur les rangées du moteur), un
// taux d'occupation présenté comme une saisie (c'est une SORTIE), et un chiffre
// inventé quand une donnée manque (on rend `null` et on le dit).
describe('CAL89 — champ au sol : placer le plan du moteur, ne rien recalculer', () => {
  /** Un plan de moteur RÉALISTE, à la forme du contrat `pose.json` : deux rangées
   *  de deux tables, entraxe 6 m (0 → 6), tables de 4 m × 2,3 m. */
  const PLAN: PlanMoteurSurface = {
    surface: 'TERRAIN-A',
    modules: 16,
    rangees: [
      { y0: 0, modules: 8 },
      { y0: 6, modules: 8 },
    ],
    tables: [
      { x0: 0, x1: 4, y0: 0, y1: 2.3, kit: 'portrait' },
      { x0: 4.5, x1: 8.5, y0: 0, y1: 2.3, kit: 'portrait' },
      { x0: 0, x1: 4, y0: 6, y1: 8.3, kit: 'portrait' },
      { x0: 4.5, x1: 8.5, y0: 6, y1: 8.3, kit: 'portrait' },
    ],
  };

  it('le pas inter-rangées est MESURÉ sur les rangées du moteur, jamais recalculé', () => {
    expect(pasInterRangeeMesure(PLAN.rangees)).toBeCloseTo(6, 9);
    const champ = construireChampPose(PLAN, { tiltDeg: 25, aireTerrainM2: 200 });
    expect(champ.pasInterRangeeM).toBeCloseTo(6, 9);
  });

  it('moins de deux rangées → le pas n’est PAS mesurable : null, et on le dit', () => {
    expect(pasInterRangeeMesure([{ y0: 0 }])).toBeNull();
    expect(pasInterRangeeMesure(undefined)).toBeNull();
    const champ = construireChampPose({ ...PLAN, rangees: [{ y0: 0 }] }, { tiltDeg: 25, aireTerrainM2: 200 });
    expect(champ.pasInterRangeeM).toBeNull();
    expect(champ.nonMesure.join(' ')).toMatch(/pas inter-rangées/i);
  });

  it('le compte de modules est celui du MOTEUR (les tables ne sont jamais recomptées)', () => {
    const champ = construireChampPose(PLAN, { tiltDeg: 25, aireTerrainM2: 200 });
    expect(champ.modules).toBe(16); // et non 4 (le nombre de tables)
    expect(champ.tables).toHaveLength(4);
  });

  it('le taux d’occupation est une SORTIE : emprises du moteur ÷ terrain tracé', () => {
    const champ = construireChampPose(PLAN, { tiltDeg: 25, aireTerrainM2: 200 });
    const empriseAttendue = 4 * (4 * 2.3); // quatre tables de 4 m × 2,3 m
    expect(champ.empriseTablesM2).toBeCloseTo(empriseAttendue, 9);
    expect(champ.tauxOccupation).toBeCloseTo(empriseAttendue / 200, 9);
    expect(champ.tauxOccupation).toBeGreaterThan(0);
    expect(champ.tauxOccupation).toBeLessThan(1);
  });

  it('sans surface de terrain, le taux d’occupation vaut null — jamais 0 « par défaut »', () => {
    const champ = construireChampPose(PLAN, { tiltDeg: 25 });
    expect(champ.tauxOccupation).toBeNull();
    expect(champ.nonMesure.join(' ')).toMatch(/occupation/i);
  });

  it('pente du TERRAIN saisie → les tables montent d’autant ; absente → terrain horizontal', () => {
    const plat = construireChampPose(PLAN, { tiltDeg: 25, aireTerrainM2: 200 });
    expect(plat.tables.every((t) => t.z === 0)).toBe(true);
    expect(plat.nonMesure.join(' ')).toMatch(/pente du terrain/i);

    const pentu = construireChampPose(PLAN, { tiltDeg: 25, penteTerrainDeg: 10, aireTerrainM2: 200 });
    const bas = pentu.tables.find((t) => t.cy < 3);
    const haut = pentu.tables.find((t) => t.cy > 3);
    expect(bas && haut).toBeTruthy();
    // Avancée de 6 m sur une pente de 10° → dénivelé = 6·tan(10°).
    expect((haut as { z: number }).z - (bas as { z: number }).z).toBeCloseTo(6 * Math.tan((10 * Math.PI) / 180), 6);
  });

  it('hauteur libre saisie → toutes les tables sont posées à cette hauteur', () => {
    const champ = construireChampPose(PLAN, { tiltDeg: 15, hauteurLibreM: 2.4, aireTerrainM2: 200 });
    const bas = champ.tables.find((t) => t.cy < 3) as { z: number };
    expect(bas.z).toBeCloseTo(2.4, 9);
  });

  it('un plan vide ne fabrique rien et dit ce qui manque', () => {
    const champ = construireChampPose(null, { tiltDeg: 25 });
    expect(champ.tables).toHaveLength(0);
    expect(champ.modules).toBeNull();
    expect(champ.pasInterRangeeM).toBeNull();
    expect(champ.tauxOccupation).toBeNull();
    expect(champ.nonMesure.length).toBeGreaterThan(0);
  });

  it('les tables portent l’inclinaison SAISIE et leur kit, telles quelles', () => {
    const champ = construireChampPose(PLAN, { tiltDeg: 25, aireTerrainM2: 200 });
    for (const t of champ.tables) {
      expect(t.inclinaisonRad).toBeCloseTo((25 * Math.PI) / 180, 9);
      expect(t.kit).toBe('portrait');
      expect(t.largeurM).toBeCloseTo(4, 9);
      expect(t.profondeurM).toBeCloseTo(2.3, 9);
    }
  });
});

// CAL91 — l'OMBRIÈRE réutilise la construction de CAL89 ; la SEULE différence
// est la hauteur libre, qui n'est jamais supposée. Aucune charge, aucune
// structure n'est produite par cette construction : elle place des tables.
describe('CAL91 — ombrière : posée à la hauteur SAISIE, jamais à une hauteur supposée', () => {
  const PLAN: PlanMoteurSurface = {
    surface: 'OMBRIERE',
    modules: 24,
    rangees: [{ y0: 0 }, { y0: 2.5 }],
    tables: [
      { x0: 0, x1: 6, y0: 0, y1: 2.3, kit: 'terrain' },
      { x0: 0, x1: 6, y0: 2.5, y1: 4.8, kit: 'terrain' },
    ],
  };

  it('hauteur libre saisie → toutes les travées sont levées d’autant', () => {
    const champ = construireOmbriere(PLAN, { tiltDeg: 7, hauteurLibreM: 2.5, aireTerrainM2: 60 });
    expect(champ.tables).toHaveLength(2);
    const bas = champ.tables.find((t) => t.cy < 2) as { z: number };
    expect(bas.z).toBeCloseTo(2.5, 9);
    expect(champ.nonMesure.join(' ')).not.toMatch(/hauteur libre/i);
  });

  it('hauteur libre absente → la couverture n’est PAS levée, et le manque est dit', () => {
    const champ = construireOmbriere(PLAN, { tiltDeg: 7, aireTerrainM2: 60 });
    expect(champ.tables.every((t) => t.z === 0)).toBe(true);
    expect(champ.nonMesure.join(' ')).toMatch(/hauteur libre/i);
  });

  it('elle pave comme un toit incliné : compte, pas et taux viennent du moteur', () => {
    const champ = construireOmbriere(PLAN, { tiltDeg: 7, hauteurLibreM: 2.5, aireTerrainM2: 60 });
    expect(champ.modules).toBe(24); // le compte du moteur, pas les 2 travées
    expect(champ.pasInterRangeeM).toBeCloseTo(2.5, 9);
    expect(champ.tauxOccupation).toBeCloseTo((2 * 6 * 2.3) / 60, 9);
  });

  it('aucune charge, aucune masse, aucune structure n’est produite', () => {
    const champ = construireOmbriere(PLAN, { tiltDeg: 7, hauteurLibreM: 2.5, aireTerrainM2: 60 });
    const cles = [...Object.keys(champ), ...Object.keys(champ.tables[0])].join(' ').toLowerCase();
    for (const interdit of ['charge', 'masse', 'poteau', 'structure', 'prix']) {
      expect(cles).not.toContain(interdit);
    }
  });
});

// ACAL87 — l'aperçu de toiture est lu APRÈS un rendu réel (rappel `render`), et une
// image entièrement transparente n'est jamais rendue (null) : plus de PNG vide
// téléversé comme « Rendu 3D ».
describe('ACAL87 — capture de l’aperçu après rendu', () => {
  function carteFactice() {
    let rappel: (() => void) | null = null;
    const carte = {
      once: (_evt: 'render', cb: () => void) => { rappel = cb; return carte; },
      triggerRepaint: () => {},
      rendre: () => rappel?.(),
    };
    return carte;
  }
  const OPAQUE = new Uint8ClampedArray([10, 20, 30, 255, 0, 0, 0, 0]);
  const VIDE = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0]);

  it('snapshotAsync lit après l’événement render et rejette une image entièrement transparente', async () => {
    const carte = carteFactice();
    let lectures = 0;
    const canvas = { toDataURL: () => { lectures += 1; return 'data:image/png;base64,AAA='; } };
    const promesse = capturerApresRendu(carte, canvas, () => OPAQUE, 60_000);
    // Rien n'est lu tant que le rendu demandé n'a pas eu lieu.
    expect(lectures).toBe(0);
    carte.rendre();
    await expect(promesse).resolves.toBe('data:image/png;base64,AAA=');
    expect(lectures).toBe(1);

    const carte2 = carteFactice();
    const canvas2 = { toDataURL: () => 'data:image/png;base64,VIDE=' };
    const vide = capturerApresRendu(carte2, canvas2, () => VIDE, 60_000);
    carte2.rendre();
    await expect(vide).resolves.toBeNull();
  });

  it('imageEntierementTransparente : un seul pixel opaque suffit à garder l’image', () => {
    expect(imageEntierementTransparente(VIDE)).toBe(true);
    expect(imageEntierementTransparente(OPAQUE)).toBe(false);
    expect(imageEntierementTransparente(null)).toBe(true);
  });

  it('une carte qui lève rend null, jamais une exception', async () => {
    const carte = { once: () => { throw new Error('carte détachée'); }, triggerRepaint: () => {} };
    await expect(capturerApresRendu(carte, { toDataURL: () => 'x' }, () => OPAQUE, 10))
      .resolves.toBeNull();
  });
});

describe('ACAL433 : la grille de texture suit le rapport du panneau', () => {
  const pas = (r: number) => {
    const d = dimensionsTexture(r);
    return { d, h: (d.w - 28) / d.cols, v: (d.h - 34) / 2 / d.rowsHalf };
  };
  it('1,83 : rendu identique a aujourd hui (512 x 280, 24 colonnes, 3 demi-rangees)', () => {
    expect(dimensionsTexture(1.83)).toEqual({ w: 512, h: 280, cols: 24, rowsHalf: 3 });
  });
  it.each([1303 / 2384, 1.52, 1 / 1.52])('rapport %f : canevas au rapport, cellules carrées (écart <= 5 %)', (r) => {
    const { d, h, v } = pas(r);
    if (Math.round(r * 100) === 183) return; // 1,83 : grille d'origine conservée telle quelle (cas ci-dessus)
    expect(Math.abs(h / v - 1)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(d.w / d.h / r - 1)).toBeLessThanOrEqual(0.03);
  });
  it('portrait et paysage donnent des grilles différentes (le rapport est lu)', () => {
    expect(dimensionsTexture(0.55)).not.toEqual(dimensionsTexture(1.83));
    expect(dimensionsTexture(1.52)).not.toEqual(dimensionsTexture(1.83));
  });
});

describe('ACAL410 — puces de forme : 4 pans, L refusé sur contour convexe', () => {
  it('« 4 pans » sur un contour de 4 sommets : 4 pans à la pente SAISIE, aire conservée, ids neufs', () => {
    const ring = rectRing(10, 6);
    const v = decouperContour(ring, 'hip', 30, [{ id: 'area-1' }]);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.pans).toHaveLength(4);
    for (const p of v.pans) expect(p.pitchDeg).toBe(30);
    expect(new Set(v.pans.map((p) => p.id)).size).toBe(4);
    expect(v.pans.map((p) => p.id)).not.toContain('area-1');
    expect(sumAreaM2(v.pans.map((p) => ({ vertices: p.vertices, facingAzimuthDeg: 0 }))) / geodesicAreaM2(ring)).toBeCloseTo(1, 6);
  });

  it('« L » et « T » sur un contour CONVEXE : refus nommé, rien de produit', () => {
    for (const f of ['l_gable', 't_gable'] as const) {
      const v = decouperContour(rectRing(10, 6), f, 30, []);
      expect(v.ok).toBe(false);
      // lot22 — phrase fixe en français : jamais le texte de l'exception interne (nom de fonction, clé de forme).
      if (!v.ok) {
        expect(v.motif).toBe('Forme du toit : cette forme ne convient pas à ce contour — choisissez une autre forme ou redessinez le contour.');
        expect(v.motif).not.toMatch(/generateRoofShapePans|l_gable|t_gable/);
      }
    }
  });

  it('un clic remplace le pan actif ; un pan à obstacles est refusé sans rien changer', () => {
    let appels = 0;
    let statut = '';
    let nbObstacles = 0;
    const f = monterFormesToit({
      ancre: null,
      contour: () => rectRing(10, 6),
      pente: () => 30,
      existants: () => [{ id: 'area-1' }],
      obstacles: () => nbObstacles,
      appliquer: (pans) => void (appels += pans.length),
      setStatus: (m) => void (statut = m),
    });
    expect(f.cliquer('hip').ok).toBe(true);
    expect(appels).toBe(4);
    nbObstacles = 1;
    expect(f.cliquer('gable').ok).toBe(false);
    expect(appels).toBe(4);
    expect(statut).toMatch(/obstacles/);
  });
});

describe('T4-U4-019 — l’ombrière se dit avec ses mots', () => {
  it('aucune travée posée : « aucune travée rendue par le moteur », jamais « table »', () => {
    const champ = construireOmbriere({ modules: 0, tables: [], rangees: [] } as never, { hauteurLibreM: 2.5 } as never);
    expect(champ.nonMesure).toContain('aucune travée rendue par le moteur');
    expect(champ.nonMesure.join(' ')).not.toMatch(/table/);
  });
});

describe('T4-U2-005 — la forme se choisit AVANT « Créer le toit » (ordre de la maquette : Forme puis Dimensions)', () => {
  it('sans contour : la forme est retenue et dite ; à la création du toit, il est découpé dans cette forme', () => {
    let contour: [number, number][] = [];
    let appels = 0;
    let statut = '';
    const f = monterFormesToit({
      ancre: null, contour: () => contour, pente: () => 30, existants: () => [{ id: 'area-1' }], obstacles: () => 0,
      appliquer: (pans) => void (appels += pans.length), setStatus: (m) => void (statut = m),
    });
    f.cliquer('gable');
    expect(appels).toBe(0);
    expect(statut).toBe('Forme « 2 pans » choisie : saisissez la longueur et la largeur puis « Créer le toit » — il sera découpé dans cette forme.');
    contour = rectRing(10, 6); // « Créer le toit » ferme le contour
    f.rafraichir();
    expect(appels).toBe(2);
    expect(statut).toBe('Toit découpé en 2 pans.');
    f.rafraichir(); // une seule fois
    expect(appels).toBe(2);
  });
});

describe('ACAL435 : cibleVue', () => {
  it('les quatre cibles, cap = azimut + 180 mod 360, saut sous reduced-motion', () => {
    expect(cibleVue('dessus', 150)).toEqual({ pitch: 0, bearing: 0 });
    expect(cibleVue('sud', 150)).toEqual({ pitch: 58, bearing: 0 });
    expect(cibleVue('trois-quarts', 150)).toEqual({ pitch: 58, bearing: 45 });
    expect(cibleVue('face-panneaux', 150)).toEqual({ pitch: 58, bearing: 330 });
    expect(cibleVue('face-panneaux', 0).bearing).toBe(180);
    expect(cibleVue('face-panneaux', 200).bearing).toBe(20);
    const jumpTo = vi.fn();
    const easeTo = vi.fn();
    appliquerVue({ jumpTo, easeTo }, 'face-panneaux', 150, true);
    expect(jumpTo).toHaveBeenCalledWith({ pitch: 58, bearing: 330 });
    expect(easeTo).not.toHaveBeenCalled();
    appliquerVue({ jumpTo, easeTo }, 'dessus', 150, false);
    expect(easeTo).toHaveBeenCalledWith({ pitch: 0, bearing: 0, duration: 600, essential: true });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ACAL528 — les rectangles de modules depuis le seul document enregistré.
// ═══════════════════════════════════════════════════════════════════════════════
describe('ACAL528 — modulesDuDocument', () => {
  const centres = [0, 1, 2, 3, 4, 5].map((i) => ({ cx: i * 1.2, cy: (i % 2) * 2.4 }));
  const document = (module: Record<string, unknown> | null, moduleId?: string) => ({
    modules: module ? [module] : undefined,
    zones: [{
      id: 'z1',
      geometry: { origin: [-7.6, 33.5], panels: centres, azimuthDeg: 180, tiltDeg: 15, ...(moduleId ? { moduleId } : {}) },
    }],
  });
  const ecartMax = (a: number[][][], b: number[][][]) =>
    Math.max(...a.flatMap((q, i) => q.flatMap((p, j) => [Math.abs(p[0] - b[i][j][0]), Math.abs(p[1] - b[i][j][1])])));

  it('6 modules d’un module catalogué : les MÊMES quadrilatères que panelQuadsLngLat (à 1e-9 degré)', () => {
    const doc = document({ id: 'mod-1', libelle: 'Module 720 Wc', longueurMm: 2384, largeurMm: 1303 }, 'mod-1');
    const [pan] = modulesDuDocument(doc);
    expect(pan.panId).toBe('z1');
    expect(pan.quads).toHaveLength(6);
    const attendu = panelQuadsLngLat([-7.6, 33.5], centres, 1.303, 2.384, 15, 180);
    expect(ecartMax(pan.quads, attendu)).toBeLessThan(1e-9);
    // le ré-export de scene3d.ts est la même fonction
    expect(panelQuadsViaScene3d).toBe(panelQuadsLngLat);
  });

  it('un module à dimensions inversées dans la fiche donne le même résultat (grand côté le long de la rangée)', () => {
    const a = modulesDuDocument(document({ id: 'm', longueurMm: 2384, largeurMm: 1303 }, 'm'))[0].quads;
    const b = modulesDuDocument(document({ id: 'm', longueurMm: 1303, largeurMm: 2384 }, 'm'))[0].quads;
    expect(ecartMax(a, b)).toBeLessThan(1e-12);
  });

  it('sans moduleId : le module par défaut de l’atelier, NOMMÉ', () => {
    const [pan] = modulesDuDocument(document(null));
    expect(pan.moduleNomme).toBe("module par défaut de l'atelier");
    const attendu = panelQuadsLngLat([-7.6, 33.5], centres, MODULE_ATELIER_PAR_DEFAUT.courtM, MODULE_ATELIER_PAR_DEFAUT.longM, 15, 180);
    expect(ecartMax(pan.quads, attendu)).toBeLessThan(1e-12);
  });

  it('dimensions `null` : aucun quadrilatère et le motif, jamais une dimension supposée', () => {
    const [pan] = modulesDuDocument(document({ id: 'm', libelle: 'Sans cotes', longueurMm: null, largeurMm: null }, 'm'));
    expect(pan.quads).toEqual([]);
    expect(pan.motif).toBe('dimensions du module non saisies');
  });

  it('un moduleId absent du catalogue est nommé, sans quadrilatère', () => {
    const [pan] = modulesDuDocument(document({ id: 'autre', longueurMm: 2000, largeurMm: 1000 }, 'm'));
    expect(pan.quads).toEqual([]);
    expect(pan.motif).toBe("le panneau posé n'est plus au catalogue : choisissez-le de nouveau à l'étape Panneaux");
    expect(pan.motif).not.toContain('« m »'); // jamais l'identifiant brut seul
  });

  it('un pan sans géométrie posée n’a pas de ligne ; un document vide non plus', () => {
    expect(modulesDuDocument({ zones: [{ id: 'z1' }] })).toEqual([]);
    expect(modulesDuDocument(null)).toEqual([]);
  });
});

// ACAL579 — le visionneur CLIENT (`readOnly`) garde un triangle à chaque jointure malgré la portée.
describe('ACAL579 — readOnly ⇒ 13 triangles malgré la portée', () => {
  it('la portée n’est appliquée que dans l’atelier', () => {
    const p = { valeurM: 2.4, source: 'notice' };
    const row = () => Array.from({ length: 12 }, (_, i) => ({ la: i * 1.15, halfA: 0.565 }));
    const compter = (readOnly: boolean) => {
      let n = 0;
      poserTrianglesDeRangee(row(), 0.25, porteeAppliquee(readOnly, p), () => { n++; });
      return n;
    };
    expect(compter(true)).toBe(13);
    expect(compter(false)).toBe(7);
    const SRC_SCENE = readFileSync(resolve(process.cwd(), 'src/scripts/roofPro11/scene3d.ts'), 'utf8');
    expect(SRC_SCENE).toMatch(/porteeAppliquee\(readOnly, ctx\.activeArea\?\.\(\)\?\.porteeEntrePieds\)/);
  });
});

describe('ACAL1185 — poignées des coins au haut des murs', () => {
  const origine: [number, number] = [-7.6, 33.5];
  const cosLat = Math.cos((origine[1] * Math.PI) / 180);
  const coin = (dx: number, dy: number): [number, number] => [origine[0] + dx / (DEG2M * cosLat), origine[1] + dy / DEG2M];
  const sommets = [coin(-10, -10), coin(10, -10), coin(10, 10), coin(-10, 10)];
  // Matrice colonne-major ENU -> clip : x' = 0,05 x ; y' = 0,05 y + 0,04 z (la hauteur monte à l'écran).
  const m = [0.05, 0, 0, 0, 0, 0.05, 0, 0, 0, 0.04, 0, 0, 0, 0, 0, 1];

  it('4 sommets, bâtiment de 6 m ⇒ 4 poignées à z = 6 m ; le point écran d’une poignée désigne son coin', () => {
    const p = positionsPoignees(sommets, origine, 6);
    expect(p).toHaveLength(4);
    for (const h of p) expect(h.z).toBe(6);
    expect(p[0].x).toBeCloseTo(-10, 4);
    expect(p[0].y).toBeCloseTo(-10, 4);
    const ecran = projeterPoignees(p, m, 1000, 800);
    expect(ecran[0].x).toBeCloseTo(250, 3);
    expect(ecran[0].y).toBeCloseTo(504, 3); // 0,63 × 800 : relevée par la hauteur
    expect(coinLePlusProche(ecran, { x: 252, y: 506 }, 14)).toBe(0);
    // Le coin AU SOL (y = 600) n'est plus saisissable : la poignée n'y est pas.
    expect(coinLePlusProche(ecran, { x: 250, y: 600 }, 14)).toBeNull();
  });

  it('une poignée derrière la caméra n’a pas de position écran', () => {
    const derriere = [...m];
    derriere[15] = -1;
    expect(projeterPoignees(positionsPoignees(sommets, origine, 6), derriere, 1000, 800)).toEqual([]);
  });
});

// T4-X7-015 (calque Électrique) — la case « Électrique » du panneau Calques gouverne AUSSI « Chaîne n » et les teintes.
describe('T4-X7-015 — la case Électrique redit les étiquettes « Chaîne n » et les teintes des chaînes', () => {
  const lignes: AffectationRow[] = [1, 2, 3, 4].map((n) => ({ module: `PAN-A#${n}`, chaine: 1, mppt: 1, couleur_chaine: BLEU }));
  /** Une scène réelle (aucun GL : seule la racine est montée), un pan actif de 4 modules teintés par une chaîne servie. */
  // Aucun DOM ici : un « canvas » factice (toute méthode est un no-op) suffit aux textures de verre de la scène.
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  afterEach(() => { vi.unstubAllGlobals(); });
  function monter(atelier: boolean, avecColoration = true, readOnly = false) {
    vi.stubGlobal('document', { createElement: () => faux() });
    const map = { getPitch: () => 0, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 4);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(12).fill(1), 3);
    for (let i = 0; i < 4; i++) mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 1.2, 0, 7));
    const ctx = {
      opts: atelier ? { productionAtelier: {} } : {}, areas: [{ id: 'PAN-A' }], activeAreaId: 'PAN-A',
      activePanelMesh: mesh, activePanelCellIndex: [0, 1, 2, 3], obstacles: [], batiments: [],
      affectationColoration: avecColoration ? buildAffectationColoring(lignes, 'chaine') : null,
    } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512, readOnly });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* le moteur de rendu n'existe pas hors navigateur : la racine, elle, est montée */ }
    const couche = creerCoucheElectrique(ctx as never);
    scene.setCoucheElectrique(couche.groupe);
    return { ctx, scene, couche, mesh, map };
  }
  const etiquettes = (couche: ReturnType<typeof monter>['couche']) => (couche.groupe.parent?.children ?? [])
    .filter((o) => o.children.some((e) => typeof e.userData.texte === 'string' && String(e.userData.texte).startsWith('Chaîne')));
  const teinte = (mesh: THREE.InstancedMesh) => Array.from((mesh.instanceColor as THREE.InstancedBufferAttribute).array.slice(0, 3));

  // ACAL2088 / ACAL1515 — la teinte sRGB de la légende est linéarisée DANS L'ATELIER seulement : la page du client
  // (`readOnly`) garde sa teinte d'avant, brute.
  it('carte d’accès : la teinte est linéarisée dans l’atelier, brute sur la page en lecture seule', () => {
    const gris = { r: 0.5, g: 0.5, b: 0.5 };
    const ecrite = (readOnly: boolean) => {
      const { scene, mesh } = monter(true, false, readOnly);
      scene.setSolarAccessHeatmap(() => gris);
      return teinte(mesh)[0];
    };
    const atelier = ecrite(false);
    const client = ecrite(true);
    expect(client / atelier).toBeCloseTo(0.5 / srgbVersLineaire(0.5), 3);
    expect(client).toBeGreaterThan(atelier * 2);
  });

  // R26-4 — calepinage personnalisé : `renderCustomLayout` repeint la sélection APRÈS le rendu (`paintScene`) ; le
  // repeint écrivait 1,1,1 sur tout panneau non sélectionné et effaçait la carte d'accès que la légende annonce.
  it('R26-4 — la teinte de la légende (accès 0,88–0,96) survit au repeint de la sélection et du survol', () => {
    const { scene, mesh } = monter(true, false);
    const acces = [0.88, 0.92, 0.96, 0.9];
    scene.setSolarAccessHeatmap((cellule) => couleurAccesActive(acces[cellule], 'atelier'));
    const legende = acces.flatMap((a) => Object.values(couleurAccesActive(a, 'atelier')).map((v) => srgbVersLineaire(v) * GAIN_TEINTE_PANNEAU));
    const peinte = () => Array.from((mesh.instanceColor as THREE.InstancedBufferAttribute).array);
    for (const repeindre of [() => scene.setPanelSelection([], null), () => scene.setPanelHighlight(null), () => scene.setPanelSelection([2], 1)]) {
      repeindre();
      peinte().forEach((v, i) => { if (Math.floor(i / 3) < 1 || Math.floor(i / 3) > 2) expect(v).toBeCloseTo(legende[i], 5); });
    }
  });

  it('case cochée : « Chaîne 1 » et la teinte ; case décochée : ni l’un ni l’autre ; recochée : les deux reviennent', () => {
    const { scene, couche, mesh } = monter(true);
    scene.rafraichirAffectation();
    expect(etiquettes(couche)).toHaveLength(1);
    expect(teinte(mesh)).not.toEqual([1, 1, 1]);
    couche.setLayerState(ID_CALQUE_ELECTRIQUE, { visible: false });
    expect(etiquettes(couche)).toHaveLength(0);
    expect(teinte(mesh)).toEqual([1, 1, 1]);
    couche.setLayerState(ID_CALQUE_ELECTRIQUE, { visible: true });
    expect(etiquettes(couche)).toHaveLength(1);
    expect(teinte(mesh)).not.toEqual([1, 1, 1]);
  });

  it('décochée hors de l’étape Électrique, la case reste décochée en y entrant (la scène ne la rallume pas)', () => {
    const { scene, couche, map } = monter(true);
    poserEtapeAtelier(map as never, 'toit');
    scene.setCoucheElectrique(couche.groupe); // la scène se rattache : la couche est cachée hors de son étape
    expect(couche.groupe.visible).toBe(false);
    couche.setLayerState(ID_CALQUE_ELECTRIQUE, { visible: false });
    poserEtapeAtelier(map as never, 'electrique');
    scene.setCoucheElectrique(couche.groupe);
    expect(couche.groupe.visible).toBe(false);
    couche.setLayerState(ID_CALQUE_ELECTRIQUE, { visible: true });
    expect(couche.groupe.visible).toBe(true);
  });

  it('le calque est proposé dès que des chaînes sont formées, sans organe posé', () => {
    const { couche } = monter(true);
    expect(couche.calqueDisponible()).toBe(true);
    expect(monter(true, false).couche.calqueDisponible()).toBe(false);
  });

  it('page publique / estimateur (aucun contexte ERP) : aucune étiquette, aucune teinte, aucun calque proposé', () => {
    const { scene, couche, mesh, ctx } = monter(false, false);
    scene.rafraichirAffectation();
    expect(couche.calqueDisponible()).toBe(false);
    expect(etiquettes(couche)).toHaveLength(0);
    expect(teinte(mesh)).toEqual([1, 1, 1]);
    expect(ctx.affectationColoration).toBeNull();
  });

  // ACAL1944 — le texte posé est EXACTEMENT « Chaîne 1 » (4 modules PAN-A#1..4 en chaîne 1), pas un mot qui commence par « Chaîne ».
  it('ACAL1944 — quatre modules en une chaîne : le texte posé sur la carte vaut exactement « Chaîne 1 »', () => {
    const { scene, couche } = monter(true);
    scene.rafraichirAffectation();
    const textes = (couche.groupe.parent?.children ?? [])
      .flatMap((o) => o.children.map((e) => e.userData.texte))
      .filter((t): t is string => typeof t === 'string' && t.startsWith('Chaîne'));
    expect(textes).toEqual(['Chaîne 1']);
  });
});

describe('ACAL1945 (revue) — étape Toit du Guidé : la première pose de l’optimiseur n’est pas dessinée', () => {
  it('le drapeau de la coque masque toute cellule, avec ou sans occupation explicite', () => {
    const doc = new JSDOM('<!doctype html><body><div class="cal-coque"></div></body>').window.document;
    expect(poseMasqueeSurCoque(doc)).toBe(false);
    doc.querySelector('.cal-coque')!.setAttribute('data-pose-masquee', '1');
    expect(poseMasqueeSurCoque(doc)).toBe(true);
    expect(celluleDessinee(0, undefined, 12, true)).toBe(false); // rendu de l’optimiseur (sans occupation)
    expect(celluleDessinee(0, new Set([0]), 12, true)).toBe(false);
    expect(celluleDessinee(0, undefined, 12, false)).toBe(true); // hors étape Toit : inchangé
    expect(celluleDessinee(12, undefined, 12, false)).toBe(false);
  });
  it('buildZoneMeshes (tous les pans, optimiseur compris) filtre ses cellules par ce test', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/scripts/roofPro11/scene3d.ts'), 'utf8');
    expect(src).toContain('celluleDessinee(i, occupiedSet, plan.count, masquee)');
  });
});

// ACAL1828 — le pan (dalle grise 0xb9bfca sous le soleil d'affichage : rendu ≈ 179,179,180) ne suivait pas le thème.
describe('ACAL1828 — la dalle du pan suit le thème de l’atelier', () => {
  it('clair : la teinte de base ; sombre : sous le voile de nuit (#0a0f2a, jeton --cal-papier sombre, 34 %) ; sRGB → linéaire une fois', () => {
    expect(OPACITE_VOILE_NUIT).toBe(0.34);
    expect(teinteDalleSelonTheme(0xb9bfca, false)).toBe(0xb9bfca);
    const sombre = teinteDalleSelonTheme(0xb9bfca, true);
    const attendu = (c: number, v: number) => Math.round(c * 0.66 + v * 0.34);
    expect([sombre >> 16, (sombre >> 8) & 255, sombre & 255]).toEqual([attendu(185, 10), attendu(191, 15), attendu(202, 42)]);
    const teintes = creerTeintesDalle();
    const mat = new THREE.MeshStandardMaterial();
    teintes.poser(mat, 0xb9bfca, false);
    expect(mat.color.getHex()).toBe(0xb9bfca);
    expect(mat.color.r).toBeCloseTo(srgbVersLineaire(0xb9 / 255), 6); // une conversion, pas zéro
    teintes.repeindre(true);
    expect(mat.color.getHex()).toBe(sombre);
    expect(mat.color.r).toBeCloseTo(srgbVersLineaire((sombre >> 16) / 255), 6);
    expect(mat.color.r).not.toBeCloseTo(srgbVersLineaire(srgbVersLineaire((sombre >> 16) / 255)), 3); // pas deux
    teintes.oublier(mat); // couverte par la photo : la bascule ne la touche plus
    mat.color.set(0xffffff);
    teintes.repeindre(false);
    expect(mat.color.getHex()).toBe(0xffffff);
  });

  it('chemin de l’écran : la dalle d’un pan voisin (appendOtherZones) prend le thème, puis suit la bascule de <html class="dark">', async () => {
    const dom = new JSDOM('<!doctype html><html class="dark"><body></body></html>');
    const racine = dom.window.document.documentElement;
    const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
    vi.stubGlobal('document', { createElement: () => faux(), documentElement: racine });
    try {
      const map = { getPitch: () => 0, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
      const o: [number, number] = [-7.6, 33.5];
      const d = 1e-4;
      const ctx = {
        opts: { productionAtelier: {} }, activeAreaId: 'A', obstacles: [], batiments: [], affectationColoration: null,
        areas: [{ id: 'A', vertices: [] }, { id: 'B', roofType: 'flat', vertices: [o, [o[0] + d, o[1]], [o[0] + d, o[1] + d], [o[0], o[1] + d]] }],
      } as unknown as Ctx;
      const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512 });
      try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
      const groupe = new THREE.Group();
      scene.setCoucheElectrique(groupe);
      expect(scene.appendOtherZones(o)).toHaveLength(1);
      const racineScene = groupe.parent!;
      const dalle = racineScene.children.find((m) => (m as THREE.Mesh).material && ((m as THREE.Mesh).material as THREE.Material).opacity === 0.7) as THREE.Mesh;
      const mat = dalle.material as THREE.MeshStandardMaterial;
      expect(mat.color.getHex()).toBe(teinteDalleSelonTheme(0x8b9099, true));
      racine.classList.remove('dark');
      await new Promise((r) => setTimeout(r, 0));
      expect(mat.color.getHex()).toBe(0x8b9099);
      expect(map.triggerRepaint).toHaveBeenCalled();
      scene.customLayer.onRemove?.(map as never, {} as never);
      racine.classList.add('dark');
      await new Promise((r) => setTimeout(r, 0));
      expect(mat.color.getHex()).toBe(0x8b9099); // débranché au retrait de la couche
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('hors navigateur (aucune racine) : rien n’est branché', () => {
    expect(() => suivreThemeDalles(null, creerTeintesDalle(), () => {})()).not.toThrow();
  });
});

// ACAL1828 (revue) — le pan ACTIF passe par `renderScene` -> `buildZoneMeshes` (et non par `buildBareZoneRing`, celui des voisins).
describe('ACAL1828 — chemin du pan ACTIF (renderScene) : thème sombre, et exclusion des pans couverts par la photo', () => {
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  afterEach(() => { vi.unstubAllGlobals(); });
  const o: [number, number] = [-7.6, 33.5];
  const d = 1e-4;
  const sommets: [number, number][] = [o, [o[0] + d, o[1]], [o[0] + d, o[1] + d], [o[0], o[1] + d]];
  function monter(classe: string, mapboxToken?: string, anneau: [number, number][] = [[0, 0], [8, 0], [8, 8], [0, 8]]) {
    const dom = new JSDOM(`<!doctype html><html class="${classe}"><body></body></html>`);
    const racine = dom.window.document.documentElement;
    vi.stubGlobal('document', { createElement: () => faux(), documentElement: racine, getElementById: () => null });
    const map = { getPitch: () => 0, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const zone = { id: 'A', roofType: 'flat', vertices: sommets };
    const ctx = {
      opts: { productionAtelier: {}, mapboxToken }, activeAreaId: 'A', areas: [zone], activeArea: () => zone, vertices: sommets,
      obstacles: [], batiments: [], affectationColoration: null, obstacleMeshes: new Map(), activePanelCellIndex: [], dom: { areasWindowEl: null }, shadeObstructions: [],
    } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512 });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
    const groupe = new THREE.Group();
    scene.setCoucheElectrique(groupe);
    const grille = { panelOrientation: 'portrait', count: 0, kwc: 0, rowPitchM: 2, panels: [], slopeLenM: 1.1, rowWidthM: 1.7, footprintPerPanelM2: 1.9 };
    const pack = { origin: o, ringENU: anneau, azimuthDeg: 180, tiltDeg: 0, family: 'south', areaM2: 64, usableAreaM2: 64, portrait: grille, landscape: grille, best: grille };
    const rendre = () => scene.renderScene(pack as never, grille as never, 0, 'south', 0, false);
    // La dalle du pan : le seul matériau de scène de rugosité 0,95 / opaque (celle d'un voisin est translucide).
    const dalle = () => groupe.parent!.children.map((m) => (m as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)
      .find((m) => m && m.roughness === 0.95 && m.opacity === 1)!;
    return { racine, scene, rendre, dalle };
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('pan actif : sombre = couleur mélangée (voile de nuit), clair = couleur d’origine, et la bascule le repeint', async () => {
    const sombre = monter('dark');
    sombre.rendre();
    expect(sombre.dalle().color.getHex()).toBe(teinteDalleSelonTheme(0xb9bfca, true));
    expect(sombre.dalle().color.getHex()).not.toBe(0xb9bfca);
    sombre.racine.classList.remove('dark');
    await tick();
    expect(sombre.dalle().color.getHex()).toBe(0xb9bfca);
    const clair = monter('');
    clair.rendre();
    expect(clair.dalle().color.getHex()).toBe(0xb9bfca);
  });

  it('ACAL1503 — anneau posable vidé par les retraits : le pan actif se rend sans exception, avec une dalle vide (branche « mesh vide »)', () => {
    const { rendre } = monter('', undefined, []);
    expect(() => rendre()).not.toThrow();
  });

  it('pan couvert par la photo du toit : jamais assombri en thème sombre (rendu d’origine, puis rendu suivant, puis bascule)', async () => {
    class FausseImage { crossOrigin = ''; onload: (() => void) | null = null; set src(_u: string) { setTimeout(() => this.onload?.(), 0); } }
    vi.stubGlobal('Image', FausseImage);
    const { racine, rendre, dalle } = monter('dark', 'pk.test');
    rendre();
    expect(dalle().color.getHex()).toBe(teinteDalleSelonTheme(0xb9bfca, true)); // photo pas encore arrivée : le pan suit le thème
    await tick(); // l'image arrive (chemin onload)
    expect(dalle().map).toBeTruthy();
    expect(dalle().color.getHex()).toBe(0xffffff);
    racine.classList.remove('dark'); await tick(); racine.classList.add('dark'); await tick(); // bascule : ne repeint pas une dalle photo
    expect(dalle().color.getHex()).toBe(0xffffff);
    rendre(); // nouveau rendu, même emprise : la dalle neuve prend la photo déjà chargée (chemin « roofTexKey »)
    expect(dalle().map).toBeTruthy();
    racine.classList.remove('dark'); await tick(); racine.classList.add('dark'); await tick();
    expect(dalle().color.getHex()).toBe(0xffffff);
  });
});

// ACAL2042 — bande sombre le long du bord du toit (étape Toit, vue Plan, thème clair) : fausse ombre portée du maillage
// « bâtiment » (sommet à wallH) sur la dalle (posée à +0,02 m). Ce test lit les RÉGLAGES de la scène que `renderScene`
// construit (castShadow / receiveShadow / hauteur du volume qui porte l'ombre) : il ne compte AUCUN pixel, une scène
// Three.js ne se rend pas hors navigateur. Le rendu réel est à voir à l'écran (cf. message du commit).
describe('ACAL2042 — le bâtiment ne projette plus de fausse ombre sur sa dalle (chemin renderScene)', () => {
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  afterEach(() => { vi.unstubAllGlobals(); });
  const o: [number, number] = [-7.6, 33.5];
  const d = 1e-4;
  const sommets: [number, number][] = [o, [o[0] + d, o[1]], [o[0] + d, o[1] + d], [o[0], o[1] + d]];
  const obstacle = { id: 'o1', centerLng: o[0] + d / 2, centerLat: o[1] + d / 2, widthM: 1, lengthM: 1, heightM: 1.2 };
  function rendre(obstacles: unknown[] = [], avecZoneNue = false, penteVueDeg = 0) {
    const dom = new JSDOM('<!doctype html><html class=""><body></body></html>');
    vi.stubGlobal('document', { createElement: () => faux(), documentElement: dom.window.document.documentElement, getElementById: () => null });
    const map = { getPitch: () => penteVueDeg, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const zone = { id: 'A', roofType: 'flat', vertices: sommets };
    // ACAL2069 — une 2e zone, NON active et sans plan de rendu (0 panneau) : `buildBareZoneRing` dessine son volume nu.
    const nue = { id: 'B', roofType: 'flat', vertices: sommets.map(([x, y]): [number, number] => [x + 3 * d, y]) };
    const ctx = {
      opts: { productionAtelier: {} }, activeAreaId: 'A', areas: avecZoneNue ? [zone, nue] : [zone], activeArea: () => zone, vertices: sommets,
      obstacles, batiments: [], affectationColoration: null, obstacleMeshes: new Map(), activePanelCellIndex: [], dom: { areasWindowEl: null }, shadeObstructions: [],
    } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512 });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
    const groupe = new THREE.Group();
    scene.setCoucheElectrique(groupe);
    const grille = { panelOrientation: 'portrait', count: 0, kwc: 0, rowPitchM: 2, panels: [], slopeLenM: 1.1, rowWidthM: 1.7, footprintPerPanelM2: 1.9 };
    const pack = { origin: o, ringENU: [[0, 0], [8, 0], [8, 8], [0, 8]], azimuthDeg: 180, tiltDeg: 0, family: 'south', areaM2: 64, usableAreaM2: 64, portrait: grille, landscape: grille, best: grille };
    scene.renderScene(pack as never, grille as never, 0, 'south', 0, false);
    const meshes = groupe.parent!.children.filter((m): m is THREE.Mesh => (m as THREE.Mesh).isMesh === true);
    const batiment = meshes.find((m) => m.geometry.type === 'ExtrudeGeometry')!;
    const dalle = meshes.find((m) => m.geometry.type === 'ShapeGeometry')!;
    const hauteur = (m: THREE.Mesh) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.max.z - m.geometry.boundingBox!.min.z; };
    const soleil = groupe.parent!.parent!.children.find((c): c is THREE.DirectionalLight => (c as THREE.DirectionalLight).isDirectionalLight === true);
    return { ctx, scene, batiment, dalle, hauteur, soleil, batiments: meshes.filter((m) => m.geometry.type === 'ExtrudeGeometry') };
  }

  it('le bâtiment ne projette pas lui-même ; un volume invisible, plus court que le mur, porte l’ombre des murs', () => {
    const { batiment, dalle, hauteur } = rendre();
    expect(batiment.castShadow).toBe(false); // plus d’auto-ombre à 0 cm sur son dessus
    expect(batiment.receiveShadow).toBe(true); // il reçoit toujours l’ombre d’un voisin plus haut
    const casseur = batiment.children.find((c) => c.name === 'ombre-murs') as THREE.Mesh;
    expect(casseur.castShadow).toBe(true); // l’ombre des murs au sol et sur les voisins reste portée
    expect(casseur.receiveShadow).toBe(false);
    expect((casseur.material as THREE.MeshBasicMaterial).colorWrite).toBe(false); // invisible à l’écran : seule la carte d’ombre le voit
    expect(hauteur(batiment) - hauteur(casseur)).toBeCloseTo(0.1, 6);
    // la dalle reçoit toujours l’ombre, mais le sommet du volume projetant est sous elle de plus que l’écart de 2 cm
    expect(dalle.receiveShadow).toBe(true);
    expect(dalle.castShadow).toBe(false);
    expect(dalle.position.z - hauteur(casseur)).toBeGreaterThan(0.02 + 0.05);
  });

  it('ACAL2069 — une zone nue non active (0 panneau) a le même volume : le bâtiment ne projette pas, un enfant « ombre-murs » porte l’ombre', () => {
    const { batiments } = rendre([], true);
    expect(batiments).toHaveLength(2); // le pan actif et la zone nue
    for (const b of batiments) {
      expect(b.castShadow).toBe(false);
      const casseur = b.children.find((c) => c.name === 'ombre-murs') as THREE.Mesh | undefined;
      expect(casseur?.castShadow).toBe(true);
      expect((casseur?.material as THREE.MeshBasicMaterial | undefined)?.colorWrite).toBe(false);
    }
  });

  // ACAL2069 — mesure à l'écran (Chromium 1440 × 900, calepinage de démo, soleil du 20 décembre à 12 h) : en vue Plan, une bande
  // sombre de 3 px (≈ 26 cm) à 17 cm sous le bord haut de la dalle, thème clair et sombre, pan plat et pan en pente, disparaît
  // avec `receiveShadow` de la dalle ou avec les porteurs d'ombre invisibles (murs, jupe) : c'est leur ombre, reçue par la dalle
  // qui les surplombe de 12 cm, et le retrait de 0,10 m ne suffit pas (il faut ≥ 0,30 m en carte 2048). Vue Plan (pente < 10°,
  // seuil de `aplatirEnPlan`) : les porteurs ne projettent plus ; vue 3D : ils portent l'ombre des murs ; l'obstacle projette toujours.
  it.each([[60, true], [10, true], [9.9, false], [0, false]])('ACAL2069 — pente de vue %s° : les murs portent leur ombre = %s ; le soleil projette, la dalle reçoit celle d’un obstacle', (pente, portent) => {
    const { ctx, scene, batiment, dalle, hauteur, soleil } = rendre([obstacle], false, pente);
    scene.customLayer.render({} as never, {} as never); // à chaque image, les porteurs suivent la pente de la vue
    expect(soleil?.castShadow).toBe(true);
    const casseur = batiment.children.find((c) => c.name === 'ombre-murs') as THREE.Mesh | undefined;
    expect(casseur?.castShadow).toBe(portent);
    expect(hauteur(casseur!)).toBeGreaterThan(hauteur(batiment) / 2); // l'ombre des murs n'est pas réduite à un moignon
    expect(batiment.castShadow).toBe(false);
    expect(dalle.receiveShadow).toBe(true);
    expect((ctx.obstacleMeshes.get('o1') as THREE.Mesh).castShadow).toBe(true);
  });

  it('un obstacle posé sur le toit projette toujours une ombre (et reçoit celle des autres)', () => {
    const { ctx } = rendre([obstacle]);
    const boite = ctx.obstacleMeshes.get('o1') as THREE.Mesh;
    expect([boite.castShadow, boite.receiveShadow]).toEqual([true, true]);
  });
});

// Lot 25 (vue 3D) — la JUPE d'un pan en pente (chemin renderScene, flush = true) ferme-t-elle le volume entre le haut du mur
// (z = wallH) et le bord du pan incliné ? On lit la géométrie construite : pour chaque arête de l'anneau, les deux sommets bas de
// la jupe sont au haut du mur, les deux sommets hauts coïncident avec le sommet de la dalle au même (x, y). Aucun pixel : le rendu
// réel se juge à l'écran.
describe('Lot 25 — jupe du toit en pente : aucun trou entre le mur et le bord du pan (chemin renderScene)', () => {
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  afterEach(() => { vi.unstubAllGlobals(); });
  const o: [number, number] = [-7.6, 33.5];
  const d = 1e-4;
  const sommets: [number, number][] = [o, [o[0] + d, o[1]], [o[0] + d, o[1] + d], [o[0], o[1] + d]];
  function rendrePente(azimuthDeg: number, tiltDeg: number, ringENU: [number, number][]) {
    const dom = new JSDOM('<!doctype html><html class=""><body></body></html>');
    vi.stubGlobal('document', { createElement: () => faux(), documentElement: dom.window.document.documentElement, getElementById: () => null });
    const map = { getPitch: () => 0, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const zone = { id: 'A', roofType: 'pitched', pitchDeg: tiltDeg, facingAzimuthDeg: azimuthDeg, vertices: sommets };
    const ctx = {
      opts: { productionAtelier: {} }, activeAreaId: 'A', areas: [zone], activeArea: () => zone, vertices: sommets,
      obstacles: [], batiments: [], affectationColoration: null, obstacleMeshes: new Map(), activePanelCellIndex: [], dom: { areasWindowEl: null }, shadeObstructions: [],
    } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512 });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
    const groupe = new THREE.Group();
    scene.setCoucheElectrique(groupe);
    const grille = { panelOrientation: 'portrait', count: 0, kwc: 0, rowPitchM: 2, panels: [], slopeLenM: 1.1, rowWidthM: 1.7, footprintPerPanelM2: 1.9 };
    const pack = { origin: o, ringENU, azimuthDeg, tiltDeg, family: 'south', areaM2: 64, usableAreaM2: 64, portrait: grille, landscape: grille, best: grille };
    scene.renderScene(pack as never, grille as never, tiltDeg, 'south', 0, true);
    const meshes = groupe.parent!.children.filter((m): m is THREE.Mesh => (m as THREE.Mesh).isMesh === true);
    return meshes;
  }
  const sommetsMonde = (m: THREE.Mesh): [number, number, number][] => {
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i) + m.position.z] as [number, number, number]);
  };

  const anneaux: Record<string, [number, number][]> = {
    'rectangle sens trigo': [[0, 0], [8, 0], [8, 8], [0, 8]],
    'rectangle sens horaire': [[0, 0], [0, 8], [8, 8], [8, 0]],
    'en L': [[0, 0], [10, 0], [10, 4], [5, 4], [5, 9], [0, 9]],
  };
  for (const [nom, ring] of Object.entries(anneaux)) {
    for (const az of [180, 90, 45, 270]) {
      it(`${nom}, façade ${az} deg : la jupe va du haut du mur au bord de la dalle, sur chaque arête`, () => {
        const meshes = rendrePente(az, 25, ring);
        const batiment = meshes.find((m) => m.geometry.type === 'ExtrudeGeometry')!;
        const dalle = meshes.find((m) => m.geometry.type === 'ShapeGeometry')!;
        const jupe = meshes.find((m) => m.geometry.type === 'BufferGeometry' && (m.material as THREE.Material).side === THREE.DoubleSide)!;
        expect(jupe).toBeDefined();
        batiment.geometry.computeBoundingBox();
        const hautMur = batiment.geometry.boundingBox!.max.z + batiment.position.z;
        const sJ = sommetsMonde(jupe);
        expect(sJ.length).toBe(6 * ring.length); // deux triangles par arête, aucune arête omise
        const sD = sommetsMonde(dalle);
        const zDalle = (x: number, y: number) => {
          const v = sD.filter(([px, py]) => Math.abs(px - x) < 1e-6 && Math.abs(py - y) < 1e-6);
          expect(v.length).toBeGreaterThan(0); // le sommet du contour existe bien dans la dalle
          return Math.max(...v.map((p) => p[2]));
        };
        for (const [x, y, z] of sJ) {
          const surDalle = Math.abs(z - zDalle(x, y)) < 1e-6;
          const auMur = Math.abs(z - hautMur) < 1e-6;
          expect(surDalle || auMur).toBe(true); // chaque sommet de jupe est soit au haut du mur, soit au bord de la dalle
        }
        // chaque sommet du contour a, dans la jupe, un sommet au haut du mur ET un sommet au bord de la dalle
        for (const [x, y] of ring) {
          const ici = sJ.filter(([px, py]) => Math.abs(px - x) < 1e-6 && Math.abs(py - y) < 1e-6);
          expect(ici.some(([, , z]) => Math.abs(z - hautMur) < 1e-6)).toBe(true);
          expect(ici.some(([, , z]) => Math.abs(z - zDalle(x, y)) < 1e-6)).toBe(true);
        }
      });
    }
  }
});

// ACAL2069 (relecture lot 26, D2) — la JUPE d'un pan en pente (pan actif, renderScene) et celle d'une zone nue en pente
// (buildBareZoneRing) sont des faces verticales DOUBLE FACE posées sous le bord de la dalle, leur sommet AU bord (0 cm). Une
// face double face entre entière dans la carte d'ombre : c'est la configuration des murs d'ACAL2042 (sommet à 2 cm sous la
// dalle, bande sombre sur le bord opposé au soleil, en Plan comme en 3D : la carte d'ombre se calcule dans le monde, seul le
// rendu est aplati). Mesure : sur chaque sommet du contour, l'écart entre la dalle et tout triangle qui projette une ombre
// sous elle. Aucun pixel : le rendu réel se juge à l'écran.
describe('ACAL2069 — aucun volume qui projette ne monte à moins de 0,10 m sous le bord d’une dalle en pente', () => {
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  afterEach(() => { vi.unstubAllGlobals(); });
  const o: [number, number] = [-7.6, 33.5];
  const d = 1e-4;
  const sommets: [number, number][] = [o, [o[0] + d, o[1]], [o[0] + d, o[1] + d], [o[0], o[1] + d]];
  function racine(horaire = false, image = false): THREE.Object3D {
    const sens = <T,>(l: T[]): T[] => (horaire ? [...l].reverse() : l); // même contour, parcouru dans l'autre sens
    const dom = new JSDOM('<!doctype html><html class=""><body></body></html>');
    vi.stubGlobal('document', { createElement: () => faux(), documentElement: dom.window.document.documentElement, getElementById: () => null });
    const map = { getPitch: () => 0, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const zone = { id: 'A', roofType: 'pitched', pitchDeg: 25, facingAzimuthDeg: 180, vertices: sens(sommets) };
    // zone NON active, en pente, sans plan de rendu : `buildBareZoneRing` lui pose sa dalle inclinée et sa jupe (atelier ERP).
    const nue = { id: 'B', roofType: 'pitched', pitchDeg: 25, facingAzimuthDeg: 180, vertices: sens(sommets.map(([x, y]): [number, number] => [x + 3 * d, y])) };
    const ctx = {
      opts: { productionAtelier: {} }, activeAreaId: 'A', areas: [zone, nue], activeArea: () => zone, vertices: sens(sommets),
      obstacles: [], batiments: [], affectationColoration: null, obstacleMeshes: new Map(), activePanelCellIndex: [], dom: { areasWindowEl: null }, shadeObstructions: [],
    } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512 });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
    const groupe = new THREE.Group();
    scene.setCoucheElectrique(groupe);
    const grille = { panelOrientation: 'portrait', count: 0, kwc: 0, rowPitchM: 2, panels: [], slopeLenM: 1.1, rowWidthM: 1.7, footprintPerPanelM2: 1.9 };
    const pack = { origin: o, ringENU: sens([[0, 0], [8, 0], [8, 8], [0, 8]]), azimuthDeg: 180, tiltDeg: 25, family: 'south', areaM2: 64, usableAreaM2: 64, portrait: grille, landscape: grille, best: grille };
    scene.renderScene(pack as never, grille as never, 25, 'south', 0, true);
    if (image) scene.customLayer.render({} as never, {} as never); // une image de la vue Plan (pente 0)
    const r = groupe.parent!;
    r.updateMatrixWorld(true);
    return r;
  }
  const maillages = (r: THREE.Object3D) => { const l: THREE.Mesh[] = []; r.traverse((m) => { if ((m as THREE.Mesh).isMesh && !(m as THREE.InstancedMesh).isInstancedMesh) l.push(m as THREE.Mesh); }); return l; };
  const monde = (m: THREE.Mesh) => { const p = m.geometry.attributes.position as THREE.BufferAttribute; return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); };
  /** Pour chaque triangle NON plat qui projette une ombre, l'écart (m) entre la dalle et chacun de ses sommets posés sur un sommet du contour, sous la dalle. */
  function ecartsSousDalle(r: THREE.Object3D): { nom: string; ecart: number }[] {
    const tous = maillages(r);
    const bords = tous.filter((m) => m.geometry.type === 'ShapeGeometry' && m.receiveShadow).flatMap(monde);
    const zDalle = (p: THREE.Vector3) => { const z = bords.filter((b) => Math.abs(b.x - p.x) < 1e-6 && Math.abs(b.y - p.y) < 1e-6).map((b) => b.z); return z.length ? Math.max(...z) : null; };
    const out: { nom: string; ecart: number }[] = [];
    for (const m of tous.filter((x) => x.castShadow)) {
      const v = monde(m);
      const idx: number[] = m.geometry.index ? Array.from(m.geometry.index.array as ArrayLike<number>) : v.map((_, i) => i);
      for (let t = 0; t + 2 < idx.length; t += 3) {
        const [a, b, c] = [v[idx[t]], v[idx[t + 1]], v[idx[t + 2]]];
        if (new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).length() < 1e-9) continue; // plat : ne projette rien
        for (const p of [a, b, c]) {
          const z = zDalle(p);
          if (z !== null && p.z <= z + 1e-6) out.push({ nom: m.name || (m.parent as THREE.Mesh)?.name || m.geometry.type, ecart: z - p.z });
        }
      }
    }
    return out;
  }

  it('pan actif et zone nue en pente : la jupe visible ne projette plus, un volume invisible arrêté 0,10 m sous la dalle porte son ombre', () => {
    const r = racine();
    const ecarts = ecartsSousDalle(r);
    expect(ecarts.length).toBeGreaterThan(0); // la mesure voit bien des volumes projetants au contour des deux dalles
    const pire = ecarts.reduce((a, b) => (b.ecart < a.ecart ? b : a));
    expect(pire.ecart, pire.nom).toBeGreaterThanOrEqual(0.1 - 1e-6); // comme les murs (RETRAIT_OMBRE_MURS_M)
    // « la 3D garde ses ombres » : chaque jupe (double face) a son porteur d'ombre, invisible, qui monte jusqu'à 0,10 m sous la dalle
    const jupes = maillages(r).filter((m) => m.children.some((c: { name: string }) => c.name === 'ombre-jupe')); // reconnue à son porteur, pas à son `side`
    expect(jupes).toHaveLength(2);
    for (const j of jupes) {
      expect(j.castShadow).toBe(false);
      const porteur = j.children.find((c) => c.name === 'ombre-jupe') as THREE.Mesh | undefined;
      expect(porteur?.castShadow).toBe(true);
      expect((porteur?.material as THREE.MeshBasicMaterial | undefined)?.colorWrite).toBe(false);
      j.geometry.computeBoundingBox(); porteur!.geometry.computeBoundingBox();
      expect(j.geometry.boundingBox!.max.z - porteur!.geometry.boundingBox!.max.z).toBeCloseTo(0.1, 6); // le pignon projette encore
    }
  });

  it('ACAL2069 — vue Plan : les porteurs d’ombre de la jupe et des murs ne projettent plus sur la dalle', () => {
    const porteurs = maillages(racine(false, true)).filter((m) => m.name === 'ombre-jupe' || m.name === 'ombre-murs');
    expect(porteurs.length).toBeGreaterThanOrEqual(4); // 2 jupes + 2 murs (pan actif, zone nue)
    expect(porteurs.filter((m) => m.castShadow)).toEqual([]);
  });

  // Relecture lot 43 — vue Plan, « 2 pans » : un liseré de 3 px, 5 à 9 px sous le bord haut (-6 % clair, -14 % sombre). C'est
  // la bande d'égout du porteur (dalle à 0,02 m du mur → porteur de -0,10 à -0,08 m) : elle monte dans le dernier décimètre
  // sous le dessus du bâtiment translucide, qui reçoit cette fausse ombre à travers la dalle (z écrasé à 1 % en vue Plan).
  it.each([false, true])('sens horaire = %s : aucun sommet du porteur de jupe dans le décimètre sous le haut du mur', (horaire) => {
    const jupes = maillages(racine(horaire)).filter((m) => m.children.some((c: { name: string }) => c.name === 'ombre-jupe'));
    expect(jupes).toHaveLength(2);
    for (const j of jupes) {
      const p = (j.children.find((c) => c.name === 'ombre-jupe') as THREE.Mesh).geometry.attributes.position as THREE.BufferAttribute;
      const zs = Array.from({ length: p.count }, (_, i) => p.getZ(i)); // repère de la jupe : 0 = haut du mur
      expect(zs.filter((z) => z > -0.1 + 1e-6 && z < -1e-6)).toEqual([]); // sous les murs (-0,10) ou au-dessus du mur, jamais entre
    }
  });

  // D-A1 (relecture) — l'OMBRE AU SOL des pignons, mesurée comme la carte d'ombre de three (PCF) la fait : un triangle n'y
  // entre que par le côté `shadowSide ?? {Front→Back, Back→Front, Double→Double}[side]` vu du soleil (WebGLShadowMap.js l.51,
  // l.490). Un point du sol est à l'ombre si son rayon vers le soleil touche un triangle rendu. Référence : l'ancienne jupe
  // (la jupe visible, double face, qui projetait). Le porteur est la même jupe descendue de 0,10 m : son ombre est celle de la
  // référence décalée de δ = 0,10 / tan(hauteur) vers le soleil. Tolérance = ce décalage exact, rien de plus.
  type V3 = ReturnType<typeof monde>[number]; type Maillages = ReturnType<typeof maillages>; // `three` est typé `any` ici (shim)
  const COTE: Record<number, number> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
  function ombre(projetants: Maillages, soleil: V3): (p: V3) => boolean {
    const tris: V3[][] = [];
    for (const m of projetants) {
      const mat = m.material as THREE.Material, cote = mat.shadowSide ?? COTE[mat.side], v = monde(m);
      const idx: number[] = m.geometry.index ? Array.from(m.geometry.index.array as ArrayLike<number>) : v.map((_, i) => i);
      for (let t = 0; t + 2 < idx.length; t += 3) {
        const [a, b, c] = [v[idx[t]], v[idx[t + 1]], v[idx[t + 2]]];
        const vuDeFace = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).dot(soleil) > 0;
        if (cote === THREE.DoubleSide || cote === (vuDeFace ? THREE.FrontSide : THREE.BackSide)) tris.push([a, b, c]);
      }
    }
    return (p) => { const ray = new THREE.Ray(p, soleil), h = new THREE.Vector3(); return tris.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, h) !== null); };
  }
  it.each([false, true])('sens horaire = %s : le sol ombré par les pignons (pan actif, zone nue) reste celui de l’ancienne jupe, au retrait près', (horaire) => {
    const r = racine(horaire);
    const tous = maillages(r), jupes = tous.filter((m) => m.children.some((c: { name: string }) => c.name === 'ombre-jupe'));
    expect(jupes).toHaveLength(2);
    const haut = (35 * Math.PI) / 180, delta = 0.1 / Math.tan(haut);
    for (const j of jupes) {
      let vus = 0; const manques: string[] = [];
      for (const az of [180, 90, 270, 0]) {
      const a = (az * Math.PI) / 180, u = new THREE.Vector3(Math.sin(a), Math.cos(a), 0), soleil = u.clone().multiplyScalar(Math.cos(haut)).setZ(Math.sin(haut));
      const avant = ombre([j], soleil), apres = ombre(j.children.filter((c: { name: string }) => c.name === 'ombre-jupe') as Maillages, soleil);
      const murs = ombre(tous.filter((m) => m.castShadow && m.name !== 'ombre-jupe'), soleil); // l'ombre que les murs donnent déjà
      const boite = new THREE.Box3().setFromObject(j), L = boite.max.z / Math.tan(haut) + 1;
      for (let x = boite.min.x - L + 0.13; x < boite.max.x + L; x += 0.5) for (let y = boite.min.y - L + 0.29; y < boite.max.y + L; y += 0.5) {
        const p = new THREE.Vector3(x, y, 0), vers = p.clone().addScaledVector(u, delta), depuis = p.clone().addScaledVector(u, -delta);
        if (avant(p) && !murs(p)) { vus++; if (!apres(vers) && !murs(vers)) manques.push(`perdu ${az}° (${x.toFixed(2)}, ${y.toFixed(2)})`); }
        if (apres(p) && !murs(p) && !avant(depuis) && !murs(depuis)) manques.push(`ajouté ${az}° (${x.toFixed(2)}, ${y.toFixed(2)})`);
      }
      }
      expect(vus).toBeGreaterThan(100); // les pignons ombrent bien du sol que les murs n'ombrent pas (soleil au nord : 0, tout tombe sur le toit)
      expect(manques.slice(0, 3), `${manques.length} points sur ${vus}`).toEqual([]);
    }
  });
});

// ACAL579 — la SCÈNE réelle (renderScene) compte ses triangles de pied : 13 sans portée, 7 avec une portée
// saisie (D-ACAL-253 : 2,7 m ; k = ⌊2,7 ÷ 1,15⌋ = 2), 13 dans le visionneur client malgré la portée.
describe('ACAL579 — la scène tient compte de la portée entre pieds', () => {
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  afterEach(() => { vi.unstubAllGlobals(); });
  const o: [number, number] = [-7.6, 33.5];
  const d = 1e-4;
  const sommets: [number, number][] = [o, [o[0] + d, o[1]], [o[0] + d, o[1] + d], [o[0], o[1] + d]];
  /** Nombre de triangles = instances du rail (3ᵉ pièce posée après les panneaux et leur boîte de jonction). */
  function triangles(portee: unknown, readOnly: boolean): number {
    vi.stubGlobal('document', { createElement: () => faux(), getElementById: () => null });
    const map = { getPitch: () => 0, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const zone = { id: 'A', roofType: 'flat', vertices: sommets, ...(portee ? { porteeEntrePieds: portee } : {}) };
    const ctx = {
      opts: { productionAtelier: {} }, activeAreaId: 'A', areas: [zone], activeArea: () => zone, vertices: sommets,
      obstacles: [], batiments: [], affectationColoration: null, obstacleMeshes: new Map(), activePanelCellIndex: [], dom: { areasWindowEl: null }, shadeObstructions: [],
    } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512, readOnly });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
    const groupe = new THREE.Group();
    scene.setCoucheElectrique(groupe);
    const panels = Array.from({ length: 12 }, (_, k) => ({ cx: 1 + k * 1.15, cy: 4 }));
    const grille = { panelOrientation: 'landscape', count: 12, kwc: 6, rowPitchM: 3, panels, slopeLenM: 1.1, rowWidthM: 1.15, footprintPerPanelM2: 1.9 };
    const pack = { origin: o, ringENU: [[0, 0], [20, 0], [20, 8], [0, 8]], azimuthDeg: 180, tiltDeg: 10, family: 'south', areaM2: 160, usableAreaM2: 160, portrait: grille, landscape: grille, best: grille };
    scene.renderScene(pack as never, grille as never, 10, 'south', 12, false);
    const meshes = groupe.parent!.children.filter((m) => (m as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh[];
    expect(meshes[0].count).toBe(12); // les panneaux : 12 modules posés
    return meshes[2].count;
  }
  it('ACAL579 — sans portée : 13 triangles ; portée 2,7 m + source : 7 ; visionneur client : 13 malgré la portée', () => {
    expect(triangles(null, false)).toBe(13);
    expect(triangles({ valeurM: 2.7, source: 'notice' }, false)).toBe(7);
    expect(triangles({ valeurM: 2.7, source: 'notice' }, true)).toBe(13);
  });
});

// ACAL1839 (suite) — fenêtres et porte DESSINÉES sur les murs réels de la maison montrée au client.
describe('ACAL1839 — ouvertures des murs : déduites de la longueur de chaque mur, jamais sur un mur trop court ni qui dépasse', () => {
  const rectangle = (l: number, h: number): [number, number][] => [[0, 0], [l, 0], [l, h], [0, h]]; // mur 0 : sud, 1 : est, 2 : nord, 3 : ouest
  const parMur = (o: Ouverture[], mur: number) => o.filter((x) => x.mur === mur);

  it('une fenêtre par tranche de mur utile : un mur de L mètres porte N ouvertures (N croît avec L)', () => {
    const attendu = (L: number) => Math.max(1, Math.floor((L - 2 * OUVERTURES.margeCoinM) / OUVERTURES.trancheM));
    // Le mur sud (mur 0) est tourné vers le regard (azimut 180) : il porte la porte ; les autres murs que des fenêtres.
    for (const L of [3, 5, 8, 12, 18]) {
      const o = ouverturesDesMurs(rectangle(L, 6), 3, 180);
      expect(parMur(o, 0)).toHaveLength(attendu(L));
      expect(parMur(o, 2)).toHaveLength(attendu(L)); // même longueur, même nombre
      expect(parMur(o, 1)).toHaveLength(attendu(6));
    }
    expect(attendu(5)).toBe(1); expect(attendu(8)).toBe(2); expect(attendu(12)).toBe(3);
  });

  it('jamais sur un mur trop court : mur de moins de 2,3 m = rien ; sous 3 m = aucune porte ; mur trop bas = rien', () => {
    const court = ouverturesDesMurs(rectangle(12, 2), 3, 180);
    expect(parMur(court, 1)).toHaveLength(0); expect(parMur(court, 3)).toHaveLength(0); // murs de 2 m
    expect(parMur(court, 0).length).toBeGreaterThan(0);
    expect(ouverturesDesMurs(rectangle(2.5, 2.5), 3, 180).filter((x) => x.type === 'porte')).toHaveLength(0); // aucun mur de 3 m
    expect(ouverturesDesMurs(rectangle(2, 2), 3)).toEqual([]);
    expect(ouverturesDesMurs(rectangle(12, 8), OUVERTURES.hauteurMurMinM - 0.1)).toEqual([]);
    expect(ouverturesDesMurs([[0, 0], [1, 1]], 3)).toEqual([]); // pas un contour
  });

  it('une seule porte, sur le plus long mur tourné vers le regard ; sinon le plus long mur', () => {
    const porte = (azimut: number | null) => ouverturesDesMurs(rectangle(12, 8), 3, azimut).filter((x) => x.type === 'porte').map((x) => x.mur);
    expect(porte(180)).toEqual([0]); // regard depuis le sud : mur sud (12 m)
    expect(porte(0)).toEqual([2]); // depuis le nord : mur nord
    expect(porte(90)).toEqual([1]); // depuis l'est : seuls les murs est (8 m) sont tournés vers le regard
    expect(porte(null)).toEqual([0]); // sans regard : le plus long (premier à égalité)
    // Un mur de 2,5 m tourné vers le regard ne porte pas la porte : le plus long mur visible assez long la prend.
    expect(ouverturesDesMurs(rectangle(12, 2.5), 3, 90).filter((x) => x.type === 'porte').map((x) => x.mur)).toEqual([0]);
  });

  it('chaque ouverture tient dans son mur (marges de coin), sous la hauteur du mur, sans recouvrement, contour horaire ou non', () => {
    for (const anneau of [rectangle(13.7, 7.3), [...rectangle(13.7, 7.3)].reverse(), [[0, 0], [9, 0], [9, 4], [5, 4], [5, 8], [0, 8]] as [number, number][]]) {
      for (const hauteur of [2.4, 3, 6]) {
        const o = ouverturesDesMurs(anneau, hauteur, 225);
        expect(o.length).toBeGreaterThan(0);
        for (const x of o) {
          const [a, b] = [anneau[x.mur], anneau[(x.mur + 1) % anneau.length]];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          expect(x.centreM - x.largeurM / 2).toBeGreaterThanOrEqual(OUVERTURES.margeCoinM - 1e-9);
          expect(x.centreM + x.largeurM / 2).toBeLessThanOrEqual(L - OUVERTURES.margeCoinM + 1e-9);
          expect(x.zBasM).toBeGreaterThanOrEqual(0);
          expect(x.zBasM + x.hauteurM).toBeLessThanOrEqual(hauteur);
        }
        for (let m = 0; m < anneau.length; m++) {
          const l = parMur(o, m).sort((p, q) => p.centreM - q.centreM);
          for (let i = 1; i < l.length; i++) expect(l[i].centreM - l[i].largeurM / 2).toBeGreaterThan(l[i - 1].centreM + l[i - 1].largeurM / 2);
        }
        expect(o.filter((x) => x.type === 'porte')).toHaveLength(1);
      }
    }
  });

  it('la géométrie : rectangles posés sur la face EXTÉRIEURE du mur, dans le mur, sans texture ; trois groupes', () => {
    for (const anneau of [rectangle(12, 8), [...rectangle(12, 8)].reverse()]) {
      const geo = geometrieOuvertures(anneau, ouverturesDesMurs(anneau, 3, 180))!;
      const pos = geo.getAttribute('position');
      expect(geo.getAttribute('uv')).toBeUndefined(); // aucune texture à télécharger
      expect(geo.groups.map((g) => g.materialIndex)).toEqual([GROUPE_OUVERTURES.verre, GROUPE_OUVERTURES.porte, GROUPE_OUVERTURES.cadre]);
      expect(geo.groups[GROUPE_OUVERTURES.porte].count / 6).toBe(1); // une porte
      const sommets = Array.from({ length: pos.count }, (_, i) => [pos.getX(i), pos.getY(i), pos.getZ(i)]);
      for (const [x, y, z] of sommets) {
        expect(z).toBeGreaterThanOrEqual(0); expect(z).toBeLessThanOrEqual(3);
        // dehors ou sur le mur, jamais à l'intérieur de l'emprise ni à plus de 5 cm du mur
        const dehors = Math.max(-x, x - 12, -y, y - 8);
        expect(dehors).toBeGreaterThan(0); expect(dehors).toBeLessThan(0.05);
        expect(x).toBeGreaterThanOrEqual(-0.05); expect(x).toBeLessThanOrEqual(12.05);
        expect(y).toBeGreaterThanOrEqual(-0.05); expect(y).toBeLessThanOrEqual(8.05);
      }
    }
    expect(geometrieOuvertures(rectangle(12, 8), [])).toBeNull();
  });

  it('matériaux : trois, de couleur distincte, sans texture (jamais téléchargée)', () => {
    const m = materiauxOuvertures();
    expect(m).toHaveLength(3);
    expect(new Set(m.map((x) => x.color.getHex())).size).toBe(3);
    for (const x of m) expect(x.map).toBeNull();
  });
});

describe('ACAL1839 — la scène montre les ouvertures en présentation seulement, l’atelier garde ses murs', () => {
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  afterEach(() => { vi.unstubAllGlobals(); });
  const o: [number, number] = [-7.6, 33.5];
  const d = 1e-4;
  const sommets: [number, number][] = [o, [o[0] + d, o[1]], [o[0] + d, o[1] + d], [o[0], o[1] + d]];
  /** Le pan actif rendu (aucun GL) ; `client` : le lien de confiance (jeu « présentation »), sinon l'atelier ERP. */
  function rendre(client: boolean, anneau: [number, number][] = [[0, 0], [12, 0], [12, 8], [0, 8]]) {
    vi.stubGlobal('document', { createElement: () => faux(), documentElement: new JSDOM('<!doctype html><html></html>').window.document.documentElement, getElementById: () => null });
    const map = { getPitch: () => 0, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const zone = { id: 'A', roofType: 'flat', vertices: sommets };
    const ctx = {
      opts: client ? { presentationClient: true } : { productionAtelier: {} }, activeAreaId: 'A', areas: [zone], activeArea: () => zone, vertices: sommets,
      obstacles: [], batiments: [], affectationColoration: null, obstacleMeshes: new Map(), activePanelCellIndex: [], dom: { areasWindowEl: null }, shadeObstructions: [],
    } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512 });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
    const groupe = new THREE.Group();
    scene.setCoucheElectrique(groupe);
    const grille = { panelOrientation: 'portrait', count: 0, kwc: 0, rowPitchM: 2, panels: [], slopeLenM: 1.1, rowWidthM: 1.7, footprintPerPanelM2: 1.9 };
    const pack = { origin: o, ringENU: anneau, azimuthDeg: 180, tiltDeg: 0, family: 'south', areaM2: 96, usableAreaM2: 96, portrait: grille, landscape: grille, best: grille };
    scene.renderScene(pack as never, grille as never, 0, 'south', 0, false);
    const meshes = groupe.parent!.children.filter((m): m is THREE.Mesh => (m as THREE.Mesh).isMesh === true);
    return { meshes, mur: meshes.find((m) => m.geometry.type === 'ExtrudeGeometry')!, ouvertures: meshes.filter((m) => m.name === 'ouvertures-murs') };
  }

  it('présentation : murs crème ET ouvertures déduites des quatre murs de 12 m et 8 m (3 + 3 + 2 + 2, dont une porte)', () => {
    const { mur, ouvertures } = rendre(true);
    expect((mur.material as THREE.MeshStandardMaterial).color.getHex()).toBe(TEINTES_PRESENTATION.mur);
    expect(ouvertures).toHaveLength(1);
    const g = ouvertures[0].geometry;
    expect(g.groups[GROUPE_OUVERTURES.porte].count / 6).toBe(1);
    expect(g.groups[GROUPE_OUVERTURES.verre].count / 6).toBe(3 + 3 + 2 + 2 - 1);
    expect(g.groups[GROUPE_OUVERTURES.cadre].count / 6).toBe(10); // un cadre par ouverture
  });

  it('un mur plus long porte plus d’ouvertures : 18 m au lieu de 12 m', () => {
    const compte = (l: number) => rendre(true, [[0, 0], [l, 0], [l, 8], [0, 8]]).ouvertures[0].geometry.groups[GROUPE_OUVERTURES.cadre].count / 6;
    expect(compte(18)).toBeGreaterThan(compte(12));
  });

  it('atelier : aucune ouverture, murs de travail inchangés (pas la teinte crème)', () => {
    const { mur, ouvertures } = rendre(false);
    expect(ouvertures).toHaveLength(0);
    expect((mur.material as THREE.MeshStandardMaterial).color.getHex()).not.toBe(TEINTES_PRESENTATION.mur);
  });
});

// ACAL1839 (preuves 76) — page « Montrer au client » : sur un 2e pan les panneaux flottaient, les obstacles restaient en
// boîtes rouges et les zones/empreintes d'édition restaient dessinées.
describe('ACAL1839 — vue client : le 2e pan est posé sur son plan, sans rouge ni calque d’édition', () => {
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  afterEach(() => { vi.unstubAllGlobals(); });
  const oA: [number, number] = [-7.6, 33.5];
  const oB: [number, number] = [-7.6, 33.5 + 12 / DEG2M]; // 12 m au nord : le décalage suit la ligne de pente
  const carre = (o: [number, number]): [number, number][] => [o, [o[0] + 1e-4, o[1]], [o[0] + 1e-4, o[1] + 8e-5], [o[0], o[1] + 8e-5]];
  const vide = { panelOrientation: 'portrait', count: 0, kwc: 0, rowPitchM: 2, panels: [], slopeLenM: 1.7, rowWidthM: 1.1, footprintPerPanelM2: 1.9 };
  const posee = { ...vide, count: 1, panels: [{ cx: 4, cy: 4 }] };
  const packDe = (o: [number, number], tiltDeg: number, grille: unknown) => ({ origin: o, ringENU: [[0, 0], [8, 0], [8, 8], [0, 8]], azimuthDeg: 180, tiltDeg, family: 'south', areaM2: 64, usableAreaM2: 64, portrait: grille, landscape: grille, best: grille });
  const planB = { pack: packDe(oB, 30, posee), grid: posee, tiltDeg: 30, family: 'south', flush: true, count: 1, obstacles: [{ id: 'ch', centerLng: oB[0] + 2e-5, centerLat: oB[1] + 2e-5, widthM: 0.6, lengthM: 0.6, heightM: 1.2 }] };

  function rendre(actif: 'A' | 'B', client: boolean) {
    const dom = new JSDOM('<!doctype html><html class=""><body></body></html>');
    vi.stubGlobal('document', { createElement: () => faux(), documentElement: dom.window.document.documentElement, getElementById: () => null });
    const map = { getPitch: () => 0, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const zoneA = { id: 'A', roofType: 'flat', vertices: carre(oA) };
    const zoneB = { id: 'B', roofType: 'pitched', pitchDeg: 30, facingAzimuthDeg: 180, vertices: carre(oB), renderPlan: actif === 'A' ? planB : undefined };
    const zones = actif === 'A' ? [zoneA, zoneB] : [zoneB];
    const ctx = {
      opts: { productionAtelier: {} }, activeAreaId: actif, areas: zones, activeArea: () => zones[0], vertices: zones[0].vertices,
      obstacles: [], batiments: [], affectationColoration: null, obstacleMeshes: new Map(), activePanelCellIndex: [], dom: { areasWindowEl: null }, shadeObstructions: [],
    } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512 });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
    const groupe = new THREE.Group();
    scene.setCoucheElectrique(groupe);
    if (client) poserPresentation(map as never, true);
    if (actif === 'A') scene.renderScene(packDe(oA, 0, vide) as never, vide as never, 0, 'south', 0, false);
    else scene.renderScene(planB.pack as never, posee as never, 30, 'south', 1, true);
    const racine = groupe.parent!;
    const objets: THREE.Mesh[] = [];
    racine.traverse((o) => { if ((o as THREE.Mesh).isMesh) objets.push(o as THREE.Mesh); });
    const panneaux = objets.find((m) => (m as THREE.InstancedMesh).isInstancedMesh && Array.isArray(m.material) && m.material.length === 6) as THREE.InstancedMesh;
    const m4 = new THREE.Matrix4();
    panneaux.getMatrixAt(0, m4);
    const boites = objets.filter((m) => m.geometry.type === 'BoxGeometry' && !(m as THREE.InstancedMesh).isInstancedMesh && (m.geometry as THREE.BoxGeometry).parameters.depth === 1.2);
    return { panneau: new THREE.Vector3().setFromMatrixPosition(m4), boites };
  }

  it('le panneau d’un 2e pan en pente est à la même hauteur que lorsque ce pan est seul (posé sur son plan)', () => {
    const seul = rendre('B', false).panneau;
    const second = rendre('A', false).panneau;
    expect(second.y - seul.y).toBeCloseTo(12, 3);
    expect(second.z).toBeCloseTo(seul.z, 6);
  });

  it('vue client : l’obstacle d’un 2e pan prend sa teinte de présentation, pas le rouge de travail', () => {
    const teintes = rendre('A', true).boites.map((b) => [(b.material as THREE.MeshStandardMaterial).color.getHex(), (b.material as THREE.MeshStandardMaterial).opacity]);
    expect(teintes).toEqual([[TEINTES_PRESENTATION.cheminee, 1]]);
  });

  it('vue client : zones d’exclusion (trait violet) et empreintes d’obstacles sont des calques d’édition', () => {
    for (const id of ['rp9-zones', 'rp9-zones-outline', 'rp9-obs', 'rp9-obs-outline']) expect(CALQUES_EDITION).toContain(id);
  });
});
