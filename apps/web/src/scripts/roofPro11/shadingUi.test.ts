// @vitest-environment jsdom
// CAL60 — hauteur de bâtiment saisissable (repli AFFICHÉ comme hypothèse). Le calcul
// d'ombrage (hourlyShadeFactors, etc.) est déjà testé ailleurs (shadingWJ19.test.ts) ;
// ce fichier couvre uniquement la résolution PURE de la hauteur (le reste de
// `createShadingUi` a besoin d'une carte MapLibre + du DOM, hors de portée d'un test pur).
import { sunDirection } from '../../lib/roofPro2'; // ACAL459
import { afficherSensDePose, lignesSensDePose, marquerSensDePose } from './orientationOmbre'; // ACAL552, Lot 13 (seuil), lot 20
import { annualShadeFactor, MID_MONTH_DAY_OF_YEAR, DIFFUSE_FRACTION_WHEN_SHADED } from '../../lib/shadingEngine'; // ACAL459
import { tableOmbrage, recomposerMatrice, ajouterTableOmbrage, garderTableRelue, signerSources } from './tableOmbrage'; // ACAL459
import { facteurVueCiel, vueCielDuPan, ajouterVueCiel, garderVueCielRelue } from './vueCiel'; // ACAL460
import { describe, expect, it } from 'vitest';
import { LIBELLE_OMBRAGE_NON_CALCULE, TEINTE_OMBRAGE_NON_CALCULE, composerAvecLegende, hauteurBandeauLegende, htmlLegendeAcces, phraseCouleursAcces, poserLegendeAcces, type Toile2d } from './legendeAcces'; // ACAL441, ACAL1821, ACAL1984
import { choisirPaletteAcces, couleurAccesActive, solarAccessColorRGB } from '../../lib/shadingEngine'; // ACAL441, ACAL1821
import {
  effectiveBuildingHeightM,
  filtrerEmplacementsSousSeuil,
  hauteurToitPourOmbrageM,
  heatmapAccessValues,
  HEATMAP_MONTH_LABELS,
  libelleBoutonOsm,
  moduleShadeReading,
  moduleShadeReadingsForPanels,
  phraseOmbrageParModule, // item 14 (T4-U1-023)
  type ModuleShadeReading,
  matriceOmbrageDesSources, // ACAL27
  suivreMatriceDocument, // Lot 69 (voir-propre)
  matriceDocumentPerimee, // Lot 69 (reprise, C2)
  signatureSiteMatrice, // Lot 69 (reprise, C2)
  htmlProposition, // ACAL714
  designationModuleVise, // ACAL1296 (c)
  seuilRetraitDesReglages, // ACAL714
  lireSeuilSaisi, // ACAL548
  phraseOrigineSeuil, // ACAL548
  executerAvecCarte, // ACAL726
  teteInfoBulleModule, // ACAL729
  libelleLigneOmbre, // ACAL497
  createShadingUi, // ACAL504
  momentOmbreLePlusLourd, // ACAL2051
  saisonDuMois, // ACAL2051
  heureLegaleDuMoment, // ACAL2051 (correction : heure légale, pas solaire)
} from './shadingUi';
import {
  deserializeShadeObstructions,
  hydrateFromDevis,
  serializeLayout,
  serializeShadeObstructions,
  serializeShading,
} from './prefill'; // ACAL27
import { appliquerHydratationAuCtx } from './hydratation'; // ACAL27
import { type Ctx } from './context'; // ACAL27
import { poserChoixOptimisation } from './optimizer'; // ACAL1532
import { propositionOsm, type Batiment, type BatimentOsmServeur } from './batiment';
import { FLOORS, FLOOR_HEIGHT_M } from './constants';
import { phraseVerdictOmbrage, textePerteOmbrage } from './verdictOmbrage'; // ACAL715, ACAL1407
import { newEnvironmentObject, withEnvHeight, withPoleDiameter } from './environment'; // ACAL1407
import { libelleModuleAffecte } from './libellesAffectation'; // ACAL729
import { buildAffectationColoring } from './scene3d'; // ACAL729
import { poserEtiquettesNumeros, registreAtelier } from './numerotation'; // R3 (visuel lot 7), ACAL1299
import * as THREE from 'three'; // ACAL1299
import { fallbackPerKwc } from '../../lib/productionEngine';
import { createProdWindow, type ProdWindowDeps, type ProdWindowDom } from './prodWindow'; // ACAL1501
import { noterSaisieRefusee, poserImageCapture } from './imageCapture'; // R72 D1
import { declarationSoleilPriseDeVue } from '../../lib/shadingEngine'; // ACAL496
import { hourlyShadeFactors, proposeShadedRemoval, type ShadeObstructionENU } from '../../lib/shadingEngine';

describe('CAL60 — effectiveBuildingHeightM', () => {
  it('sans saisie (null/undefined) : repli historique FLOORS × FLOOR_HEIGHT_M', () => {
    expect(effectiveBuildingHeightM(null)).toBe(FLOORS * FLOOR_HEIGHT_M);
    expect(effectiveBuildingHeightM(undefined)).toBe(FLOORS * FLOOR_HEIGHT_M);
  });

  it('une hauteur saisie finie et positive prime sur le repli', () => {
    expect(effectiveBuildingHeightM(9.5)).toBe(9.5);
    expect(effectiveBuildingHeightM(3)).toBe(3);
  });

  it('une saisie aberrante (0, négative, non finie) retombe sur le repli', () => {
    expect(effectiveBuildingHeightM(0)).toBe(FLOORS * FLOOR_HEIGHT_M);
    expect(effectiveBuildingHeightM(-2)).toBe(FLOORS * FLOOR_HEIGHT_M);
    expect(effectiveBuildingHeightM(NaN)).toBe(FLOORS * FLOOR_HEIGHT_M);
  });

  it('changer la hauteur change visiblement le résultat (valeurs distinctes)', () => {
    const a = effectiveBuildingHeightM(4);
    const b = effectiveBuildingHeightM(12);
    expect(a).not.toBe(b);
  });
});

// CAL95 — carte d'accès solaire : alimentée par la source unifiée (CAL94) et lisible PAR
// MOIS en plus de la lecture annuelle. Calcul PUR, testable sans DOM ni WebGL.
describe('CAL95 — heatmapAccessValues : toutes les obstructions, et par mois', () => {
  const LAT = 33.5;
  const prod = fallbackPerKwc();
  const panels = [
    { cx: 0, cy: 0 }, // juste au nord de la cheminée : dans son ombre
    { cx: 40, cy: 0 }, // 40 m à l'est : hors de son ombre
  ];
  /** Cheminée 3 × 3 m, 5 m de haut, 3 m au sud du premier module. */
  const cheminee: ShadeObstructionENU = {
    x: 0,
    y: -3,
    effHeightM: 5,
    halfWidthM: Math.hypot(3, 3) / 2,
    footprint: [
      [-1.5, -4.5],
      [1.5, -4.5],
      [1.5, -1.5],
      [-1.5, -1.5],
    ],
  };

  it('sans obstruction : tout à 1, en annuel comme au mois (aucun dérate inventé)', () => {
    expect(heatmapAccessValues(LAT, [], prod, panels, null)).toEqual([1, 1]);
    expect(heatmapAccessValues(LAT, [], prod, panels, 11)).toEqual([1, 1]);
  });

  it('poser une cheminée à hauteur fait varier la carte, et seulement derrière elle', () => {
    const access = heatmapAccessValues(LAT, [cheminee], prod, panels, null);
    expect(access[0]).toBeLessThan(1);
    expect(access[1]).toBeGreaterThan(access[0]);
  });

  it('décembre est plus rouge que juin sur le même module (soleil bas, ombres longues)', () => {
    const decembre = heatmapAccessValues(LAT, [cheminee], prod, panels, 11)[0];
    const juin = heatmapAccessValues(LAT, [cheminee], prod, panels, 5)[0];
    expect(decembre).toBeLessThan(juin);
  });

  it('un mois hors bornes retombe sur « aucun dérate » plutôt que sur une valeur inventée', () => {
    expect(heatmapAccessValues(LAT, [cheminee], prod, panels, 12)).toEqual([1, 1]);
    expect(heatmapAccessValues(LAT, [cheminee], prod, panels, -1)).toEqual([1, 1]);
  });

  it('les douze mois sont nommés, dans l’ordre', () => {
    expect(HEATMAP_MONTH_LABELS).toHaveLength(12);
    expect(HEATMAP_MONTH_LABELS[0]).toBe('janvier');
    expect(HEATMAP_MONTH_LABELS[11]).toBe('décembre');
  });
});

// CALX122 — lecture géométrique d'ombrage PAR MODULE : nombre d'heures représentatives
// masquées (sur les 288 = 12 mois × 24 h de la matrice déjà calculée par
// `hourlyShadeFactors`) et le premier mois concerné. Aucun kWh : lecture géométrique pure,
// testable sans DOM ni production (les fonctions ne prennent même pas de profil PVGIS).
describe('CALX122 — lecture géométrique d’ombrage par module (heures + premier mois)', () => {
  const LAT = 33.5;
  /** Même cheminée que CAL95 ci-dessus (3 × 3 m, 5 m de haut, 3 m au sud du module) —
   *  déjà prouvée « obstruction effective » par le test CAL95 (`access[0]` < 1). */
  const cheminee: ShadeObstructionENU = {
    x: 0,
    y: -3,
    effHeightM: 5,
    halfWidthM: Math.hypot(3, 3) / 2,
    footprint: [
      [-1.5, -4.5],
      [1.5, -4.5],
      [1.5, -1.5],
      [-1.5, -1.5],
    ],
  };
  const panels = [
    { cx: 0, cy: 0 }, // juste au nord de la cheminée : dans son ombre
    { cx: 40, cy: 0 }, // 40 m à l'est : hors de son ombre
  ];

  it('sans AUCUNE source d’ombrage saisie (hasSource=false) : la lecture est ABSENTE (null), jamais « 0 heure »', () => {
    expect(moduleShadeReadingsForPanels(LAT, [cheminee], panels, false)).toBeNull();
    expect(moduleShadeReadingsForPanels(LAT, [], panels, false)).toBeNull();
  });

  it('une source saisie mais sans obstruction effective (enu vide) publie un VRAI zéro, jamais une omission', () => {
    const readings = moduleShadeReadingsForPanels(LAT, [], panels, true);
    expect(readings).toEqual([
      { maskedHours: 0, firstMonthIndex: null },
      { maskedHours: 0, firstMonthIndex: null },
    ]);
  });

  it('une obstruction saisie ⇒ le compte d’heures suit EXACTEMENT la matrice 12×24 existante', () => {
    const reading = moduleShadeReading(LAT, [cheminee], 0, 0);
    // Recalcul indépendant depuis la matrice déjà testée ailleurs (shadingWJ19.test.ts) :
    // la lecture géométrique ne doit rien inventer de plus que ce que hourlyShadeFactors dit.
    const matrix = hourlyShadeFactors(LAT, [cheminee], 0, 0);
    let expectedHours = 0;
    let expectedFirstMonth: number | null = null;
    matrix.forEach((row, m) => {
      // ACAL500 : une heure partielle compte pour sa part masquée (1 − v) / (1 − diffus).
      const maskedInMonth = row.reduce((s, v) => s + (1 - v) / (1 - DIFFUSE_FRACTION_WHEN_SHADED), 0);
      if (maskedInMonth > 0) {
        expectedHours += maskedInMonth;
        if (expectedFirstMonth == null) expectedFirstMonth = m;
      }
    });
    expect(reading.maskedHours).toBeCloseTo(expectedHours, 9);
    expect(reading.firstMonthIndex).toBe(expectedFirstMonth);
    expect(reading.maskedHours).toBeGreaterThan(0);
  });

  it('le module plus loin (40 m à l’est) est nettement moins masqué — toujours depuis SA PROPRE matrice, jamais un chiffre par défaut', () => {
    const far = moduleShadeReading(LAT, [cheminee], 40, 0);
    const matrixFar = hourlyShadeFactors(LAT, [cheminee], 40, 0);
    let expectedFarHours = 0;
    matrixFar.forEach((row) => {
      for (const v of row) expectedFarHours += (1 - v) / (1 - DIFFUSE_FRACTION_WHEN_SHADED);
    });
    expect(far.maskedHours).toBeCloseTo(expectedFarHours, 9);
    const near = moduleShadeReading(LAT, [cheminee], 0, 0);
    expect(far.maskedHours).toBeLessThan(near.maskedHours);
  });

  it('moduleShadeReadingsForPanels aligne un résultat par panneau, dans l’ordre (le plus proche masqué au moins autant que le plus loin)', () => {
    const readings = moduleShadeReadingsForPanels(LAT, [cheminee], panels, true) as ModuleShadeReading[];
    expect(readings).toHaveLength(2);
    expect(readings[0].maskedHours).toBeGreaterThan(0);
    expect(readings[0].firstMonthIndex).not.toBeNull();
    expect(readings[1].maskedHours).toBeLessThanOrEqual(readings[0].maskedHours);
    expect(readings[1].firstMonthIndex == null || typeof readings[1].firstMonthIndex === 'number').toBe(true);
  });
});

// CALX115 — un seuil d'accès solaire SAISI (`optimisation.seuilAccesSolaire`, contrat
// CALX88) écarte du posable les emplacements dont l'accès solaire CALCULÉ est sous le
// seuil, AVANT le pavage. Aucun seuil par défaut : la pose est celle d'aujourd'hui, et
// sans mesure d'ombrage le seuil est REFUSÉ en nommant sa raison — jamais « plein soleil ».
/* Item 14 (T4-U1-023) — en Expert, la phrase comptait TOUTES les cellules du pavage (« 3 module(s) sur 6 ») alors que
   3 panneaux sont posés : elle compte les panneaux POSÉS (cellules rendues, sinon les `count` premières). */
describe('T4-U1-023 — phraseOmbrageParModule : sur les panneaux posés seulement', () => {
  const LAT = 33.5;
  const cheminee: ShadeObstructionENU = {
    x: 0, y: -3, effHeightM: 5, halfWidthM: Math.hypot(3, 3) / 2,
    footprint: [[-1.5, -4.5], [1.5, -4.5], [1.5, -1.5], [-1.5, -1.5]],
  };
  // 6 cellules : les 3 premières à l'ombre de la cheminée, les 3 suivantes à 43 m AU NORD (sommet vu sous 7°, le
  // soleil de midi ne descend jamais sous 33°) ; 3 posées (0, 1, 4). ACAL500 : à 40 m à l'est, le coucher de
  // printemps rase la cheminée quelques minutes, désormais vues.
  const grille = [{ cx: 0, cy: 0 }, { cx: 0.5, cy: 0 }, { cx: -0.5, cy: 0 }, { cx: 0, cy: 40 }, { cx: 1, cy: 40 }, { cx: 2, cy: 40 }];
  it('3 posés (dont 2 à l’ombre) sur 6 cellules : « 2 module(s) sur 3 », jamais « sur 6 »', () => {
    const lectures = moduleShadeReadingsForPanels(LAT, [cheminee], grille, true) as ModuleShadeReading[];
    const phrase = phraseOmbrageParModule(lectures, [0, 1, 4], 6) as string;
    expect(phrase).toContain('2 module(s) sur 3 couvert(s)');
    expect(phrase).not.toContain('sur 6');
  });
  it('sans cellules rendues : les `count` premières cellules (règle du rendu 3D)', () => {
    const lectures = moduleShadeReadingsForPanels(LAT, [cheminee], grille, true) as ModuleShadeReading[];
    expect(phraseOmbrageParModule(lectures, [], 3)).toContain('3 module(s) sur 3 couvert(s)');
  });
});

describe('CALX115 — filtrerEmplacementsSousSeuil : écarter des emplacements, jamais supposer du plein soleil', () => {
  const LAT = 33.5;
  const prod = fallbackPerKwc();
  /** Même cheminée que CAL95/CALX122 (3 × 3 m, 5 m de haut, 3 m au sud du module 0). */
  const cheminee: ShadeObstructionENU = {
    x: 0,
    y: -3,
    effHeightM: 5,
    halfWidthM: Math.hypot(3, 3) / 2,
    footprint: [
      [-1.5, -4.5],
      [1.5, -4.5],
      [1.5, -1.5],
      [-1.5, -1.5],
    ],
  };
  const panels = [
    { cx: 0, cy: 0 }, // juste au nord de la cheminée : dans son ombre
    { cx: 40, cy: 0 }, // 40 m à l'est : hors de son ombre
  ];
  /** Le seuil qui coupe ENTRE les deux modules, dérivé des valeurs calculées — jamais
   *  un nombre choisi à la main (D-CALX 7). */
  function seuilEntreLesDeux(): number {
    const acces = heatmapAccessValues(LAT, [cheminee], prod, panels, null);
    return (acces[0] + acces[1]) / 2;
  }

  it('aucun seuil saisi (absent/null) : pose IDENTIQUE, et la phrase nomme le champ absent', () => {
    for (const saisi of [undefined, null, '']) {
      const r = filtrerEmplacementsSousSeuil(saisi, LAT, [cheminee], prod, panels, true);
      expect(r.retenus).toEqual([0, 1]);
      expect(r.ecartes).toEqual([]);
      expect(r.seuilApplique).toBeNull();
      expect(r.refuse).toBe(false);
      expect(r.motif).toContain('optimisation.seuilAccesSolaire');
      expect(r.motif).toContain('celle d’aujourd’hui');
    }
  });

  it('seuil à 0 : pose IDENTIQUE (aucun accès solaire ne peut lui être inférieur)', () => {
    const r = filtrerEmplacementsSousSeuil(0, LAT, [cheminee], prod, panels, true);
    expect(r.retenus).toEqual([0, 1]);
    expect(r.ecartes).toEqual([]);
    expect(r.seuilApplique).toBe(0);
    expect(r.refuse).toBe(false);
  });

  it('seuil relevé : le compte baisse EXACTEMENT du nombre annoncé, et le motif le publie', () => {
    const seuil = seuilEntreLesDeux();
    const r = filtrerEmplacementsSousSeuil(seuil, LAT, [cheminee], prod, panels, true);
    expect(r.refuse).toBe(false);
    expect(r.seuilApplique).toBe(seuil);
    expect(r.ecartes).toEqual([0]); // le module dans l'ombre de la cheminée
    expect(r.retenus).toEqual([1]);
    expect(r.retenus.length).toBe(panels.length - r.ecartes.length);
    expect(r.motif).toContain(`${r.ecartes.length} emplacement(s) sur ${panels.length}`);
  });

  it('seuil à 1 : tout ce qui est ombragé sort du posable, rien n’est inventé', () => {
    const r = filtrerEmplacementsSousSeuil(1, LAT, [cheminee], prod, panels, true);
    const acces = heatmapAccessValues(LAT, [cheminee], prod, panels, null);
    expect(r.ecartes).toEqual(acces.map((a, i) => (a < 1 ? i : -1)).filter((i) => i >= 0));
    expect(r.retenus.length + r.ecartes.length).toBe(panels.length);
  });

  it('AUCUN accès solaire calculé (aucune source saisie) : le seuil est REFUSÉ en nommant la raison, jamais du plein soleil', () => {
    const r = filtrerEmplacementsSousSeuil(0.7, LAT, [], prod, panels, false);
    expect(r.refuse).toBe(true);
    expect(r.champ).toBe('optimisation.seuilAccesSolaire');
    expect(r.seuilApplique).toBeNull();
    expect(r.retenus).toEqual([0, 1]);
    expect(r.ecartes).toEqual([]);
    expect(r.motif).toContain('ne vaut pas du plein soleil');
  });

  it('source saisie mais AUCUNE obstruction au-dessus du champ : refus distinct, avec sa propre raison', () => {
    const r = filtrerEmplacementsSousSeuil(0.7, LAT, [], prod, panels, true);
    expect(r.refuse).toBe(true);
    expect(r.champ).toBe('optimisation.seuilAccesSolaire');
    expect(r.ecartes).toEqual([]);
    expect(r.motif).toContain('ne dépasse le plan du champ');
  });

  it('un seuil hors contrat (texte, NaN, hors [0,1]) est REFUSÉ en le citant — jamais corrigé en douce', () => {
    for (const mauvais of ['beaucoup', Number.NaN, 1.4, -0.2]) {
      const r = filtrerEmplacementsSousSeuil(mauvais, LAT, [cheminee], prod, panels, true);
      expect(r.refuse).toBe(true);
      expect(r.champ).toBe('optimisation.seuilAccesSolaire');
      expect(r.seuilApplique).toBeNull();
      expect(r.retenus).toEqual([0, 1]);
      expect(r.motif).toContain(String(mauvais));
    }
  });

  it('aucun emplacement à évaluer : la réponse le dit, sans écarter ni inventer', () => {
    const r = filtrerEmplacementsSousSeuil(0.7, LAT, [cheminee], prod, [], true);
    expect(r.retenus).toEqual([]);
    expect(r.ecartes).toEqual([]);
    expect(r.refuse).toBe(false);
    expect(r.motif).toContain('aucun emplacement à évaluer');
  });
});

describe('CALX115 — hauteurToitPourOmbrageM : une seule règle de hauteur, partagée', () => {
  const MESURE: Batiment = { id: 'bat-1', hauteurM: 9, source: 'relevé chantier' };

  it('hauteur SAISIE du bâtiment du pan : elle prime', () => {
    expect(hauteurToitPourOmbrageM([MESURE], 'bat-1')).toBe(9);
  });

  it('aucun bâtiment décrit (ou pan sans bâtiment) : l’hypothèse affichée, jamais un zéro', () => {
    expect(hauteurToitPourOmbrageM([], 'bat-1')).toBe(FLOORS * FLOOR_HEIGHT_M);
    expect(hauteurToitPourOmbrageM(undefined, null)).toBe(FLOORS * FLOOR_HEIGHT_M);
    expect(hauteurToitPourOmbrageM([MESURE], 'bat-2')).toBe(FLOORS * FLOOR_HEIGHT_M);
  });

  it('hauteur sans provenance : ce n’est pas une saisie exploitable → l’hypothèse', () => {
    expect(hauteurToitPourOmbrageM([{ id: 'bat-1', hauteurM: 9 }], 'bat-1')).toBe(FLOORS * FLOOR_HEIGHT_M);
  });
});

describe('CALX132 — libelleBoutonOsm : le texte du bouton de reprise, jamais un chiffre recalculé', () => {
  const AVEC_HAUTEUR: BatimentOsmServeur = {
    osm_way_id: 123456,
    height_m: 7.5,
    levels: 2,
    source: 'openstreetmap',
    provenance: { height_m: 'osm:height', levels: 'osm:building:levels' },
    non_renseignes: {},
  };

  it('cite la hauteur, la voie OSM — dérivées de la proposition, aucun recalcul', () => {
    const p = propositionOsm(AVEC_HAUTEUR)!;
    expect(libelleBoutonOsm(p)).toBe('Reprendre la hauteur OSM (7,5 m — openstreetmap, way 123456)');
  });

  it('niveaux seuls : le libellé parle de niveaux, jamais d’une hauteur inventée', () => {
    const p = propositionOsm({ ...AVEC_HAUTEUR, height_m: null, source: null })!;
    expect(libelleBoutonOsm(p)).toBe('Reprendre les niveaux OSM (2 — openstreetmap, way 123456)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ACAL27 — les OMBRES TRACÉES voyagent avec le document : la matrice se recalcule à
// l'identique à la réouverture (C-ACAL-045). Le chemin est le VRAI : `serializeLayout` →
// `hydrateFromDevis` → `appliquerHydratationAuCtx` → `matriceOmbrageDesSources` (l'unique
// calcul, celui que `recomputeFactors` appelle).
// ═══════════════════════════════════════════════════════════════════════════════
describe('ACAL27 — ombres tracées : sérialisées, relues, même matrice', () => {
  const RING: [number, number][] = [[-7.6, 33.5], [-7.5998, 33.5], [-7.5998, 33.5002], [-7.6, 33.5002]];
  const ombre = {
    id: 'shade-1',
    base: [-7.5999, 33.49985] as [number, number], // pied au sud du toit
    tip: [-7.5999, 33.50005] as [number, number], // bout d'ombre vers le nord
    heightM: 40, // un immeuble de 40 m à ~28 m au sud : il masque le soleil d'hiver
    halfWidthM: 6,
  };
  function ctxAtelier(ombres: typeof ombre[]): Ctx {
    const zone = {
      id: 'z1', label: 'Pan', vertices: RING, obstacles: [], roofType: 'flat' as const, pitchDeg: 10,
      facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, result: null, renderPlan: null,
    };
    return {
      areas: [zone], activeAreaId: 'z1', vertices: RING, obstacles: [], roofType: 'flat', pitchDeg: 10,
      facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, layoutPlan: null,
      layoutOptimalCount: 0, shadeObstructions: ombres.map((o) => ({ ...o })), environment: [],
      shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN,
      centroid: [-7.5999, 33.5001], centroidLat: 33.5001,
    } as unknown as Ctx;
  }

  it('ombre tracée → serializeLayout → hydrateFromDevis → appliquerHydratationAuCtx → recomputeFactors donne la même matrice et la même liste shadeObstructions', () => {
    const avant = ctxAtelier([ombre]);
    const calcul = matriceOmbrageDesSources(avant, 6);
    expect(calcul.factors).not.toBeNull();
    // L'ombre abaisse bien la matrice (sinon le test ne prouverait rien).
    expect(calcul.factors!.flat().some((v) => v < 1)).toBe(true);
    avant.shadeFactors = calcul.factors;
    const doc = serializeLayout(avant);
    expect(doc.shadeObstructions).toHaveLength(1);

    const h = hydrateFromDevis({ id: 3, geometrie: { roof_layout: doc }, cibleVendue: false });
    const apres = ctxAtelier([]);
    appliquerHydratationAuCtx(apres, h);
    expect(apres.shadeObstructions).toEqual(avant.shadeObstructions);
    const recalcul = matriceOmbrageDesSources(apres, 6);
    expect(serializeShading(recalcul.factors)).toEqual(doc.shading12x24);

    // Enregistrer à nouveau sans geste : les deux clés sont identiques.
    apres.shadeFactors = recalcul.factors;
    const doc2 = serializeLayout(apres);
    expect(doc2.shadeObstructions).toEqual(doc.shadeObstructions);
    expect(doc2.shading12x24).toEqual(doc.shading12x24);
  });

  it('sans shadeObstructions émises (le défaut d’avant), la matrice recalculée à la réouverture est nulle', () => {
    const avant = ctxAtelier([ombre]);
    avant.shadeFactors = matriceOmbrageDesSources(avant, 6).factors;
    const doc = serializeLayout(avant);
    delete (doc as { shadeObstructions?: unknown }).shadeObstructions;
    const apres = ctxAtelier([]);
    appliquerHydratationAuCtx(apres, hydrateFromDevis({ id: 3, geometrie: { roof_layout: doc } }));
    expect(matriceOmbrageDesSources(apres, 6).factors).toBeNull();
  });

  it('une ombre que l’atelier ne sait pas recalculer (contour, centre seul) est transmise telle quelle', () => {
    const exemple = [
      { id: 'sh-1', kind: 'mur', contour: [[-7.6003, 33.5001], [-7.6001, 33.5001], [-7.6001, 33.50015]], hauteurM: 3, source: 'saisie' },
      { id: 'sh-2', kind: 'arbre', centre: [-7.6004, 33.4999], rayonM: 2, hauteurM: 6, source: 'saisie' },
    ];
    const lu = deserializeShadeObstructions({ shadeObstructions: exemple });
    expect(lu.lues).toEqual([]);
    expect(serializeShadeObstructions(lu.lues, lu.nonLues)).toEqual({ shadeObstructions: exemple });
  });
});

// ═══ ACAL459 — table des facteurs d'ombrage DIRECT par direction du soleil ═══
describe('ACAL459 — table par direction', () => {
  // Une obstruction à 10 m au sud (y = −10), hauteur 5 m, demi-largeur 3 m, un module à l'origine :
  // elle coupe le soleil sous atan(5/10) = 26,57° (valeur dérivée à la main) dans son cône d'azimut.
  const mur: ShadeObstructionENU[] = [{ x: 0, y: -10, effHeightM: 5, halfWidthM: 3 }];
  const un = [{ x: 0, y: 0 }];
  const case_ = (t: NonNullable<ReturnType<typeof tableOmbrage>>, az: number, h: number) =>
    t.facteurs[t.hauteursDeg.indexOf(h)][t.azimutsDeg.indexOf(az)];

  it('case (sud, 20°) = 0, (sud, 30°) = 1 ; hors du cône d’azimut = 1', () => {
    const t = tableOmbrage(un, mur, 'sig')!;
    expect(case_(t, 180, 20)).toBe(0);
    expect(case_(t, 180, 30)).toBe(1);
    expect(case_(t, 0, 20)).toBe(1); // mutant « ignorer le cône d'azimut » ⇒ 0 ⇒ échec
    expect(t.methode).toBe('centres_de_modules');
    expect(t.signature).toBe('sig');
    expect(t.facteurs).toHaveLength(t.hauteursDeg.length);
    t.facteurs.forEach((l) => expect(l).toHaveLength(t.azimutsDeg.length));
  });

  it('chaque case = part des modules dont le rayon n’est pas coupé (jamais mêlée au diffus)', () => {
    // Deux modules : un derrière l'obstruction, un 12 m plus à l'ouest hors de son cône (y = 0).
    const t = tableOmbrage([{ x: 0, y: 0 }, { x: -12, y: 0 }], mur, 's')!;
    expect(case_(t, 180, 20)).toBe(0.5);
    expect(case_(t, 180, 30)).toBe(1);
  });

  it('sans obstruction ou sans module : aucune table (jamais « 1 partout »)', () => {
    expect(tableOmbrage(un, [], 's')).toBeNull();
    expect(tableOmbrage([], mur, 's')).toBeNull();
  });

  it('le pas de grille garde le facteur annuel recomposé à moins de 2 points de l’exact', () => {
    const lat = 33.6;
    const modules = Array.from({ length: 24 }, (_, i) => ({ x: (i % 8) * 1.15 - 4, y: Math.floor(i / 8) * 1.8 - 2 }));
    const scenarios: ShadeObstructionENU[][] = [
      [{ x: 0, y: -8, effHeightM: 6, halfWidthM: 3 }],
      [{ x: 0, y: -6, effHeightM: 10, halfWidthM: 14 }],
      [{ x: 0, y: -7, effHeightM: 5, halfWidthM: 6 }, { x: 12, y: 0, effHeightM: 7, halfWidthM: 4 }, { x: -12, y: 2, effHeightM: 7, halfWidthM: 4 }],
    ];
    const prod = fallbackPerKwc();
    const soleil = (m: number, h: number) => sunDirection(lat, MID_MONTH_DAY_OF_YEAR[m], h + 0.5);
    for (const obs of scenarios) {
      const mats = modules.map((p) => hourlyShadeFactors(lat, obs, p.x, p.y));
      const exact = mats[0].map((_r, m) => mats[0][m].map((_v, h) => mats.reduce((s, mt) => s + mt[m][h], 0) / mats.length));
      const recompose = recomposerMatrice(tableOmbrage(modules, obs, 's')!, soleil, DIFFUSE_FRACTION_WHEN_SHADED);
      expect(Math.abs(annualShadeFactor(prod, recompose, lat) - annualShadeFactor(prod, exact, lat))).toBeLessThan(0.02);
    }
  });

  it('sérialisation : la table est écrite par ajouterTableOmbrage, relue seulement à signature inchangée', () => {
    const t = tableOmbrage(un, mur, 'a')!;
    const g: { shadeTable?: typeof t } = {};
    ajouterTableOmbrage(g, t);
    expect(g.shadeTable).toStrictEqual(t);
    ajouterTableOmbrage(g, null); // rien à écrire : la clé reste ce qu'elle était (jamais un 1 écrit)
    garderTableRelue(g, 'a');
    expect(g.shadeTable).toBeDefined();
    garderTableRelue(g, 'b'); // sources déplacées ⇒ clé retirée
    expect(g.shadeTable).toBeUndefined();
    expect(signerSources('x')).toBe(signerSources('x'));
    expect(signerSources('x')).not.toBe(signerSources('y'));
  });
});

// ═══ ACAL460 — facteur de vue du ciel d'un pan ═══
describe('ACAL460 — facteur de vue du ciel', () => {
  // Le prédicat de blocage est injecté. Plan horizontal, ciel coupé sous la hauteur h : poids = sin a · cos a,
  // ∫ de h à 90° ÷ ∫ de 0 à 90° = cos²h (dérivation à la main) ; cos²20° = 0,8830.
  const mur: ShadeObstructionENU[] = [{ x: 0, y: -10, effHeightM: 5, halfWidthM: 3 }];
  const un = [{ x: 0, y: 0 }];
  const sousHauteur = (h: number) => (_x: number, _y: number, a: number) => a < h;

  it('coupé sous 20° partout ⇒ cos²(20°) à moins de 2 points ; mutant sans pesée par le cosinus ⇒ 0,658', () => {
    const f = facteurVueCiel(un, mur, 0, 180, sousHauteur(20))!;
    expect(Math.abs(f - Math.cos((20 * Math.PI) / 180) ** 2)).toBeLessThan(0.02);
    expect(f).toBeGreaterThan(0.85); // sans la pesée par le cosinus (1 − cos 70° = 0,658) ⇒ échec
  });

  it('jamais coupé ⇒ 1 (plat et incliné) ; sans obstruction ou sans module ⇒ aucune valeur', () => {
    expect(facteurVueCiel(un, mur, 0, 180, () => false)).toBe(1);
    expect(facteurVueCiel(un, mur, 30, 200, () => false)).toBe(1);
    expect(facteurVueCiel(un, [], 30, 180)).toBeNull();
    expect(facteurVueCiel([], mur, 30, 180)).toBeNull();
    expect(vueCielDuPan(null, 's')).toBeNull();
  });

  it('un mur réel au sud coupe moins que 1 un plan plein sud ; moyenne des modules', () => {
    const f = facteurVueCiel(un, mur, 30, 180)!;
    expect(f).toBeLessThan(1);
    expect(f).toBeGreaterThan(0.9); // un mur de 3 m de demi-largeur ne cache qu'une petite part du dôme
  });

  it('écriture : méthode isotrope sans horizon ; relue seulement à signature inchangée', () => {
    const v = vueCielDuPan(0.9, 'a')!;
    expect(v.methode).toEqual({ diffus: 'isotrope', horizon: false, resolution: 'centres_de_modules' });
    const g: { skyViewFactor?: typeof v } = {};
    ajouterVueCiel(g, { skyViewByZone: { z: v } }, 'z');
    ajouterVueCiel(g, { skyViewByZone: { z: null } }, 'z'); // rien à écrire : jamais un 1
    garderVueCielRelue(g, { signatureOmbrage: 'a' });
    expect(g.skyViewFactor).toStrictEqual(v);
    garderVueCielRelue(g, { signatureOmbrage: 'b' });
    expect(g.skyViewFactor).toBeUndefined();
  });
});

describe('ACAL441 : la légende reprend les couleurs de solarAccessColorRGB', () => {
  it('trois repères lus de la fonction, extrémités nommées, période affichée', () => {
    const html = htmlLegendeAcces('décembre');
    for (const a of [0, 0.5, 1]) {
      const c = solarAccessColorRGB(a);
      expect(html).toContain(`rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`);
    }
    expect(html).toContain('à l’ombre (0 %)');
    expect(html).toContain('plein soleil (100 %)');
    expect(html).toContain('Période évaluée : décembre');
  });
  // ACAL1984 — la teinte neutre d'un module sans accès calculé est nommée par la légende, seulement quand un module la porte.
  it('« ombrage non calculé » : nommé avec sa teinte quand un module la porte, absent sinon', () => {
    expect(htmlLegendeAcces('décembre')).not.toContain(LIBELLE_OMBRAGE_NON_CALCULE);
    const html = htmlLegendeAcces('décembre', true);
    const n = TEINTE_OMBRAGE_NON_CALCULE;
    expect(html).toContain(`background:rgb(${Math.round(n.r * 255)},${Math.round(n.g * 255)},${Math.round(n.b * 255)})`);
    expect(html).toContain('ombrage non calculé');
    const rangee = document.createElement('div');
    rangee.innerHTML = '<p id="note"></p>';
    poserLegendeAcces(rangee.querySelector('#note') as HTMLElement, 'année entière', true);
    expect(rangee.querySelector('[data-legende="ombrage-non-calcule"]')?.textContent).toContain('ombrage non calculé');
  });
  it('sans note dans la page, rien n’est créé', () => {
    expect(() => poserLegendeAcces(null, 'année entière')).not.toThrow();
  });

  // ACAL1821 — la note ne nomme aucune couleur absente de la palette active (atelier : bleu nuit → or), le site garde
  // son texte ; la légende prend toute la largeur d'une rangée flex (bornes aux deux bouts). Mutant : « vert / rouge ».
  it('palette atelier : la note ne dit plus « vert / rouge » ; palette du site : texte inchangé ; légende pleine largeur', () => {
    try {
      choisirPaletteAcces('atelier');
      const phrase = phraseCouleursAcces('en décembre');
      expect(phrase).not.toMatch(/vert|rouge/);
      expect(phrase).toContain('de l’ombre (0 %) au plein soleil (100 %) en décembre');
    } finally { choisirPaletteAcces('site'); }
    expect(phraseCouleursAcces('toute l’année')).toBe('vert = plein soleil toute l’année, rouge = souvent à l’ombre');
    const rangee = document.createElement('div');
    rangee.innerHTML = '<p id="note"></p>';
    poserLegendeAcces(rangee.querySelector('#note') as HTMLElement, 'année entière');
    const legende = rangee.querySelector('#rp9-heatmap-legend') as HTMLElement;
    expect([legende.style.width, legende.style.flexBasis]).toEqual(['100%', '100%']);
  });
});

// ACAL552 — les deux poses chiffrées sous les puces Portrait / Paysage.
describe('ACAL552 — lignesSensDePose', () => {
  const pack = {
    portrait: { panels: [{ cx: 0, cy: 0 }, { cx: 1, cy: 0 }, { cx: 2, cy: 0 }] },
    landscape: { panels: [{ cx: 0, cy: 0 }, { cx: 1, cy: 0 }] },
  };
  it('deux lignes chiffrées, accès injecté moyenné sur les N premiers', () => {
    const lignes = lignesSensDePose(pack, (p) => p.map((_, i) => (i === 0 ? 1 : 0.5)), (g) => Math.min(2, g.panels.length));
    expect(lignes).toEqual([
      { sens: 'portrait', n: 2, acces: 0.75 },
      { sens: 'landscape', n: 2, acces: 0.75 },
    ]);
  });
  it('sans source (accès null) ⇒ null, jamais 100 %', () => {
    expect(lignesSensDePose(pack, () => null, (g) => g.panels.length)).toBeNull();
  });
  // Lot 13 (seuil) — un sens qui ne pose AUCUN module n'a pas d'accès moyen (moyenne sur rien) : jamais « 0 % ».
  it('0 module posé ⇒ accès null, la ligne affiche « — » et jamais « accès solaire moyen 0 % »', () => {
    const lignes = lignesSensDePose(pack, (p) => p.map(() => 0.9), (g) => (g === pack.portrait ? 0 : { placed: 2, occupied: new Set([0, 1]) }));
    expect(lignes).toEqual([{ sens: 'portrait', n: 0, acces: null }, { sens: 'landscape', n: 2, acces: 0.9 }]);
    document.body.innerHTML = '<div><button data-orient="portrait"></button><button data-orient="landscape"></button></div>';
    document.body.dataset.modeExpert = '1';
    try {
      afficherSensDePose(lignes, { affichee: 'landscape' });
      const textes = Array.from(document.querySelectorAll('[data-orient-ombre]')).map((b) => b.textContent);
      expect(textes).toEqual(['Portrait : 0 panneaux, accès solaire moyen —', 'Paysage : 2 panneaux, accès solaire moyen 90 %']);
    } finally {
      document.body.innerHTML = '';
      delete document.body.dataset.modeExpert;
    }
  });

  // R74 (ACAL552) — le rendu (seul appelant) a lieu en Guidé : la boîte est cachée et vide. Passer en Expert SANS
  // recharger (corps de page ou adresse) doit remplir les lignes Portrait/Paysage, et repasser en Guidé les cacher.
  const lignesDeuxSens = [{ sens: 'portrait' as const, n: 3, acces: 0.8 }, { sens: 'landscape' as const, n: 2, acces: 0.9 }];
  const textesSens = () => Array.from(document.querySelectorAll('[data-orient-ombre]')).map((b) => b.textContent);
  const boiteSens = () => document.getElementById('rp9-orient-ombre') as HTMLElement;
  const unTour = () => new Promise((r) => setTimeout(r, 0));
  it('rendu en Guidé, puis Expert par le corps de page sans rechargement : les deux lignes se remplissent', async () => {
    document.body.innerHTML = '<div><button data-orient="portrait"></button><button data-orient="landscape"></button></div>';
    try {
      afficherSensDePose(lignesDeuxSens, { affichee: 'portrait' });
      expect(boiteSens().hidden).toBe(true);
      expect(textesSens()).toEqual([]);
      document.body.dataset.modeExpert = '1';
      await unTour();
      expect(boiteSens().hidden).toBe(false);
      expect(textesSens()).toEqual(['Portrait : 3 panneaux, accès solaire moyen 80 %', 'Paysage : 2 panneaux, accès solaire moyen 90 %']);
      delete document.body.dataset.modeExpert;
      await unTour();
      expect(boiteSens().hidden).toBe(true);
      expect(textesSens()).toEqual([]);
    } finally {
      document.body.innerHTML = '';
      delete document.body.dataset.modeExpert;
    }
  });
  it('rendu en Guidé, puis Expert par l’adresse (?mode=expert, retour/avance) : les deux lignes se remplissent', () => {
    document.body.innerHTML = '<div><button data-orient="portrait"></button><button data-orient="landscape"></button></div>';
    const avant = window.location.href;
    try {
      afficherSensDePose(lignesDeuxSens, { affichee: 'landscape' });
      expect(boiteSens().hidden).toBe(true);
      window.history.pushState({}, '', '?mode=expert');
      window.dispatchEvent(new PopStateEvent('popstate'));
      expect(boiteSens().hidden).toBe(false);
      expect(textesSens()).toEqual(['Portrait : 3 panneaux, accès solaire moyen 80 %', 'Paysage : 2 panneaux, accès solaire moyen 90 %']);
    } finally {
      window.history.pushState({}, '', avant);
      document.body.innerHTML = '';
    }
  });
});

// Lot 20 — « Au mieux » reste le choix enfoncé tant qu'aucun sens n'est épinglé ; le sens que le moteur a retenu est
// publié à côté (`data-retenu` sur la puce « auto »), jamais substitué au choix (le choix = l'ABSENCE d'épingle `orient`).
describe('Lot 20 — marquerSensDePose : « Au mieux » reste enfoncé et publie le sens retenu', () => {
  const pressees = () => Array.from(document.querySelectorAll<HTMLElement>('[data-orient]')).filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.orient);
  it('aucun sens épinglé ⇒ « auto » enfoncé + data-retenu ; sens épinglé ⇒ lui seul ; retour à « auto »', () => {
    document.body.innerHTML = '<div><button data-orient="auto"></button><button data-orient="portrait"></button><button data-orient="landscape"></button></div>';
    try {
      const auto = document.querySelector<HTMLElement>('[data-orient="auto"]')!;
      marquerSensDePose(null, 'landscape');
      expect(pressees()).toEqual(['auto']);
      expect(auto.dataset.retenu).toBe('landscape');
      marquerSensDePose('portrait', 'portrait');
      expect(pressees()).toEqual(['portrait']);
      marquerSensDePose(null, 'portrait');
      expect(pressees()).toEqual(['auto']);
      expect(auto.dataset.retenu).toBe('portrait');
      marquerSensDePose(null, 'auto');
      expect(auto.dataset.retenu).toBeUndefined();
    } finally { document.body.innerHTML = ''; }
  });
});

// ACAL714 — le seuil de retrait est le RÉGLAGE société ; sans lui, aucune proposition et le dire.
describe('ACAL714 — seuil de retrait réglé par la société', () => {
  const reglage = (valeur: unknown) => ({ simulation: { seuil_acces_retrait: { valeur, source: 'societe', reference: 'essai' } } });
  it('seuilRetraitDesReglages : un nombre dans [0, 1], sinon null (jamais un repli)', () => {
    expect(seuilRetraitDesReglages(reglage(0.6))).toBe(0.6);
    expect(seuilRetraitDesReglages(reglage(0))).toBe(0);
    for (const v of [1.2, -0.1, '0.6', NaN, null, undefined]) expect(seuilRetraitDesReglages(reglage(v))).toBeNull();
    expect(seuilRetraitDesReglages(null)).toBeNull();
    expect(seuilRetraitDesReglages({})).toBeNull();
  });
  it('seuil null : aucun bouton « Retirer ces modules », la ligne dit où régler', () => {
    const html = htmlProposition(null, null, true, '');
    expect(html).not.toContain('Retirer ces modules');
    expect(html).toContain('Retrait proposé : aucun seuil réglé, ni pour ce dossier ni par votre société (Réglages › simulation)');
  });
  it('ACAL1296 (d) — tous les modules sous le seuil : aucun bouton, mais la raison est dite avec la source du seuil', () => {
    const tous = [0.9, 0.92, 0.95];
    expect(proposeShadedRemoval(tous, 0.5, 0.98)).toBeNull(); // le moteur ne vide jamais un pan
    const html = htmlProposition(null, 0.98, true, '', 'dossier', tous.length);
    expect(html).not.toContain('Retirer ces modules');
    expect(html).toContain('Aucun retrait proposé : les 3 module(s) de ce pan sont sous 98 % (seuil de ce dossier)');
    expect(htmlProposition(null, 0.98, true, '', 'societe', 3)).toContain('(seuil de votre société)');
    expect(htmlProposition(null, 0.98, true, '')).toBe(''); // rien sous le seuil : rien à dire
  });
  it('ACAL1296 (c) — module visé : le numéro que la carte dessine, sinon son rang parmi les modules posés', () => {
    const numerote = { cx: 0, cy: 0, n: 9 };
    expect(designationModuleVise(0, numerote, null, true)).toBe('nº9'); // bascule des numéros allumée : celui de la carte
    expect(designationModuleVise(0, numerote, null, false)).toBe('nº1'); // éteinte : jamais un numéro que l'écran ne montre pas
    expect(designationModuleVise(3, undefined, null, true)).toBe('nº4');
  });
  it('ACAL1296 (b) — le verdict nomme la vraie source du seuil, comme la proposition', () => {
    expect(phraseVerdictOmbrage(0.9, 2, null, null, 'dossier')).toContain('2 modules sous le seuil de ce dossier');
    expect(phraseVerdictOmbrage(0.9, 2, null, null, 'societe')).toContain('2 modules sous le seuil de votre société');
    expect(phraseVerdictOmbrage(0.9, 2, null)).toContain('sous le seuil de votre société');
  });
  it('seuil 0,6 : la proposition vise les modules de 0,4 et 0,5, avec le bouton et « sous 60 % »', () => {
    const p = proposeShadedRemoval([0.9, 0.4, 0.9, 0.5, 0.9], 0.72, 0.6);
    const html = htmlProposition(p, 0.6, true, 'nº2, nº4');
    expect(html).toContain('Retirer ces modules');
    expect(html).toContain('sous 60 %');
    expect(html).toContain('nº2, nº4');
    expect(htmlProposition(p, 0.6, false, 'nº2').includes('Retirer ces modules')).toBe(false);
    expect(htmlProposition(null, 0.6, true, '')).toBe(''); // seuil réglé, rien sous le seuil
  });
});

// ACAL715 — la phrase de verdict d'ombrage : étiquette seulement si la société a saisi ses deux bornes.
describe('ACAL715 — phraseVerdictOmbrage', () => {
  const regl = (c?: unknown, i?: unknown) => ({ simulation: {
    ...(c !== undefined ? { ombrage_borne_courant_pct: { valeur: c } } : {}),
    ...(i !== undefined ? { ombrage_borne_importante_pct: { valeur: i } } : {}),
  } });
  // ACAL1407 — le verdict lit le facteur ANNUEL qui dérate la production (`shadeAnnualFactor`), plus l'accès solaire moyen.
  const phrase = (facteur: number, reglages: unknown, lowCount: number | null = null) =>
    phraseVerdictOmbrage(facteur, lowCount, reglages as never);

  it('sans borne (ou une seule, ou inversées) : aucune étiquette', () => {
    for (const r of [null, {}, regl(), regl(5), regl(undefined, 10), regl(10, 5), regl(5, 5)]) {
      expect(phrase(0.93, r)).toBe('Ombrage du pan, perte : 7 % de la production annuelle (estimation de l’atelier).');
    }
  });
  it('bornes 5 et 10 : 7 % courante, 12 % importante, 3 % faible', () => {
    expect(phrase(0.93, regl(5, 10))).toContain('lecture « courante »');
    expect(phrase(0.88, regl(5, 10))).toContain('lecture « importante »');
    expect(phrase(0.97, regl(5, 10))).toContain('lecture « faible »');
  });
  it('avec un seuil de retrait : « n modules sous le seuil de votre société » ; sans : rien à la place', () => {
    expect(phrase(0.93, null, 2)).toBe('Ombrage du pan, perte : 7 % de la production annuelle (estimation de l’atelier) — 2 modules sous le seuil de votre société.');
    expect(phrase(0.93, null, 1)).toContain('1 module sous');
    expect(phrase(0.93, null, null)).not.toContain('seuil');
  });
  it('ACAL1407 — perte nulle : « aucune perte », jamais « 0 % » ; perte sous 0,5 % : « moins de 1 % », jamais « 0 % »', () => {
    expect(phrase(1, regl(5, 10))).toBe('Ombrage du pan, aucune perte sur la production annuelle (estimation de l’atelier).');
    expect(phrase(1 - 1e-16, null)).toContain('aucune perte'); // bruit de calcul
    expect(phrase(0.997, null)).toContain('perte : moins de 1 % de la production annuelle');
    expect(textePerteOmbrage(0.997)).toBe('perte : moins de 1 % de la production annuelle');
    expect(textePerteOmbrage(1)).toBeNull();
  });
});

// ACAL726 — la carte d'accès est allumée le temps de la capture puis remise dans son état.
describe('ACAL726 — executerAvecCarte', () => {
  const banc = (on: boolean, mois: number | null) => {
    const journal: string[] = [];
    const appliquer = (o: boolean, m: number | null) => { journal.push(`${o ? 'allumée' : 'éteinte'}:${m}`); };
    return { journal, appliquer, etat: { on, mois } };
  };
  it('éteinte : allumée en année entière pendant `fn`, puis remise éteinte avec son mois', async () => {
    const { journal, appliquer, etat } = banc(false, 5);
    let pendant = '';
    const r = await executerAvecCarte(etat, appliquer, true, async () => { pendant = journal.join(','); return 'png'; });
    expect(r).toBe('png');
    expect(pendant).toBe('allumée:null');
    expect(journal).toEqual(['allumée:null', 'éteinte:5']);
  });
  it('restaurée aussi quand `fn` échoue', async () => {
    const { journal, appliquer, etat } = banc(false, null);
    await expect(executerAvecCarte(etat, appliquer, true, async () => { throw new Error('rendu'); })).rejects.toThrow('rendu');
    expect(journal).toEqual(['allumée:null', 'éteinte:null']);
  });
  it('déjà allumée : rien n’est touché', async () => {
    const { journal, appliquer, etat } = banc(true, 2);
    expect(await executerAvecCarte(etat, appliquer, true, async () => 'png')).toBe('png');
    expect(journal).toEqual([]);
  });
  it('sans source d’ombrage : `null`, `fn` n’est pas appelée', async () => {
    const { journal, appliquer, etat } = banc(false, null);
    const fn = async () => 'png';
    let appelee = false;
    expect(await executerAvecCarte(etat, appliquer, false, async () => { appelee = true; return fn(); })).toBeNull();
    expect(appelee).toBe(false);
    expect(journal).toEqual([]);
  });
  // ACAL1621 — une source d'ombrage saisie mais AUCUN module à teinter (pas de plan pavé) : la carte ne peut pas être
  // teintée (`buildHeatmapColorFn` rend null) ; la capture n'a pas lieu (`null`), jamais la vue 3D ordinaire déposée
  // comme carte de chaleur. Avec des modules posés, la capture a lieu. Mutant : ne tester que la source ⇒ capture.
  it('source saisie mais aucun module posé : `null`, rien capturé ; modules posés : capturé', async () => {
    document.body.innerHTML = '';
    const ctx = {
      areas: [], activeAreaId: 'z1', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]], closed: true,
      obstacles: [{ id: 'o1', centerLng: -7.6001, centerLat: 33.5001, lengthM: 1, widthM: 1, heightM: 1 }],
      batiments: [], shadeObstructions: [], environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null, layoutPlan: null,
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const teintes: unknown[] = [];
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: (f) => teintes.push(f) });
    let captures = 0;
    expect(await ui.avecCarteDAcces(async () => { captures += 1; return 'png'; })).toBeNull();
    expect([captures, teintes]).toEqual([0, []]);
    (ctx as unknown as { layoutPlan: unknown }).layoutPlan = { grid: { panels: [{ cx: 0, cy: 0 }], kwc: 0.5 } };
    expect(await ui.avecCarteDAcces(async () => { captures += 1; return 'png'; })).toBe('png');
    expect([captures, typeof teintes[0]]).toEqual([1, 'function']); // la carte est TEINTÉE pendant la capture
    expect(await ui.avecCarteDAcces(async (periode) => periode)).toBe('année entière'); // ACAL1621 — la légende nomme la période
  });

  // ACAL1340 — la carte de chaleur elle-même est peinte à la palette ACTIVE : bleu → or à l'atelier, rouge → vert sur le site public.
  it('ACAL1340 — la couleur d’un module peinte sur la carte suit la palette posée au démarrage (atelier ≠ site)', async () => {
    const teinteDuModule = async (palette: 'atelier' | 'site') => {
      choisirPaletteAcces(palette);
      document.body.innerHTML = '';
      const ctx = {
        areas: [], activeAreaId: 'z1', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]], closed: true,
        obstacles: [{ id: 'o1', centerLng: -7.6001, centerLat: 33.5001, lengthM: 1, widthM: 1, heightM: 0.1 }], // loin et bas : plein soleil
        batiments: [], shadeObstructions: [], environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
        centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
        layoutPlan: { grid: { panels: [{ cx: 0, cy: 0 }], kwc: 0.5 } },
      } as unknown as Ctx;
      const teintes: unknown[] = [];
      const ui = createShadingUi(ctx, { map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: (f) => teintes.push(f) });
      await ui.avecCarteDAcces(async () => 'png');
      return (teintes[0] as (i: number) => { r: number; g: number; b: number })(0);
    };
    try {
      const atelier = await teinteDuModule('atelier');
      const site = await teinteDuModule('site');
      // L'accès réel du module est le même sous les deux palettes : on le retrouve sur la rampe atelier, puis on exige la rampe du site au même accès.
      const proche = (c: { r: number; g: number; b: number }, d: { r: number; g: number; b: number }) => Math.abs(c.r - d.r) + Math.abs(c.g - d.g) + Math.abs(c.b - d.b) < 1e-6;
      const acces = Array.from({ length: 1001 }, (_, i) => i / 1000).find((a) => proche(couleurAccesActive(a, 'atelier'), atelier));
      expect(acces, 'la couleur peinte à l’atelier est un point de la rampe atelier').toBeDefined();
      expect(proche(site, solarAccessColorRGB(acces!)), 'sur le site public : la rampe rouge → vert au même accès').toBe(true);
      expect(proche(atelier, site)).toBe(false);
    } finally { choisirPaletteAcces('site'); }
  });

  // ACAL726 — la vraie carte (ici `applyHeatmap`) est ÉTEINTE après la capture : le dernier appel est `null`. Mutant : `setHeatmap(on)` → `setHeatmap(true)`.
  it('ACAL726 — après la capture, la carte de chaleur est remise éteinte (applyHeatmap(null)), à chaque capture', async () => {
    document.body.innerHTML = '';
    const ctx = {
      areas: [], activeAreaId: 'z1', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]], closed: true,
      obstacles: [{ id: 'o1', centerLng: -7.6001, centerLat: 33.5001, lengthM: 1, widthM: 1, heightM: 1 }],
      batiments: [], shadeObstructions: [], environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: [{ cx: 0, cy: 0 }], kwc: 0.5 } },
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const teintes: unknown[] = [];
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: (f) => teintes.push(f) });
    expect(await ui.avecCarteDAcces(async () => 'png')).toBe('png');
    expect(typeof teintes[0]).toBe('function'); // allumée pendant la capture
    expect(teintes.at(-1)).toBeNull(); // éteinte ensuite
    teintes.length = 0; expect(await ui.avecCarteDAcces(async () => 'png2')).toBe('png2');
    expect(typeof teintes[0]).toBe('function');
    expect(teintes.at(-1)).toBeNull();
  });
});

// ACAL1515 — la teinte de CHAQUE module est la couleur de la légende pour SA valeur d'accès : ce que `setHeatmap(true)`
// passe à `applyHeatmap` rend, pour une cellule à l'ombre et une cellule au soleil, la couleur de leur propre accès.
describe('ACAL1515 — buildHeatmapColorFn : une couleur par module, celle de la légende pour sa valeur', () => {
  it('le module à accès faible et le module à accès fort reçoivent chacun la couleur de leur valeur', async () => {
    document.body.innerHTML = '';
    const LAT = 33.5;
    const ctx = {
      // ACAL2143 — le pan porte la cheminée (hors du pan elle ombrerait aussi, sans rien retirer) ; panneaux et accès inchangés.
      areas: [], activeAreaId: 'z1', vertices: [[-7.60002, 33.49995], [-7.5999, 33.49995], [-7.5999, 33.5001], [-7.60002, 33.5001]], closed: true,
      // Cheminée 3 × 3 m, 5 m de haut, 3 m au sud du premier module (cf. CAL95 ci-dessus).
      obstacles: [{ id: 'o1', centerLng: -7.6, centerLat: LAT - 3 / 111320, lengthM: 3, widthM: 3, heightM: 5 }],
      batiments: [], shadeObstructions: [], environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
      centroid: [-7.6, LAT], centroidLat: LAT, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: [{ cx: 0, cy: 0 }, { cx: 40, cy: 0 }], kwc: 1 } },
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const teintes: Array<((i: number) => { r: number; g: number; b: number }) | null> = [];
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: (f) => teintes.push(f as never) });
    await ui.avecCarteDAcces(async () => 'png');
    const fn = teintes[0];
    expect(typeof fn).toBe('function');
    // Les valeurs d'accès sont celles du calcul, jamais un nombre choisi à la main.
    const acces = heatmapAccessValues(LAT, [{
      x: 0, y: -3, effHeightM: 5, halfWidthM: Math.hypot(3, 3) / 2,
      footprint: [[-1.5, -4.5], [1.5, -4.5], [1.5, -1.5], [-1.5, -1.5]],
    }], fallbackPerKwc(), [{ cx: 0, cy: 0 }, { cx: 40, cy: 0 }], null);
    expect(acces[0]).toBeLessThan(acces[1]);
    const [ombre, soleil] = [fn!(0)!, fn!(1)!];
    expect([ombre.r, ombre.g, ombre.b]).not.toEqual([soleil.r, soleil.g, soleil.b]);
    expect(soleil).toEqual(couleurAccesActive(acces[1]));
    for (const k of ['r', 'g', 'b'] as const) expect(ombre[k]).toBeCloseTo(couleurAccesActive(acces[0])[k], 0);
    // R26-4 — la pose est RECONSTRUITE (cellules dans l'autre ordre, puis un seul module) : la table suit les cellules ACTUELLES.
    (ctx as unknown as { layoutPlan: unknown }).layoutPlan = { grid: { panels: [{ cx: 40, cy: 0 }, { cx: 0, cy: 0 }], kwc: 1 } };
    expect(fn!(0), 'R26-4 — le module au soleil prend SA couleur, pas celle de la cellule d’avant (table figée)').toEqual(soleil);
    expect(fn!(1), 'R26-4 — le module à l’ombre prend la sienne').toEqual(ombre);
    (ctx as unknown as { layoutPlan: unknown }).layoutPlan = { grid: { panels: [{ cx: 0, cy: 0 }], kwc: 0.5 } };
    // ACAL1984 — hors table : jamais un accès 1 fabriqué, ni le verre nu (sombre) : la teinte neutre « ombrage non calculé ».
    expect(fn!(1), 'R26-4 / ACAL1984 — hors table : la teinte neutre nommée').toEqual(TEINTE_OMBRAGE_NON_CALCULE);
    expect(fn!(1)).not.toEqual(couleurAccesActive(1));
    expect(fn!(1)).not.toEqual(couleurAccesActive(0));
  });
});

// ACAL1621 — l'image déposée porte son bandeau de légende : mêmes couleurs et mêmes mots que la légende de l'écran.
describe('ACAL1621 — composition de l’image de la carte de chaleur', () => {
  it('dessine l’image puis un bandeau dont les couleurs et les libellés sont ceux de la légende de l’écran', () => {
    const textes: string[] = [];
    const arrets: [number, string][] = [];
    const dessins: unknown[] = [];
    const toile: Toile2d = {
      fillStyle: '', font: '', textAlign: '', textBaseline: '',
      fillRect: () => {}, fillText: (t) => { textes.push(t); }, drawImage: (img) => { dessins.push(img); },
      createLinearGradient: () => ({ addColorStop: (o, c) => { arrets.push([o, c]); } }),
    };
    const image = { carte: true };
    const total = composerAvecLegende(toile, image, 1200, 800, 'mars');

    expect(dessins).toEqual([image]);
    expect(total).toBe(800 + hauteurBandeauLegende(1200));
    expect(total).toBeGreaterThan(800);
    const ecran = document.createElement('div');
    ecran.innerHTML = htmlLegendeAcces('mars');
    const libellesEcran = Array.from(ecran.querySelectorAll('span')).map((s) => s.textContent);
    expect(libellesEcran.length).toBe(2);
    libellesEcran.forEach((l) => expect(textes).toContain(l));
    expect(textes).toContain('Période évaluée : mars');
    const degradeEcran = (ecran.firstElementChild as HTMLElement).style.background.replace(/ /g, '');
    arrets.forEach(([, couleur]) => expect(degradeEcran).toContain(couleur));
    expect(arrets.map(([o]) => o)).toEqual([0, 0.5, 1]);
  });
});

// ACAL729 — l'info-bulle d'un module : accès annuel et chaîne en tête, jamais une valeur inventée.
describe('ACAL729 — tête d’info-bulle d’un module', () => {
  it('accès 0,82 + chaîne 2 ⇒ « Chaîne 2 · Accès solaire 82 % (année entière) · »', () => {
    expect(teteInfoBulleModule(0.82, 'chaîne 2')).toBe('Chaîne 2 · Accès solaire 82 % (année entière) · '); // Lot 69 — majuscule initiale
  });
  it('sans table servie : pas de chaîne ; sans accès calculé : aucune valeur', () => {
    expect(teteInfoBulleModule(0.82, null)).toBe('Accès solaire 82 % (année entière) · ');
    expect(teteInfoBulleModule(null, 'chaîne 2')).toBe('Chaîne 2 · ');
    expect(teteInfoBulleModule(null, null)).toBe('');
  });
  it('libellé d’affectation : seulement pour un module AFFECTÉ, et buildAffectationColoring le garde', () => {
    expect(libelleModuleAffecte({ module: 'a#1', chaine: 2, mppt: 1 }, 'chaine')).toBe('chaîne 2');
    expect(libelleModuleAffecte({ module: 'a#2', chaine: null, mppt: null }, 'chaine')).toBeNull();
    const c = buildAffectationColoring([{ module: 'a#1', chaine: 2, mppt: 1 }, { module: 'a#2', chaine: null, mppt: null }], 'chaine');
    expect([...c.labelByModule.entries()]).toEqual([['a#1', 'chaîne 2']]);
  });
});

// ACAL1947 — l'info-bulle d'un module lit la MÊME clé de pan que la coloration par chaîne (`clePanAffectation`,
// ACAL1516 : l'ID du pan) : un pan « Zone 1 » d'identifiant `z1` affiche sa chaîne. Mutant : `label || id` ⇒ rien.
describe('ACAL1947 — info-bulle d’un module d’un pan au libellé ≠ identifiant', () => {
  it('pan « Zone 1 » (id z1), module z1#1 en chaîne 2 ⇒ l’info-bulle dit « chaîne 2 »', () => {
    document.body.innerHTML = '';
    const zone = { id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]], closed: true,
      // Un obstacle à hauteur saisie : une source d'ombrage, sans quoi l'info-bulle dit « non renseigné ».
      obstacles: [{ id: 'o1', centerLng: -7.6001, centerLat: 33.5001, lengthM: 1, widthM: 1, heightM: 1 }],
      batiments: [], shadeObstructions: [], environment: [], activeArea: () => zone, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: [{ cx: 0, cy: 0 }], kwc: 0.5 } }, activePanelCellIndex: [0],
      affectationColoration: buildAffectationColoring([{ module: 'z1#1', chaine: 2, mppt: 1 }], 'chaine'),
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    expect(ui.moduleShadeTooltip(0)).toContain('Chaîne 2');
  });

  // ACAL1641 — sans aucune obstruction saisie, la chaîne du module se dit quand même (pas de sortie précoce).
  it('aucune obstruction saisie, module z1#1 en chaîne 2 ⇒ l’info-bulle dit « chaîne 2 »', () => {
    document.body.innerHTML = '';
    const zone = { id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]], closed: true,
      obstacles: [], batiments: [], shadeObstructions: [], environment: [], activeArea: () => zone, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: [{ cx: 0, cy: 0 }], kwc: 0.5 } }, activePanelCellIndex: [0],
      affectationColoration: buildAffectationColoring([{ module: 'z1#1', chaine: 2, mppt: 1 }], 'chaine'),
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    const t = ui.moduleShadeTooltip(0);
    expect(t).toContain('Chaîne 2');
    expect(t).toContain('non renseigné');
    expect(t).not.toContain('Accès solaire'); // ACAL729 — sans source d'ombrage, aucun chiffre d'accès inventé
  });

  // R3 (visuel lot 7) — le module porte n = 2236 au document : la ligne servie est `z1#2236`, pas `z1#1`.
  it('module numéroté 2236 au document, ligne servie z1#2236 en chaîne 3 ⇒ l’info-bulle dit « chaîne 3 »', () => {
    document.body.innerHTML = '';
    registreAtelier.absorberDocument({ zones: [{ id: 'z1', geometry: { panels: [{ cx: 0, cy: 0, n: 2236 }] } }] });
    const zone = { id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]], closed: true,
      obstacles: [{ id: 'o1', centerLng: -7.6001, centerLat: 33.5001, lengthM: 1, widthM: 1, heightM: 1 }],
      batiments: [], shadeObstructions: [], environment: [], activeArea: () => zone, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: [{ cx: 0, cy: 0 }], kwc: 0.5 } }, activePanelCellIndex: [0],
      affectationColoration: buildAffectationColoring([{ module: 'z1#2236', chaine: 3, mppt: 1 }], 'chaine'),
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    try {
      expect(ui.moduleShadeTooltip(0)).toContain('Chaîne 3');
    } finally {
      registreAtelier.oublier();
    }
  });

  // ACAL1299 / ACAL729 (R60, S2) — même cause que la coloration : au rechargement le dossier est reposé sur la lattice
  // pavée de neuf, les centres rendus sont à quelques centimètres des centres stockés ; l'info-bulle de ces modules ne disait
  // pas leur chaîne. Un seul correctif (`identifiantsModulesParCellule`) sert la coloration et l'info-bulle.
  it('centres rendus décalés de quelques centimètres des centres stockés ⇒ l’info-bulle du module décalé dit « chaîne 2 »', () => {
    document.body.innerHTML = '';
    registreAtelier.absorberDocument({ zones: [{ id: 'z1', geometry: { panels: [{ cx: 0, cy: 0, n: 1 }, { cx: 2.404, cy: 0, n: 2 }] } }] });
    const rendus = [{ cx: 0, cy: 0 }, { cx: 2.384, cy: 0 }];
    poserEtiquettesNumeros({ three: THREE, racine: new THREE.Group(), panId: 'z1', modules: rendus, matrices: [], zoom: null });
    const zone = { id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]], closed: true,
      obstacles: [], batiments: [], shadeObstructions: [], environment: [], activeArea: () => zone, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: rendus, kwc: 1 } }, activePanelCellIndex: [0, 1],
      affectationColoration: buildAffectationColoring([{ module: 'z1#1', chaine: 1, mppt: 1 }, { module: 'z1#2', chaine: 2, mppt: 1 }], 'chaine'),
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    try {
      expect(ui.moduleShadeTooltip(0)).toContain('Chaîne 1');
      expect(ui.moduleShadeTooltip(1)).toContain('Chaîne 2');
    } finally {
      registreAtelier.oublier();
    }
  });
});

// ACAL548 — le champ « Accès solaire minimal (%) » : lecture pure, jamais corrigée en silence.
describe('ACAL548 — lireSeuilSaisi et origine du seuil', () => {
  it('« 80 » ⇒ 0,8 ; « 80,5 » ⇒ 0,805 ; vide ⇒ retrait de la clé', () => {
    expect(lireSeuilSaisi('80')).toEqual({ ok: true, valeur: 0.8 });
    const r = lireSeuilSaisi('80,5');
    expect(r.ok && r.valeur).toBeCloseTo(0.805, 9);
    expect(lireSeuilSaisi('')).toEqual({ ok: true, valeur: null });
    expect(lireSeuilSaisi('  ')).toEqual({ ok: true, valeur: null });
  });
  it('« abc », « 120 » et « -5 » sont REFUSÉS en nommant la règle, jamais bornés', () => {
    for (const t of ['abc', '120', '-5', '80%']) {
      expect(lireSeuilSaisi(t)).toEqual({ ok: false, erreur: 'Saisissez un nombre entre 0 et 100' });
    }
    expect(lireSeuilSaisi('100')).toEqual({ ok: true, valeur: 1 });
  });
  it('seuil du dossier 80 % et réglage société 60 % ⇒ 80 % prime et le texte dit « de ce dossier »', () => {
    const reglages = { simulation: { seuil_acces_retrait: { valeur: 0.6 } } };
    expect(phraseOrigineSeuil(0.8, reglages)).toBe('valeur de ce dossier : 80 % — réglage de votre société : 60 %');
    expect(phraseOrigineSeuil(undefined, reglages)).toBe('réglage de votre société : 60 %');
    expect(phraseOrigineSeuil(0.8, null)).toBe('valeur de ce dossier : 80 %');
    expect(phraseOrigineSeuil(undefined, null)).toBe('');
    const p = proposeShadedRemoval([0.9, 0.4, 0.9, 0.7, 0.9], 0.72, 0.8);
    const html = htmlProposition(p, 0.8, true, 'nº2, nº4', 'dossier');
    expect(html).toContain('seuil de ce dossier (80 %)');
    expect(html).not.toContain('seuil de votre société');
    expect(htmlProposition(p, 0.8, true, 'nº2, nº4')).toContain('seuil de votre société');
  });
});

// ACAL497 — la ligne de la liste des ombres : une hauteur DÉDUITE se dit « à confirmer ».
describe('ACAL497 — libelleLigneOmbre', () => {
  it('10 m d’ombre, hauteur 10 m : « hauteur estimée … — à confirmer »', () => {
    expect(libelleLigneOmbre(1, 10, 10)).toBe(
      'Ombre 1 : ombre 10,0 m → hauteur estimée ~10,0 m — à confirmer (déduite de l’ombre et du soleil déclaré)');
  });
});

// ACAL1405 — le panneau « Bâtiment » est monté avant l'hydratation : il se relit après elle.
describe('ACAL1405 — bâtiment relu à la réouverture', () => {
  function monterPuisHydrater(appel: 'syncHeightUi' | 'recomputeHorizon') {
    document.body.innerHTML =
      '<div id="rp9-shade-batiment"><input id="rp9-shade-height"><p id="rp9-shade-height-note"></p></div>';
    const zone = { id: 'z1', label: 'Pan', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: [], closed: false, obstacles: [], batiments: [],
      shadeObstructions: [], environment: [], activeArea: () => zone, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    const doc = { buildings: [{ id: 'bat-sans-id', hauteurM: 6, source: 'mesurée au télémètre' }] };
    appliquerHydratationAuCtx(ctx, { documentRelu: doc } as never);
    ui[appel]();
    return ctx;
  }
  const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value;

  it('hydratation d’un document à `buildings` : le champ hauteur et la provenance se relisent', () => {
    const ctx = monterPuisHydrater('syncHeightUi');
    expect(val('rp9-shade-height')).toBe('6,0');
    expect(val('rp11-bat-source')).toBe('mesurée au télémètre');
    expect(document.getElementById('rp9-shade-height-note')?.textContent).toBe('Hauteur saisie : 6,0 m (mesurée au télémètre).');
    expect(ctx.batiments).toMatchObject([{ id: 'bat-sans-id', hauteurM: 6, source: 'mesurée au télémètre' }]); // aucune écriture
  });

  it('la fermeture du pan relu (recomputeHorizon) relit aussi le panneau', () => {
    monterPuisHydrater('recomputeHorizon');
    expect(val('rp11-bat-source')).toBe('mesurée au télémètre');
  });
});

// ACAL1436 — « Heure solaire de l'image » accepte la virgule décimale comme le point.
describe('ACAL1436 — heure solaire « 10,5 »', () => {
  function saisir(texte: string): string {
    document.body.innerHTML = '<input id="rp9-shade-hour"><p id="rp9-shade-hour-value"></p>';
    const ctx = {
      areas: [], activeAreaId: '', vertices: [], closed: false, obstacles: [], batiments: [], shadeObstructions: [],
      environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    const champ = document.getElementById('rp9-shade-hour') as HTMLInputElement;
    champ.value = texte;
    champ.dispatchEvent(new Event('input'));
    return document.getElementById('rp9-shade-hour-value')?.textContent ?? '';
  }

  it('« 10,5 » donne « 10 h 30 » comme « 10.5 » ; « abc » reste refusé par le même message', () => {
    expect(saisir('10.5')).toBe('10 h 30');
    expect(saisir('10,5')).toBe('10 h 30');
    expect(saisir('abc')).toBe('Heure solaire illisible : un nombre entre 0 et 24.');
  });
});

// ACAL1921 (revue) — GARDE du chemin de relecture du seuil, pas une preuve de correctif : sur le boot d'un DOCUMENT,
// `hydrateFromDevis` rend `shadeObstructions` (tableau, vide compris) ⇒ l'entrée du constructeur appelle déjà
// `rafraichirOmbres` (`if (h.shadeObstructions !== undefined)`), et le champ relit le seuil semé par
// `deserializeLayout`. La cause du champ vide observé sur le calepinage 2051 est donc AILLEURS (à rejouer en direct).
describe('ACAL1921 — garde : le boot d’un document relit le seuil d’accès solaire', () => {
  it('document (seuil 98 %, aucune ombre tracée) : l’hydratation porte `shadeObstructions` et le rafraîchissement lit 98', async () => {
    const { semerOptimisationDepuisDocument } = await import('./optimisationDocument');
    const { exempleRoofLayoutV2, ouvrirAtelier } = await import('./harnaisDocument');
    document.body.innerHTML = '<input id="rp9-seuil-acces"><p id="rp9-seuil-acces-erreur"></p><p id="rp9-seuil-acces-note"></p>';
    const ctx = {
      areas: [], activeAreaId: '', vertices: [], closed: false, obstacles: [], batiments: [], shadeObstructions: [],
      environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    try {
      semerOptimisationDepuisDocument({});
      const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
      const champ = document.getElementById('rp9-seuil-acces') as HTMLInputElement;
      expect(champ.value).toBe('');
      const doc = JSON.parse(JSON.stringify(exempleRoofLayoutV2())) as Record<string, unknown>;
      delete doc.shadeObstructions;
      doc.optimisation = { seuilAccesSolaire: 0.98 };
      const { h } = ouvrirAtelier({ id: null, geometrie: { roof_layout: doc as never }, cibleVendue: false });
      expect(h.shadeObstructions).toEqual([]); // défini ⇒ la ligne de l'entrée rafraîchit
      ui.rafraichirOmbres();
      expect(champ.value).toBe('98');
    } finally { semerOptimisationDepuisDocument({}); }
  });

  // ACAL1921 — avant la lecture du document, le champ dit qu'il charge (jamais vide et modifiable) ; relu, la valeur paraît.
  it('avant la lecture du document : « chargement… », désactivé ; document relu : 98, modifiable', async () => {
    const { semerOptimisationDepuisDocument } = await import('./optimisationDocument');
    document.body.innerHTML = '<input id="rp9-seuil-acces"><p id="rp9-seuil-acces-erreur"></p><p id="rp9-seuil-acces-note"></p>';
    const ctx = {
      areas: [], activeAreaId: '', vertices: [], closed: false, obstacles: [], batiments: [], shadeObstructions: [],
      environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    try {
      semerOptimisationDepuisDocument({});
      const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
      const champ = document.getElementById('rp9-seuil-acces') as HTMLInputElement;
      const note = document.getElementById('rp9-seuil-acces-note') as HTMLElement;
      expect([champ.disabled, champ.placeholder, champ.getAttribute('aria-busy'), champ.value]).toEqual([true, 'chargement…', 'true', '']);
      expect(note.textContent).toBe('Lecture du dossier en cours…');
      semerOptimisationDepuisDocument({ optimisation: { seuilAccesSolaire: 0.98 } }); // le document est lu…
      ui.relireSeuil(); // … et l'hydratation le dit, ombres tracées ou non
      expect([champ.disabled, champ.placeholder, champ.hasAttribute('aria-busy'), champ.value]).toEqual([false, '', false, '98']);
      expect(note.textContent).not.toBe('Lecture du dossier en cours…');
    } finally { semerOptimisationDepuisDocument({}); }
  });

  // ACAL1921 — le chemin ENTIER : saisir 98, enregistrer (document : 0,98), rouvrir ⇒ le champ relit 98.
  it('98 saisi puis enregistré : le document porte 0,98 ; rouvert, le champ lit 98', async () => {
    const { semerOptimisationDepuisDocument, ecrireOptimisationDansDocument } = await import('./optimisationDocument');
    const html = '<input id="rp9-seuil-acces"><p id="rp9-seuil-acces-erreur"></p><p id="rp9-seuil-acces-note"></p>';
    const monter = () => {
      document.body.innerHTML = html;
      const ctx = {
        areas: [], activeAreaId: '', vertices: [], closed: false, obstacles: [], batiments: [], shadeObstructions: [],
        environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
      } as unknown as Ctx;
      const map = new Proxy({}, { get: () => () => undefined }) as never;
      const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
      return { ui, champ: document.getElementById('rp9-seuil-acces') as HTMLInputElement };
    };
    try {
      semerOptimisationDepuisDocument({});
      const { champ } = monter();
      champ.value = '98';
      champ.dispatchEvent(new Event('change'));
      const document1: Record<string, unknown> = {};
      ecrireOptimisationDansDocument(document1);
      expect((document1.optimisation as { seuilAccesSolaire: number }).seuilAccesSolaire).toBe(0.98);
      semerOptimisationDepuisDocument({}); // l'atelier est fermé
      semerOptimisationDepuisDocument(document1); // … puis rouvert sur le document enregistré
      const rouvert = monter();
      rouvert.ui.rafraichirOmbres();
      expect(rouvert.champ.value).toBe('98');
    } finally { semerOptimisationDepuisDocument({}); }
  });
});

// ACAL504 — la hauteur du bâtiment saisie SANS provenance est refusée sous le champ ET dans la barre d'état.
describe('ACAL504 — refus d’une hauteur sans provenance', () => {
  function monter() {
    document.body.innerHTML =
      '<div id="rp9-shade-batiment"><input id="rp9-shade-height"><p id="rp9-shade-height-note"></p></div>';
    const zone = { id: 'z1', label: 'Pan', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: [], closed: false, obstacles: [], batiments: [],
      shadeObstructions: [], activeArea: () => zone, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const statuts: string[] = [];
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    createShadingUi(ctx, { map, setStatus: (m) => statuts.push(m), recalcDisplays: () => {}, applyHeatmap: () => {} });
    return { ctx, statuts };
  }

  it('6 m sans provenance : rien enregistré, message sous le champ et en barre d’état, focus sur la provenance', () => {
    const { ctx, statuts } = monter();
    const h = document.getElementById('rp9-shade-height') as HTMLInputElement;
    h.value = '6';
    h.dispatchEvent(new Event('change', { bubbles: true }));
    expect(document.getElementById('rp11-bat-erreur')?.textContent).toContain('Provenance obligatoire');
    expect(statuts).toContain('Hauteur non enregistrée — champ « Provenance de la hauteur » à renseigner.');
    expect(document.activeElement?.id).toBe('rp11-bat-source');
    expect(ctx.batiments.some((b) => (b as { hauteurM?: number }).hauteurM === 6)).toBe(false);
  });

  it('6 m + « mesurée au télémètre » : la hauteur est rangée avec sa source', () => {
    const { ctx } = monter();
    const src = document.getElementById('rp11-bat-source') as HTMLInputElement;
    src.value = 'mesurée au télémètre';
    const h = document.getElementById('rp9-shade-height') as HTMLInputElement;
    h.value = '6';
    h.dispatchEvent(new Event('change', { bubbles: true }));
    expect(document.getElementById('rp11-bat-erreur')?.textContent).toBe('');
    expect(hauteurToitPourOmbrageM(ctx.batiments, null)).toBe(6);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ACAL1407 + ACAL1501 (D-ACAL-83, fondateur 23/11/2026) — l'ombre proche se mesure sur les
// panneaux POSÉS (moyenne de leurs matrices), et sans panneau sur une grille du pan. Avant :
// au seul centroïde — une cheminée posée au centre donnait −72 % quelle que soit sa hauteur.
// ═══════════════════════════════════════════════════════════════════════════════
describe('ACAL1407 + ACAL1501 — ombre proche mesurée sur les panneaux posés', () => {
  const LAT = 33.5;
  const CENTRE: [number, number] = [-7.6, LAT];
  const M_PAR_DEG = (Math.PI / 180) * 6378137; // rayon WGS84 de lib/geo.ts
  const COS = Math.cos((LAT * Math.PI) / 180);
  const versLngLat = (x: number, y: number): [number, number] => [CENTRE[0] + x / (M_PAR_DEG * COS), CENTRE[1] + y / M_PAR_DEG];
  // Toit plat 10 × 7 m centré sur le centroïde ; cheminée 1 × 1 m de 3 m.
  const RING = [versLngLat(-5, -3.5), versLngLat(5, -3.5), versLngLat(5, 3.5), versLngLat(-5, 3.5)];
  function cheminee(x: number, y: number) {
    const [lng, lat] = versLngLat(x, y);
    return { id: 'ch-1', centerLng: lng, centerLat: lat, lengthM: 1, widthM: 1, heightM: 3, type: 'cheminee' };
  }
  function ctxPan(obstacle: ReturnType<typeof cheminee>): Ctx {
    const zone = { id: 'z1', label: 'Pan', vertices: RING, obstacles: [obstacle], buildingId: null };
    return {
      areas: [zone], activeAreaId: 'z1', vertices: RING, closed: true, obstacles: [obstacle], batiments: [],
      roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true,
      layoutPlan: null, layoutOptimalCount: 0, shadeObstructions: [], environment: [], shadeFactors: null,
      shadeAnnualFactor: 1, prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN,
      centroid: CENTRE, centroidLat: LAT, activeArea: () => zone, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
  }
  const rangee = (y: number) => [-3, -1.5, 0, 1.5, 3].map((x) => ({ x, y }));
  const perte = (m: number[][] | null) => 1 - annualShadeFactor(fallbackPerKwc(), m, LAT);
  // Oracle INDÉPENDANT : la moyenne, case par case, des matrices évaluées à chaque panneau.
  function moyenneDesPanneaux(ctx: Ctx, points: { x: number; y: number }[]): number[][] {
    const enu: ShadeObstructionENU[] = ctx.obstacles.map((o) => {
      const x = (o.centerLng - CENTRE[0]) * M_PAR_DEG * COS;
      const y = (o.centerLat - CENTRE[1]) * M_PAR_DEG;
      return { x, y, effHeightM: o.heightM as number, halfWidthM: Math.hypot(o.lengthM, o.widthM) / 2,
        footprint: [[x - 0.5, y - 0.5], [x + 0.5, y - 0.5], [x + 0.5, y + 0.5], [x - 0.5, y + 0.5]] };
    });
    const mats = points.map((p) => hourlyShadeFactors(LAT, enu, p.x, p.y));
    return mats[0].map((row, m) => row.map((_v, h) => mats.reduce((s, mat) => s + mat[m][h], 0) / mats.length));
  }
  // La matrice enregistrée est arrondie au millième ; ACAL500 : les heures partielles le rendent visible.
  const egales = (a: number[][] | null, b: number[][]) => a!.forEach((row, m) => row.forEach((v, h) => expect(Math.abs(v - b[m][h])).toBeLessThanOrEqual(5e-4 + 1e-9)));

  it('cheminée au centre, panneaux posés ailleurs (rangée 3 m au sud) : perte proche de 0, plus les −72 % du centroïde', () => {
    const ctx = ctxPan(cheminee(0, 0));
    const calcul = matriceOmbrageDesSources(ctx, 6, rangee(-3));
    expect(perte(calcul.factors)).toBeLessThan(0.02);
    egales(calcul.factors, moyenneDesPanneaux(ctx, rangee(-3)));
  });

  it('cheminée 1 m au sud de la rangée : les panneaux posés perdent, et la matrice est leur moyenne', () => {
    const ctx = ctxPan(cheminee(0, 0.5));
    const calcul = matriceOmbrageDesSources(ctx, 6, rangee(1.5));
    egales(calcul.factors, moyenneDesPanneaux(ctx, rangee(1.5)));
    expect(perte(calcul.factors)).toBeGreaterThan(0.005);
    expect(perte(calcul.factors)).toBeLessThan(0.5);
  });

  it('pan sans panneau : une grille du pan (empreinte de la cheminée exclue), jamais le seul centroïde', () => {
    const ctx = ctxPan(cheminee(0, 0));
    const grille = matriceOmbrageDesSources(ctx, 6, []);
    expect(matriceOmbrageDesSources(ctx, 6)).toEqual(grille);
    expect(perte(grille.factors)).toBeGreaterThan(0);
    expect(perte(grille.factors)).toBeLessThan(0.2);
  });

  it('ACAL1501 — un document rouvert avec obstacle haut rend le même facteur annuel que la session de pose', () => {
    const avant = ctxPan(cheminee(0, 0.5));
    const session = matriceOmbrageDesSources(avant, 6, rangee(1.5)).factors;
    avant.shadeFactors = session;
    const facteurSession = annualShadeFactor(fallbackPerKwc(), session, LAT);
    const doc = serializeLayout(avant);
    const apres = ctxPan(cheminee(0, 0.5));
    appliquerHydratationAuCtx(apres, hydrateFromDevis({ id: 7, geometrie: { roof_layout: doc }, cibleVendue: false }));
    expect(apres.shadeAnnualFactor).toBeCloseTo(facteurSession, 9);
    expect(apres.shadeAnnualFactor).toBeLessThan(1); // l'obstacle haut garde son ombre
    expect(apres.shadeAnnualFactor).toBeGreaterThan(0.5); // jamais la saturation du centroïde (≈ 0,28)
  });

  // ACAL1501 (orchestrateur 15/12/2026) — « le facteur d'ombrage suit le rendement PVGIS quand il arrive » : l'ombrage est pesé
  // au repli (aucun rendement encore), puis la réponse de /api/roof-production arrive par la fenêtre de production, branchée
  // comme dans `roof-tool-pro11.ts`. Rendement d'hiver (nov.–fév. ×4) : la cheminée pèse autrement que sur la forme du repli.
  it('ACAL1501 — le rendement PVGIS arrive après l’ombrage : le facteur annuel et la perte affichée sont repondérés par lui', async () => {
    document.body.innerHTML = '<p id="rp9-shade-note"></p><div id="rp9-prod-window"></div>';
    const ctx = ctxPan(cheminee(0, 0.5));
    Object.assign(ctx, { layoutPlan: { grid: { panels: rangee(1.5).map((p) => ({ cx: p.x, cy: p.y })) } }, layoutOptimalCount: 5, opts: {},
      prodScope: 'year', prodMonth: 0, prodDay: null, prodToken: 0, prodPlaneKey: '', prodScaled: null, prodSpecificDate: null });
    let dessins = 0;
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => { dessins++; }, applyHeatmap: () => {},
    });
    ui.recomputeShading();
    const auRepli = ctx.shadeAnnualFactor;
    expect(auRepli).toBeCloseTo(annualShadeFactor(fallbackPerKwc(), ctx.shadeFactors, LAT), 12);
    const r = fallbackPerKwc();
    const k = (m: number) => ([0, 1, 10, 11].includes(m) ? 4 : 1);
    const pvgis = { ok: true, source: 'pvgis', placedKwc: 1, annualKwh: r.monthlyKwh.reduce((s, v, m) => s + v * k(m), 0), monthlyKwh: r.monthlyKwh.map((v, m) => v * k(m)),
      typicalDayByMonth: r.typicalDayByMonth.map((j, m) => j.map((v) => v * k(m))), dailyKwhByMonth: r.dailyKwhByMonth.map((v, m) => v * k(m)) };
    const attendu = annualShadeFactor({ ...pvgis, source: 'pvgis' }, ctx.shadeFactors, LAT);
    expect(Math.abs(attendu - auRepli)).toBeGreaterThan(0.005); // la scène distingue bien les deux pondérations
    const fetchAvant = globalThis.fetch;
    globalThis.fetch = (async () => ({ json: async () => pvgis })) as unknown as typeof fetch;
    try {
      const pw = createProdWindow(ctx, { prodWindowEl: document.getElementById('rp9-prod-window') } as ProdWindowDom, {
        graphs: new Proxy({}, { get: () => () => '' }) as never, renderConsumption: () => {}, renderLayoutPanel: () => {},
        snapshotActiveAreaResult: () => {}, renderAreasPanel: () => {}, rendementArrive: () => ui.suivreRendement(),
      } as ProdWindowDeps);
      const dessinsAvant = dessins;
      pw.updateProductionWindow({ lat: LAT, lon: CENTRE[0], tiltDeg: 10, aspect: 0, mountingplace: 'free', panels: 5, target: 0 });
      await new Promise((ok) => setTimeout(ok, 0));
      expect(ctx.prodPerKwc?.source).toBe('pvgis');
      expect(ctx.shadeAnnualFactor).toBeCloseTo(attendu, 9); // avant : resté au repli
      expect(document.getElementById('rp9-shade-note')?.textContent).toContain(textePerteOmbrage(attendu)!);
      expect(dessins).toBeGreaterThan(dessinsAvant); // la pastille et la carte sont redessinées
      const dessinsApres = dessins;
      ui.suivreRendement(); // même rendement : rien ne change, aucun redessin (pas de boucle)
      expect(dessins).toBe(dessinsApres);
    } finally {
      globalThis.fetch = fetchAvant;
    }
  });

  // ACAL2031 — figé SANS `opts.chiffrage` (site public ; l'aperçu `/preview/toiture-3d-pro-11` est retiré du build,
  // ACAL332) : la moyenne sur les panneaux POSÉS (D-ACAL-83) n'est pas réservée à l'ERP.
  it('sans chiffrage : l’ombrage recalculé est la moyenne des panneaux posés, pas la grille du pan', () => {
    const ctx = ctxPan(cheminee(0, 0.5));
    expect((ctx as unknown as { opts?: { chiffrage?: unknown } }).opts?.chiffrage).toBeUndefined();
    Object.assign(ctx, { layoutPlan: { grid: { panels: rangee(1.5).map((p) => ({ cx: p.x, cy: p.y })) } }, layoutOptimalCount: 5 });
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
    });
    ui.recomputeShading();
    expect(ctx.shadeFactors).toEqual(matriceOmbrageDesSources(ctx, 6, rangee(1.5)).factors);
    expect(ctx.shadeFactors).not.toEqual(matriceOmbrageDesSources(ctx, 6).factors);
  });

  it('« Effacer les ombres » recalcule sur les sources restantes : la cheminée garde son ombre', () => {
    const ctx = ctxPan(cheminee(0, 0));
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
    });
    ctx.shadeObstructions.push({ id: 's1', base: versLngLat(0, -30), tip: versLngLat(0, 10), heightM: 30, halfWidthM: 6 });
    ui.reset();
    expect(ctx.shadeObstructions).toHaveLength(0);
    expect(ctx.shadeFactors).toEqual(matriceOmbrageDesSources(ctx, 6).factors);
    expect(ctx.shadeAnnualFactor).toBeLessThan(1);
  });

  // ACAL717 — la courbe « direct perdu » de la vraie `createShadingUi` : expert seulement, rien tracé sans source d'ombre,
  // recalculée au mois de la date choisie.
  it('ACAL717 — courbe « direct perdu » : masquée hors expert, « aucune ombre saisie » sans source, tracée puis recalculée au changement de saison', () => {
    document.body.innerHTML = '<div id="rp9-sun-controls"></div>';
    const ctx = ctxPan(cheminee(0, 0.5));
    Object.assign(ctx, { layoutPlan: { grid: { panels: rangee(4).map((p) => ({ cx: p.x, cy: p.y })), kwc: 2.5 } }, layoutOptimalCount: 5, sunDay: 355 });
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
    });
    const hote = () => document.getElementById('rp9-direct-perdu') as HTMLElement;
    document.body.dataset.modeExpert = '0';
    ui.refreshHeatmap();
    expect(hote().hidden, 'niveau guidé : la courbe est cachée').toBe(true);
    expect(hote().innerHTML).toBe('');

    document.body.dataset.modeExpert = '1';
    ui.refreshHeatmap();
    expect(hote().hidden).toBe(false);
    expect(hote().querySelector('svg polyline'), 'une source d’ombre : la courbe est tracée').not.toBeNull();
    const hiver = hote().textContent;
    expect(hiver).toContain('décembre');
    ctx.sunDay = 172; // saison d'été : la courbe est recalculée pour juin
    ui.refreshHeatmap();
    expect(hote().textContent).toContain('juin');
    expect(hote().textContent).not.toBe(hiver);

    ctx.obstacles.length = 0;
    ctx.shadeObstructions.length = 0;
    ui.refreshHeatmap();
    expect(hote().textContent).toBe('Direct perdu : aucune ombre saisie.');
    expect(hote().querySelector('polyline')).toBeNull();
    delete document.body.dataset.modeExpert;
  });

  // ACAL1620 — T2-F2-RESU-b-006 : le calepinage rouvert (obstacle 3 × 3 × 8 m, accès enregistré, AUCUNE ombre tracée) disait
  // « non renseigné — aucune obstruction n'a été saisie » jusqu'à ce qu'on retouche la hauteur. Ordre réel d'un boot :
  // l'UI d'ombrage naît d'abord (rien à ombrer), puis le document est relu, le pan et sa pose arrivent, l'écran se redessine.
  it('ACAL1620 — document rouvert avec obstacle 3×3×8 m et sans shadeObstructions : l’accès est chiffré sans geste', () => {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const grand = { ...cheminee(0, 0.5), lengthM: 3, widthM: 3, heightM: 8 };
    const avant = ctxPan(grand);
    avant.shadeFactors = matriceOmbrageDesSources(avant, 6, rangee(4)).factors;
    const doc = serializeLayout(avant);
    delete (doc as { shadeObstructions?: unknown }).shadeObstructions; // document d'avant ACAL27 : aucune ombre tracée

    const ctx = ctxPan(grand);
    ctx.obstacles.length = 0; // le pan n'est pas encore rechargé
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
    });
    const bloc = document.getElementById('rp9-solar-access')!;
    expect(bloc.textContent).toContain('non renseigné'); // l'état de naissance, avant la relecture

    appliquerHydratationAuCtx(ctx, hydrateFromDevis({ id: 9, geometrie: { roof_layout: doc }, cibleVendue: false }));
    ctx.obstacles.push(grand); // le pan relu pose ses obstacles
    Object.assign(ctx, { layoutPlan: { grid: { panels: rangee(4).map((p) => ({ cx: p.x, cy: p.y })), kwc: 2.5 } }, layoutOptimalCount: 5 });
    ui.refreshHeatmap(); // ce que l'écran appelle après chaque re-rendu des panneaux (recalcDisplays)

    const attendu = ui.solarAccess()!;
    expect(attendu).not.toBeNull();
    expect(attendu.average).toBeLessThan(1);
    expect(bloc.textContent).not.toContain('non renseigné');
    expect(bloc.textContent).toContain(`${(attendu.average * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`);
    expect(ui.moduleShadeTooltip(0)).toContain('Accès solaire');
  });

  // Lot 73 (d) — toit à deux pans : deux obstructions saisies sur le pan 1, le pan 2 actif n'en a aucune. L'écran disait
  // « aucune obstruction n'a été saisie » ; il dit qu'il y en a ailleurs et qu'elles n'entrent pas dans le calcul de ce pan.
  it('Lot 73 (d) — obstructions sur un autre pan : la phrase les compte et ne prétend pas qu’aucune n’a été saisie', () => {
    const monter = (ctx: Ctx) => {
      document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div><div id="rp9-shade-hours"></div></div>';
      const ui = createShadingUi(ctx, {
        map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
      });
      ui.refreshHeatmap();
      return [document.getElementById('rp9-solar-access')!.textContent, document.getElementById('rp9-shade-hours')!.textContent, ui.moduleShadeTooltip(0) ?? ''];
    };
    const ctx = ctxPan(cheminee(0, 0.5));
    ctx.areas[0].obstacles.push({ ...cheminee(2, 1), id: 'lt-1', type: 'lanterneau' } as never);
    const pan2 = { id: 'z2', label: 'Pan 2', vertices: RING, obstacles: [], buildingId: null };
    Object.assign(ctx, { areas: [...ctx.areas, pan2], activeAreaId: 'z2', obstacles: [], activeArea: () => pan2 });
    for (const texte of monter(ctx)) {
      expect(texte).toContain('aucune obstruction sur ce pan ; 2 sur le reste du toit');
      expect(texte).not.toContain('aucune obstruction n’a été saisie');
    }
    // Aucun obstacle nulle part : la phrase d'origine reste.
    const vide = ctxPan(cheminee(0, 0.5));
    Object.assign(vide, { areas: [{ ...vide.areas[0], obstacles: [] }], obstacles: [] });
    for (const texte of monter(vide)) expect(texte).toContain('aucune obstruction n’a été saisie');
  });

  // ACAL1532 — l'écran Panneaux lit ces deux clés de `#rp9-solar-access` (jamais le texte) : le nom de l'obstacle (`data-ombre-de`)
  // et, SANS seuil réglé, la perte annuelle tirée de `shadeAnnualFactor` (`data-ombre-perte`) — aucun seuil inventé.
  function rouvert(seuil: number | null, avecBouton: boolean) {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const grand = { ...cheminee(0, 0.5), lengthM: 3, widthM: 3, heightM: 8 };
    const ctx = ctxPan(grand);
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
      ...(avecBouton ? { removePanels: () => 0 } : {}),
    });
    poserChoixOptimisation(seuil == null ? null : { seuilAccesSolaire: seuil });
    // Deux modules au sud de la cheminée (dégagés), trois juste au nord (dans son ombre) : une proposition de retrait existe.
    const poses = [...rangee(-3).slice(0, 2), ...rangee(1.5).slice(1, 4)];
    Object.assign(ctx, { layoutPlan: { grid: { panels: poses.map((p) => ({ cx: p.x, cy: p.y })), kwc: 2.5 } }, layoutOptimalCount: 5 });
    ui.recomputeShading();
    return { ctx, ui, bloc: document.getElementById('rp9-solar-access')! };
  }

  it('ACAL1532 — seuil 95 % du dossier : la proposition de retrait et le nom « de la cheminée » sont publiés à l’ouverture', () => {
    try {
      const { bloc } = rouvert(0.95, true);
      expect(bloc.querySelector('#rp9-solar-access-apply')).not.toBeNull();
      expect(bloc.dataset.ombreDe).toBe('de la cheminée');
      expect(bloc.dataset.ombrePerte).toBeUndefined(); // un seuil est réglé : l'alerte parle de panneaux, pas de perte
    } finally { poserChoixOptimisation(null); }
  });

  // ACAL2051 — avec un seuil : la part de production que portent les modules retirés (Σ accès retirés ÷ Σ accès de tous),
  // la saison et l'heure où leur ombre pèse le plus (matrice `hourlyShadeFactors`) sont publiées, jamais estimées.
  it('ACAL2051 — seuil réglé : data-ombre-retrait = Σ accès des modules sous le seuil ÷ Σ accès de tous ; saison et heure publiées', () => {
    try {
      const { ui, bloc } = rouvert(0.95, true);
      const parModule = ui.solarAccess()!.perModule; // la lecture que l'écran propose de retirer
      const total = parModule.reduce((a, b) => a + b, 0);
      const retire = parModule.filter((v) => v < 0.95).reduce((a, b) => a + b, 0);
      expect(retire).toBeGreaterThan(0);
      expect(bloc.dataset.ombreRetrait).toBe(String(Math.round((retire / total) * 100)));
      expect(['hiver', 'mi-saison', 'été']).toContain(bloc.dataset.ombreSaison);
      const heure = Number(bloc.dataset.ombreHeure);
      expect(Number.isInteger(heure) && heure >= 6 && heure <= 18).toBe(true); // le jour : jamais une cellule de nuit
    } finally { poserChoixOptimisation(null); }
  });

  // ACAL2051 (correction) — la matrice d'ombrage est en heure SOLAIRE ; l'heure publiée est une heure d'HORLOGE, qui dépend de
  // la longitude du site : le même toit déplacé de 30° vers l'est voit la même ombre 2 h plus tôt à l'horloge.
  it('ACAL2051 — l’heure publiée suit la longitude du site (heure légale, pas l’index solaire de la matrice)', () => {
    try {
      const { ctx, ui, bloc } = rouvert(0.95, true);
      const ouest = Number(bloc.dataset.ombreHeure);
      const decale = (p: [number, number]): [number, number] => [p[0] + 30, p[1]];
      const zone = ctx.areas[0] as unknown as { vertices: [number, number][] };
      zone.vertices = zone.vertices.map(decale);
      Object.assign(ctx, { vertices: zone.vertices, centroid: decale(ctx.centroid as [number, number]) });
      for (const o of ctx.obstacles as unknown as { centerLng: number }[]) o.centerLng += 30;
      ui.recomputeShading();
      expect(bloc.dataset.ombreSaison).toBeDefined(); // la même ombre, la même saison
      expect(ouest - Number(bloc.dataset.ombreHeure)).toBe(2);
    } finally { poserChoixOptimisation(null); }
  });

  it('ACAL2051 — sans seuil réglé : aucune clé de perte du retrait (rien d’estimé)', () => {
    try {
      const { bloc } = rouvert(null, true);
      expect(bloc.dataset.ombreRetrait).toBeUndefined();
      expect(bloc.dataset.ombreSaison).toBeUndefined();
      expect(bloc.dataset.ombreHeure).toBeUndefined();
    } finally { poserChoixOptimisation(null); }
  });

  it('ACAL2051 — momentOmbreLePlusLourd : la cellule où l’énergie privée est la plus grande ; aucune cellule masquée ⇒ null', () => {
    const libre = Array.from({ length: 12 }, () => new Array<number>(24).fill(1));
    const jour = Array.from({ length: 12 }, () => new Array<number>(24).fill(1));
    const prod = Array.from({ length: 12 }, () => new Array<number>(24).fill(1));
    expect(momentOmbreLePlusLourd([libre], prod)).toBeNull();
    const m1 = jour.map((r) => [...r]); m1[0][8] = 0.5; m1[11][10] = 0.5; // janvier 8 h et décembre 10 h masqués à moitié
    prod[11][10] = 3; // …mais décembre 10 h porte plus de production
    expect(momentOmbreLePlusLourd([m1], prod)).toEqual({ monthIndex: 11, hour: 10 });
    expect(momentOmbreLePlusLourd([m1], Array.from({ length: 12 }, () => new Array<number>(24).fill(0)))).toBeNull(); // pas de production : rien
  });

  it('ACAL2051 — saisonDuMois : la table du serveur (hiver déc.–fév., été juin–août, mi-saison sinon)', () => {
    expect([0, 1, 11].map(saisonDuMois)).toEqual(['hiver', 'hiver', 'hiver']);
    expect([5, 6, 7].map(saisonDuMois)).toEqual(['été', 'été', 'été']);
    expect([2, 3, 4, 8, 9, 10].map(saisonDuMois)).toEqual(Array(6).fill('mi-saison'));
  });

  it('ACAL2051 — heureLegaleDuMoment : milieu de la cellule solaire, longitude, équation du temps et heure civile du Maroc', () => {
    // Casablanca (7,59° O), mi-janvier : midi solaire ≈ 12 h 40 en UTC+0 (30 min de longitude + 9 min d'équation du temps).
    const apresDecret = new Date(Date.UTC(2026, 11, 15)); // heure GMT définitive (decalageMarocH = 0)
    expect(heureLegaleDuMoment(0, 9, 33.57, -7.59, apresDecret)).toBe(10); // cellule 9 h–10 h solaire ≈ 10 h 10 à l'horloge
    expect(heureLegaleDuMoment(0, 12, 33.57, -7.59, apresDecret)).toBe(13);
    // Avant le décret, hors ramadan (UTC+1) : une heure de plus.
    expect(heureLegaleDuMoment(0, 9, 33.57, -7.59, new Date(Date.UTC(2026, 5, 1)))).toBe(11);
    expect(heureLegaleDuMoment(0, 9, 33.57, Number.NaN, apresDecret)).toBeNull(); // sans longitude : rien d'estimé
  });


  it('ACAL1296 — la phrase « retirer les N module(s) » que l’écran lit par regex porte le nombre de modules proposés', () => {
    try {
      const { bloc } = rouvert(0.95, true);
      // Même motif que frontend/.../etapes/panneaux/constructeur.js::lireOmbre.
      const m = /retirer les (\d+) module/.exec(bloc.textContent ?? '');
      expect(m).not.toBeNull();
      const n = Number(m![1]);
      expect(n).toBeGreaterThan(0);
      // N = le nombre de modules visés listés (« Modules visés : nº3, nº4, nº5 »).
      const vises = /Modules visés : ([^.]*)\./.exec(bloc.textContent ?? '')![1].split(',');
      expect(vises).toHaveLength(n);
    } finally { poserChoixOptimisation(null); }
  });

  it('ACAL1532 — sans seuil réglé : la perte annuelle publiée est celle de shadeAnnualFactor, arrondie, jamais un seuil', () => {
    try {
      const { ctx, bloc } = rouvert(null, true);
      expect(ctx.shadeAnnualFactor).toBeLessThan(1);
      expect(bloc.dataset.ombrePerte).toBe(String(Math.round((1 - ctx.shadeAnnualFactor) * 100)));
      expect(bloc.dataset.ombreDe).toBe('de la cheminée');
      expect(bloc.querySelector('#rp9-solar-access-apply')).toBeNull();
    } finally { poserChoixOptimisation(null); }
  });

  // ACAL1532 (chemin d'ouverture) — l'ordre réel d'un boot, SANS geste ni recomputeShading : l'UI naît vide, le document est
  // relu (matrice enregistrée), le pan pose sa cheminée et la pose est rejouée, puis `applyDevisHydration` appelle
  // `refreshHeatmap` (roof-tool-pro11.ts, ACAL1620). L'écran Panneaux lit alors `data-ombre-de` et, sans seuil, `data-ombre-perte`.
  function ouvertSansGeste(seuil: number | null) {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const grand = { ...cheminee(0, 0.5), lengthM: 3, widthM: 3, heightM: 8 };
    const poses = [...rangee(-3).slice(0, 2), ...rangee(1.5).slice(1, 4)];
    const avant = ctxPan(grand);
    avant.shadeFactors = matriceOmbrageDesSources(avant, 6, poses).factors;
    poserChoixOptimisation(seuil == null ? null : { seuilAccesSolaire: seuil }); // le seuil est ENREGISTRÉ dans le dossier
    const doc = serializeLayout(avant);
    poserChoixOptimisation(null); // …et l'atelier rouvert ne le tient que de la relecture
    const ctx = ctxPan(grand);
    ctx.obstacles.length = 0; // le pan n'est pas encore relu
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
      removePanels: () => 0,
    });
    appliquerHydratationAuCtx(ctx, hydrateFromDevis({ id: 9, geometrie: { roof_layout: doc }, cibleVendue: false }));
    ctx.obstacles.push(grand);
    Object.assign(ctx, { layoutPlan: { grid: { panels: poses.map((p) => ({ cx: p.x, cy: p.y })), kwc: 2.5 } }, layoutOptimalCount: 5 });
    const bloc = document.getElementById('rp9-solar-access')!;
    expect(bloc.dataset.ombreDe).toBeUndefined(); // rien avant la fin du boot
    ui.refreshHeatmap();
    return { ctx, bloc };
  }

  it('ACAL1532 — ouverture sans geste, seuil 95 % du dossier : « retirer les N modules » et « de la cheminée » sont publiés', () => {
    try {
      const { bloc } = ouvertSansGeste(0.95);
      expect(bloc.querySelector('#rp9-solar-access-apply')).not.toBeNull();
      expect(bloc.textContent).toMatch(/retirer les \d+ module/);
      expect(bloc.dataset.ombreDe).toBe('de la cheminée');
    } finally { poserChoixOptimisation(null); }
  });

  it('ACAL1532 — ouverture sans geste ni seuil : la perte annuelle publiée vient de shadeAnnualFactor, aucun seuil inventé', () => {
    try {
      const { ctx, bloc } = ouvertSansGeste(null);
      expect(ctx.shadeAnnualFactor).toBeLessThan(1);
      expect(bloc.dataset.ombrePerte).toBe(String(Math.round((1 - ctx.shadeAnnualFactor) * 100)));
      expect(bloc.dataset.ombreDe).toBe('de la cheminée');
      expect(bloc.querySelector('#rp9-solar-access-apply')).toBeNull();
    } finally { poserChoixOptimisation(null); }
  });

  it('ACAL1532 (revue) — deux obstacles hauts dont une VMC qui n’ombre aucun module signalé : seule la cheminée est nommée', () => {
    try {
      document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
      const grand = { ...cheminee(0, 0.5), lengthM: 3, widthM: 3, heightM: 8 };
      const vmc = { ...cheminee(-4.8, -3.4), id: 'vmc-1', type: 'ventilation', lengthM: 0.2, widthM: 0.2, heightM: 0.3 };
      const ctx = ctxPan(grand);
      ctx.obstacles.push(vmc);
      const ui = createShadingUi(ctx, {
        map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
        removePanels: () => 0,
      });
      poserChoixOptimisation({ seuilAccesSolaire: 0.95 });
      const poses = [...rangee(-3).slice(0, 2), ...rangee(1.5).slice(1, 4)];
      Object.assign(ctx, { layoutPlan: { grid: { panels: poses.map((p) => ({ cx: p.x, cy: p.y })), kwc: 2.5 } }, layoutOptimalCount: 5 });
      ui.recomputeShading();
      const bloc = document.getElementById('rp9-solar-access')!;
      expect(bloc.dataset.ombreDe).toBe('de la cheminée');
    } finally { poserChoixOptimisation(null); }
  });

  // Lot 20 — la carte « Accès solaire » disait « moyenne du pan 98,7 % sur 13 module(s) » pour un pan qui porte 6 panneaux :
  // elle comptait TOUT le pavage candidat (`layoutPlan.grid.panels`), pas les modules POSÉS que l'API sert (`geometrieZoneActive`).
  it('Lot 20 — 6 posés sur 13 candidats : le compte et la moyenne portent sur les 6 posés, ceux que l’API sert', () => {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const grand = { ...cheminee(0, 0.5), lengthM: 3, widthM: 3, heightM: 8 };
    const ctx = ctxPan(grand);
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
    });
    // 13 cellules candidates : 5 au nord (dans l'ombre), 5 au sud (dégagées), 3 plus loin au nord.
    const candidats = [...rangee(1.5), ...rangee(-3), ...rangee(3).slice(0, 3)];
    expect(candidats).toHaveLength(13);
    // 6 posées : les 5 du sud + 1 du nord (non contiguës dans le pavage).
    const posees = [5, 6, 7, 8, 9, 0];
    Object.assign(ctx, {
      layoutPlan: { grid: { panels: candidats.map((p) => ({ cx: p.x, cy: p.y })), kwc: 6.5 } },
      layoutState: { cells: candidats.map(() => ({})), occupied: new Set(posees) },
      layoutOptimalCount: 13,
    });
    ui.recomputeShading();
    const servis = ui.solarAccessAnnuel(posees.map((i) => ({ x: candidats[i].x, y: candidats[i].y })))!;
    const tous = ui.solarAccessAnnuel(candidats.map((p) => ({ x: p.x, y: p.y })))!;
    expect(servis.count).toBe(6);
    expect(servis.average).not.toBeCloseTo(tous.average, 3); // sinon le test ne prouverait rien
    const bloc = document.getElementById('rp9-solar-access')!;
    const pct = (v: number) => `${(v * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
    expect(bloc.textContent).toContain('sur 6 module(s)');
    expect(bloc.textContent).not.toContain('sur 13 module(s)');
    expect(bloc.textContent).toContain(`moyenne du pan ${pct(servis.average)}`);
    expect(ui.solarAccess()!.count).toBe(6);
  });

  // Lot 20 — après « Retirer ces modules », la carte restait sur l'ancien texte (mêmes modules, bouton actif) alors que
  // l'en-tête disait le nouveau nombre : la carte doit se recalculer sur l'état APRÈS retrait.
  function carteAvecDixModules(redessinEnPanne: { actif: boolean }, vides: number[] = []) {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const grand = { ...cheminee(0, 0.5), lengthM: 3, widthM: 3, heightM: 8 };
    const ctx = ctxPan(grand);
    (ctx as unknown as { opts: unknown }).opts = { chiffrage: {} }; // l'atelier ERP : une pose tenue existe
    const candidats = [...rangee(1.5), ...rangee(-3)];
    const occupe = () => (ctx as unknown as { layoutState: { occupied: Set<number> } }).layoutState.occupied;
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, applyHeatmap: () => {},
      // Comme l'écran : le redessin re-résout (rendu optimiseur : plan neuf, pose remise à zéro), puis la pose tenue est remise.
      recalcDisplays: () => {
        if (redessinEnPanne.actif) throw new Error('redessin en panne');
        ctx.layoutPlan = { ...ctx.layoutPlan } as never;
        ctx.layoutState = null;
        ctx.layoutOptimalCount = 10;
      },
      renderPoseTenue: () => {},
      removePanels: (indices) => {
        const cibles = indices.filter((i) => occupe().has(i));
        for (const i of cibles) occupe().delete(i);
        return cibles.length;
      },
    });
    poserChoixOptimisation({ seuilAccesSolaire: 0.95 });
    Object.assign(ctx, {
      layoutPlan: { grid: { panels: candidats.map((p) => ({ cx: p.x, cy: p.y })), kwc: 5 } },
      layoutState: { cells: candidats.map((p) => ({ cx: p.x, cy: p.y })), occupied: new Set(candidats.map((_, i) => i).filter((i) => !vides.includes(i))) },
      layoutOptimalCount: 10 - vides.length,
    });
    ui.recomputeShading();
    return { ui, bloc: document.getElementById('rp9-solar-access')!, occupe };
  }

  it('Lot 20 — après « Retirer ces modules », la carte se recalcule : plus les modules retirés, plus la même proposition', () => {
    try {
      const { bloc, occupe } = carteAvecDixModules({ actif: false });
      const avant = bloc.textContent!;
      expect(avant).toContain('sur 10 module(s)');
      bloc.querySelector<HTMLElement>('#rp9-solar-access-apply')!.click();
      expect(occupe().size).toBeLessThan(10);
      expect(bloc.textContent).toContain(`sur ${occupe().size} module(s)`);
      expect(bloc.textContent).not.toContain('sur 10 module(s)');
      expect(bloc.querySelector('#rp9-solar-access-apply')).toBeNull(); // plus rien d'ombragé sous le seuil à proposer
    } finally { poserChoixOptimisation(null); }
  });

  it('Lot 21 — avec des cellules vides, « Retirer nº… » nomme les modules réellement retirés (rang posé)', () => {
    try {
      const vides = [0, 2];
      const { bloc, occupe } = carteAvecDixModules({ actif: false }, vides);
      const posesAvant = [...occupe()].sort((a, b) => a - b);
      expect(posesAvant.length).toBe(8);
      const texte = bloc.textContent!;
      const nomme = (texte.match(/nº(\d+)/g) ?? []).map((m) => Number(m.slice(2)));
      expect(nomme.length).toBeGreaterThan(0);
      bloc.querySelector<HTMLElement>('#rp9-solar-access-apply')!.click();
      const retires = posesAvant.filter((c) => !occupe().has(c)).map((c) => posesAvant.indexOf(c) + 1);
      expect(nomme).toEqual(retires);
    } finally { poserChoixOptimisation(null); }
  });

  it('Lot 20 — un redessin qui échoue après le retrait ne laisse pas la carte sur l’ancien texte', () => {
    const panne = { actif: false };
    const ignorer = (e: ErrorEvent) => e.preventDefault();
    window.addEventListener('error', ignorer);
    try {
      const { bloc, occupe } = carteAvecDixModules(panne);
      panne.actif = true;
      bloc.querySelector<HTMLElement>('#rp9-solar-access-apply')!.click();
      expect(occupe().size).toBeLessThan(10);
      expect(bloc.textContent).toContain(`sur ${occupe().size} module(s)`);
      expect(bloc.textContent).not.toContain('sur 10 module(s)');
    } finally { window.removeEventListener('error', ignorer); poserChoixOptimisation(null); }
  });

  it('Lot 20 — un redessin après une retouche de la pose (même plan, autres modules posés) relit la carte', () => {
    try {
      const { ui, bloc, occupe } = carteAvecDixModules({ actif: false });
      expect(bloc.textContent).toContain('sur 10 module(s)');
      for (const i of [0, 1, 2]) occupe().delete(i); // retrait à la main / annulation : le plan, lui, ne change pas
      ui.refreshHeatmap();
      expect(bloc.textContent).toContain('sur 7 module(s)');
    } finally { poserChoixOptimisation(null); }
  });

  // Lot 21 — en placement LIBRE la proposition s'affichait sans bouton et sans explication. Les modules n'ont pas de cellule :
  // le retrait vise l'IDENTITÉ du module posé (son centre), relue au clic — jamais un rang périmé.
  function carteEnPlacementLibre() {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const grand = { ...cheminee(0, 0.5), lengthM: 3, widthM: 3, heightM: 8 };
    const ctx = ctxPan(grand);
    const poses = [...rangee(-3), ...rangee(1.5)];
    const libres = () => (ctx as unknown as { freeState: { panels: { cx: number; cy: number }[] } }).freeState.panels;
    const appels: number[][] = [];
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
      // Comme l'éditeur en placement libre : retire les panneaux posés aux rangs demandés, jamais le pan entier.
      removePanels: (rangs) => {
        appels.push([...rangs]);
        const cibles = new Set(rangs.filter((i) => i >= 0 && i < libres().length));
        if (!cibles.size || cibles.size >= libres().length) return 0;
        const reste = libres().filter((_, i) => !cibles.has(i));
        (ctx as unknown as { freeState: { panels: unknown[] } }).freeState.panels = reste;
        return cibles.size;
      },
    });
    poserChoixOptimisation({ seuilAccesSolaire: 0.95 });
    Object.assign(ctx, {
      freeMode: true,
      freeState: { panels: poses.map((p) => ({ cx: p.x, cy: p.y })) },
      layoutPlan: { grid: { panels: poses.map((p) => ({ cx: p.x, cy: p.y })), kwc: 5 } },
      layoutOptimalCount: poses.length,
    });
    ui.recomputeShading();
    return { ui, ctx, libres, appels, bloc: document.getElementById('rp9-solar-access')! };
  }

  it('Lot 21 — placement libre : la proposition offre « Retirer ces modules » et retire les modules visés par leur identité', () => {
    try {
      const { bloc, libres, appels } = carteEnPlacementLibre();
      const avant = libres().length;
      const bouton = bloc.querySelector<HTMLElement>('#rp9-solar-access-apply');
      expect(bouton).not.toBeNull();
      expect(bloc.textContent).not.toContain('Retrait non applicable');
      const visibles = bloc.textContent!.match(/Modules visés : ([^.]*)\./)![1].split(', ').length;
      bouton!.click();
      expect(appels).toHaveLength(1);
      expect(libres().length).toBe(avant - visibles);
      expect(bloc.textContent).toContain(`sur ${libres().length} module(s)`); // la carte se relit sur la pose d'après retrait
    } finally { poserChoixOptimisation(null); }
  });

  it('Lot 21 — placement libre : un module déplacé entre l’affichage et le clic n’est jamais retiré à sa place', () => {
    try {
      const { bloc, libres, appels } = carteEnPlacementLibre();
      const avant = libres().map((p) => ({ ...p }));
      for (const p of libres()) { p.cx += 0.37; p.cy += 0.37; } // tous les modules ont bougé, aucun rang ne désigne plus le même
      const bouton = bloc.querySelector<HTMLElement>('#rp9-solar-access-apply');
      expect(bouton).not.toBeNull();
      bouton!.click();
      expect(appels).toEqual([]);
      expect(libres()).toHaveLength(avant.length);
    } finally { poserChoixOptimisation(null); }
  });

  it('ACAL1532 — aucune obstruction : rien n’est publié', () => {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const ctx = ctxPan(cheminee(0, 0));
    ctx.obstacles.length = 0;
    const ui = createShadingUi(ctx, { map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    ui.refreshHeatmap();
    const bloc = document.getElementById('rp9-solar-access')!;
    expect(bloc.dataset.ombreDe).toBeUndefined();
    expect(bloc.dataset.ombrePerte).toBeUndefined();
  });

  // ACAL1620 (C3, persistance) — ouvrir un document n'écrit rien : le rafraîchissement de l'accès ne recalcule ni ne modifie.
  it('ACAL1620 — rien n’est réécrit à l’ouverture : shadeFactors et le document sont identiques avant et après le rafraîchissement', () => {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const grand = { ...cheminee(0, 0.5), lengthM: 3, widthM: 3, heightM: 8 };
    const avant = ctxPan(grand);
    avant.shadeFactors = matriceOmbrageDesSources(avant, 6, rangee(4)).factors;
    const doc = serializeLayout(avant);
    delete (doc as { shadeObstructions?: unknown }).shadeObstructions;
    const ctx = ctxPan(grand);
    ctx.obstacles.length = 0;
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
    });
    appliquerHydratationAuCtx(ctx, hydrateFromDevis({ id: 9, geometrie: { roof_layout: doc }, cibleVendue: false }));
    ctx.obstacles.push(grand);
    Object.assign(ctx, { layoutPlan: { grid: { panels: rangee(4).map((p) => ({ cx: p.x, cy: p.y })), kwc: 2.5 }, pack: { azimuthDeg: 180, origin: [0, 0] }, tiltDeg: 20, family: 'flat', flush: false }, layoutOptimalCount: 5 });

    const facteurs = ctx.shadeFactors;
    const copieFacteurs = JSON.parse(JSON.stringify(facteurs ?? null));
    const docAvant = JSON.parse(JSON.stringify(serializeLayout(ctx)));
    ui.refreshHeatmap();
    expect(document.getElementById('rp9-solar-access')!.textContent).not.toContain('non renseigné'); // le rafraîchissement a bien tourné
    expect(ctx.shadeFactors).toBe(facteurs);
    expect(JSON.parse(JSON.stringify(ctx.shadeFactors ?? null))).toEqual(copieFacteurs);
    expect(JSON.parse(JSON.stringify(serializeLayout(ctx)))).toEqual(docAvant);
  });
});

// R72 D1 — le refus d'une ombre nomme le champ réellement manquant, un à la fois.
describe('R72 D1 — refus d’une ombre : le champ qui manque est nommé', () => {
  const RING: [number, number][] = [[-7.6, 33.5], [-7.599, 33.5], [-7.599, 33.501], [-7.6, 33.501]];
  function monter() {
    document.body.innerHTML = '<button id="rp9-shade-add"></button><input id="rp9-shade-hour"><p id="rp9-shade-hour-value"></p>';
    const ctx = {
      areas: [], activeAreaId: '', vertices: RING, closed: true, obstacles: [], batiments: [], shadeObstructions: [],
      environment: [], centroid: [-7.5995, 33.5005], centroidLat: 33.5005, activeArea: () => null, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const statuts: string[] = [];
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: (m) => statuts.push(m), recalcDisplays: () => {}, applyHeatmap: () => {} });
    (document.getElementById('rp9-shade-add') as HTMLButtonElement).click();
    const heure = (v: string) => {
      const h = document.getElementById('rp9-shade-hour') as HTMLInputElement;
      h.value = v;
      h.dispatchEvent(new Event('input'));
    };
    const cliquer = () => { statuts.length = 0; ui.handleMapClick([-7.5995, 33.5005]); return statuts[statuts.length - 1] ?? ''; };
    return { heure, cliquer };
  }

  it('date tapée sans source : le refus nomme la SOURCE, pas « date et heure »', () => {
    const { heure, cliquer } = monter();
    heure('10');
    poserImageCapture(null);
    noterSaisieRefusee('2025-03-21', '');
    const motif = cliquer();
    expect(motif).toContain('source de la date');
    expect(motif).not.toContain('date et l’heure');
  });

  it('rien de tapé : « date » ; date et source valides sans heure : « heure »', () => {
    const { heure, cliquer } = monter();
    heure('10');
    poserImageCapture(null);
    expect(cliquer()).toContain('Renseignez la date de la photo');
    heure('');
    poserImageCapture({ date: '2025-03-21', source: 'page du fournisseur' });
    const motif = cliquer();
    expect(motif).toContain('heure solaire');
    expect(motif).not.toContain('date');
    poserImageCapture(null);
  });

  it('source tapée sans date : le refus nomme la DATE ; date illisible : le motif du champ', () => {
    const { heure, cliquer } = monter();
    heure('10');
    poserImageCapture(null);
    noterSaisieRefusee('', 'page du fournisseur');
    expect(cliquer()).toContain('Renseignez la date de la photo');
    poserImageCapture(null);
    noterSaisieRefusee('hier', 'page du fournisseur');
    expect(cliquer()).toContain('Date de la photo illisible');
    poserImageCapture(null);
  });
});

// ACAL496 — C2 : l'écran joue le soleil de la prise de vue (date + heure solaire), jamais un 45° fixe.
describe('ACAL496 — hauteur déduite et ligne « soleil à X° » jouées par l’écran', () => {
  const LAT = 33.5005;
  const RING: [number, number][] = [[-7.6, 33.5], [-7.599, 33.5], [-7.599, 33.501], [-7.6, 33.501]];
  const M_PAR_DEG = (Math.PI / 180) * 6378137;
  it('ACAL496 — date 21/03 + 10,5 h : hauteur = ombre × tan(élévation du soleil) et la ligne le dit', () => {
    document.body.innerHTML = '<button id="rp9-shade-add"></button><input id="rp9-shade-hour"><p id="rp9-shade-hour-value"></p>';
    const ctx = {
      areas: [], activeAreaId: '', vertices: RING, closed: true, obstacles: [], batiments: [], shadeObstructions: [],
      environment: [], centroid: [-7.5995, LAT], centroidLat: LAT, activeArea: () => null, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const statuts: string[] = [];
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: (m) => statuts.push(m), recalcDisplays: () => {}, applyHeatmap: () => {} });
    poserImageCapture({ date: '2025-03-21', source: 'page du fournisseur' });
    const h = document.getElementById('rp9-shade-hour') as HTMLInputElement;
    h.value = '10.5';
    h.dispatchEvent(new Event('input'));
    (document.getElementById('rp9-shade-add') as HTMLButtonElement).click();
    const pied: [number, number] = [-7.5995, 33.5003];
    ui.handleMapClick(pied);
    ui.handleMapClick([pied[0], pied[1] + 10 / M_PAR_DEG]);
    poserImageCapture(null);
    const elev = sunDirection(LAT, 80, 10.5).elevationDeg;
    expect(Math.abs(elev - 45)).toBeGreaterThan(3);
    expect(ctx.shadeObstructions).toHaveLength(1);
    expect(ctx.shadeObstructions[0].heightM).toBeCloseTo(10 * Math.tan((elev * Math.PI) / 180), 1);
    // La hauteur stockée est relue par `recomputeHeights` : c'est le message publié qui porte la valeur calculée au clic.
    const attendue = (10 * Math.tan((elev * Math.PI) / 180)).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    expect(statuts[statuts.length - 1]).toContain(`hauteur estimée ~${attendue} m`);
    const ligne = declarationSoleilPriseDeVue(LAT, '2025-03-21', 10.5);
    expect(ligne.ok).toBe(true);
    expect(statuts[statuts.length - 1]).toContain(ligne.ok ? ligne.ligne : '');
    expect(statuts[statuts.length - 1]).toMatch(/soleil à \d+,\d° le 21\/03 à 10,5 h solaire/);
  });
});

// R72 D11 — la note d'ombrage ne renvoie à « l'hypothèse affichée ci-dessus » que si elle l'est.
describe('R72 D11 — note d’ombrage : renvoi à l’hypothèse de prise de vue', () => {
  const RING: [number, number][] = [[-7.6, 33.5], [-7.5998, 33.5], [-7.5998, 33.5002], [-7.6, 33.5002]];
  const ombre = { id: 'shade-1', base: [-7.5999, 33.49985] as [number, number], tip: [-7.5999, 33.50045] as [number, number], heightM: 40, halfWidthM: 6 };
  function note(hypothese: boolean): string {
    document.body.innerHTML = '<input id="rp9-shade-hour"><p id="rp9-shade-hour-value"></p><p id="rp9-shade-note"></p>';
    const zone = { id: 'z1', label: 'Pan', vertices: RING, obstacles: [], roofType: 'flat' as const, pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, result: null, renderPlan: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: RING, closed: true, obstacles: [], roofType: 'flat', pitchDeg: 10,
      facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, layoutPlan: null, layoutOptimalCount: 0,
      shadeObstructions: [{ ...ombre }], environment: [], batiments: [], shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null,
      sunDay: Number.NaN, sunHour: Number.NaN, centroid: [-7.5999, 33.5001], centroidLat: 33.5001,
      activeArea: () => zone, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    if (hypothese) {
      poserImageCapture({ date: '2025-12-21', source: 'page du fournisseur' });
      const h = document.getElementById('rp9-shade-hour') as HTMLInputElement;
      h.value = '12';
      h.dispatchEvent(new Event('input'));
    } else {
      poserImageCapture(null);
      ui.recomputeShading();
    }
    poserImageCapture(null);
    return document.getElementById('rp9-shade-note')?.textContent ?? '';
  }

  it('sans date ni heure à l’écran : la perte est dite, aucun renvoi à une hypothèse', () => {
    const texte = note(false);
    expect(texte).toMatch(/perte : (\d+|moins de 1) % de la production annuelle/);
    expect(texte).not.toContain('ci-dessus');
  });

  it('date et heure saisies : le renvoi reste', () => {
    expect(note(true)).toContain('Hypothèse de prise de vue affichée ci-dessus — pas une mesure.');
  });
});

// Lot 22 — « Effacer les ombres » : tout ce qui montre l'ombre se relit (bloc d'accès solaire, lecture par module) et le
// message « Obstacle ajouté » de l'ombre effacée ne reste pas affiché. Avant : `reset` et le bouton ne relisaient rien.
describe('Lot 22 — « Effacer les ombres » relit l’accès solaire et la lecture par module', () => {
  const LAT = 33.5;
  const CENTRE: [number, number] = [-7.6, LAT];
  const M_PAR_DEG = (Math.PI / 180) * 6378137;
  const COS = Math.cos((LAT * Math.PI) / 180);
  const versLngLat = (x: number, y: number): [number, number] => [CENTRE[0] + x / (M_PAR_DEG * COS), CENTRE[1] + y / M_PAR_DEG];
  const RING = [versLngLat(-5, -3.5), versLngLat(5, -3.5), versLngLat(5, 3.5), versLngLat(-5, 3.5)];

  function ombrageParModuleAvecIndices(indices: number[]): string {
    document.body.innerHTML = '<button id="rp9-shade-add"></button><button id="rp9-shade-clear"></button>'
      + '<input id="rp9-shade-hour"><p id="rp9-shade-hour-value"></p><p id="rp9-status"></p>'
      + '<div id="parent"><div id="rp9-solar-access"></div><div id="rp9-shade-hours"></div></div>';
    const zone = { id: 'z1', label: 'Pan', vertices: RING, obstacles: [], buildingId: null };
    const panneaux = [-3, -1.5, 0, 1.5, 3].map((x) => ({ cx: x, cy: 1.5 }));
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: RING, closed: true, obstacles: [], batiments: [],
      roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true,
      layoutPlan: { grid: { panels: panneaux, kwc: 2.5, count: 5 }, pack: {} }, activePanelCellIndex: indices, layoutOptimalCount: 5, shadeObstructions: [], environment: [],
      shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN,
      centroid: CENTRE, centroidLat: LAT, activeArea: () => zone, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    poserImageCapture({ date: '2025-12-21', source: 'page du fournisseur' });
    const heure = document.getElementById('rp9-shade-hour') as HTMLInputElement;
    heure.value = '12';
    heure.dispatchEvent(new Event('input'));
    (document.getElementById('rp9-shade-add') as HTMLButtonElement).click();
    ui.handleMapClick(versLngLat(0, -12));
    ui.handleMapClick(versLngLat(0, 4));
    poserImageCapture(null);
    return document.getElementById('rp9-shade-hours')!.textContent ?? '';
  }


  it('capacité du pavage > 0 mais aucune cellule posée indexée : « non calculé », jamais un compte inventé', () => {
    const texte = ombrageParModuleAvecIndices([]);
    expect(texte).toContain('non calculé');
    expect(texte).not.toMatch(/module\(s\)/);
  });

  it('cellules posées indexées : la lecture compte les POSÉS, pas la capacité', () => {
    const texte = ombrageParModuleAvecIndices([0, 1, 2]);
    expect(texte).not.toContain('non calculé');
    expect(texte).toMatch(/3 module\(s\)|sur 3 couvert/);
  });

  it('une ombre tracée puis effacée : accès et lecture par module « non renseigné », plus de « Obstacle ajouté »', () => {
    document.body.innerHTML = '<button id="rp9-shade-add"></button><button id="rp9-shade-clear"></button>'
      + '<input id="rp9-shade-hour"><p id="rp9-shade-hour-value"></p><p id="rp9-status"></p>'
      + '<div id="parent"><div id="rp9-solar-access"></div><div id="rp9-shade-hours"></div></div>';
    const zone = { id: 'z1', label: 'Pan', vertices: RING, obstacles: [], buildingId: null };
    const panneaux = [-3, -1.5, 0, 1.5, 3].map((x) => ({ cx: x, cy: 1.5 }));
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: RING, closed: true, obstacles: [], batiments: [],
      roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true,
      layoutPlan: { grid: { panels: panneaux, kwc: 2.5 } }, layoutOptimalCount: 5, shadeObstructions: [], environment: [],
      shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN,
      centroid: CENTRE, centroidLat: LAT, activeArea: () => zone, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
    const statut = document.getElementById('rp9-status')!;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const ui = createShadingUi(ctx, {
      map, setStatus: (m) => { statut.textContent = m; }, recalcDisplays: () => {}, applyHeatmap: () => {},
    });
    poserImageCapture({ date: '2025-12-21', source: 'page du fournisseur' });
    const heure = document.getElementById('rp9-shade-hour') as HTMLInputElement;
    heure.value = '12';
    heure.dispatchEvent(new Event('input'));
    (document.getElementById('rp9-shade-add') as HTMLButtonElement).click();
    ui.handleMapClick(versLngLat(0, -12)); // pied de l'obstacle, au sud des modules
    ui.handleMapClick(versLngLat(0, 4)); // bout de son ombre, au nord
    poserImageCapture(null);
    const acces = document.getElementById('rp9-solar-access')!;
    const parModule = document.getElementById('rp9-shade-hours')!;
    expect(ctx.shadeObstructions).toHaveLength(1);
    expect(statut.textContent).toContain('Obstacle ajouté');
    expect(acces.textContent).not.toContain('non renseigné'); // l'ombre est chiffrée avant « Effacer »
    expect(parModule.textContent).not.toContain('non renseigné');

    (document.getElementById('rp9-shade-clear') as HTMLButtonElement).click();

    expect(ctx.shadeObstructions).toHaveLength(0);
    expect(acces.textContent).toContain('Accès solaire : non renseigné');
    expect(parModule.textContent).toContain('Ombrage par module : non renseigné');
    expect(statut.textContent).not.toContain('Obstacle ajouté');
  });

  // ACAL1407 (reprise ; relevé 06/12 : « 9,4 % » dans le verdict, « −6 % » dans la note, sur le même pan) — UNE perte d'ombrage par
  // pan à l'écran : le verdict (mode Expert) et la note de la liste lisent la même fonction (`textePerteOmbrage`) sur le même facteur
  // (`shadeAnnualFactor`, celui qui dérate la production affichée), avec le même arrondi, le même signe et le même libellé.
  describe('ACAL1407 — le verdict et la note disent la même perte d’ombrage', () => {
    const lire = (obstacles: object[], panneaux: { cx: number; cy: number }[]) => {
      document.body.innerHTML = '<button id="rp9-shade-add"></button><button id="rp9-shade-clear"></button><div id="rp9-shade-list"></div>'
        + '<p id="rp9-shade-note"></p><p id="rp9-status"></p><div id="parent"><div id="rp9-solar-access"></div><div id="rp9-shade-hours"></div></div>';
      document.body.dataset.modeExpert = '1'; // le verdict n'est montré qu'en Expert
      const zone = { id: 'z1', label: 'Pan', vertices: RING, obstacles, buildingId: null };
      const ctx = {
        areas: [zone], activeAreaId: 'z1', vertices: RING, closed: true, obstacles, batiments: [],
        roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true,
        layoutPlan: { grid: { panels: panneaux, kwc: 0.5 * panneaux.length } }, layoutOptimalCount: panneaux.length, shadeObstructions: [], environment: [],
        shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN,
        centroid: CENTRE, centroidLat: LAT, activeArea: () => zone, pushWorkshopHistory: () => {},
      } as unknown as Ctx;
      try {
        createShadingUi(ctx, {
          map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
        }).recomputeShading();
        const verdict = document.querySelector('#rp9-solar-access div.mt-1.text-white')?.textContent ?? '';
        const note = document.getElementById('rp9-shade-note')?.textContent ?? '';
        const publie = document.getElementById('rp9-solar-access')?.getAttribute('data-ombre-perte') ?? null;
        return { verdict, note, publie, facteur: ctx.shadeAnnualFactor };
      } finally {
        delete document.body.dataset.modeExpert;
      }
    };
    // Le chiffre (avec son unité) qui suit le mot « perte »/« perdue » ou le signe « − », tel que l'écran l'écrit.
    const chiffre = (t: string) => t.match(/(?:−|perte : )(moins de 1|\d+(?:,\d+)?) %/)?.[1] ?? t.match(/(\d+(?:,\d+)?) % de l’énergie perdue/)?.[1] ?? null;

    it('pan ombragé (cheminée de 3 m devant les modules) : la même perte, au même format, des deux côtés', () => {
      const cheminee = { id: 'ch-1', centerLng: CENTRE[0], centerLat: CENTRE[1], lengthM: 1, widthM: 1, heightM: 3, type: 'cheminee' };
      const r = lire([cheminee], [-3, -1.5, 0, 1.5, 3].map((x) => ({ cx: x, cy: 1.5 })));
      expect(r.facteur).toBeLessThan(1);
      expect(r.verdict).not.toBe('');
      expect(chiffre(r.verdict)).not.toBeNull();
      expect(chiffre(r.verdict)).toBe(chiffre(r.note)); // relevé 06/12 : « 9,4 » contre « 6 »
      const attendu = `perte : ${Math.round((1 - r.facteur) * 100)} % de la production annuelle`;
      expect(r.verdict).toContain(attendu);
      expect(r.note).toContain(attendu);
      expect(r.publie).toBe(String(Math.round((1 - r.facteur) * 100))); // le chiffre publié à l'écran Panneaux, le même
      expect(r.note).not.toContain('aucune heure masquée');
    });

    it('ACAL1407 — ombre de 30 m tracée puis « Effacer les ombres », poteau 8 m Ø 0,3 à 6 m : la perte est celle du seul poteau, la même partout', () => {
      const monter = (avecOmbre: boolean) => {
        document.body.innerHTML = '<button id="rp9-shade-add"></button><button id="rp9-shade-clear"></button><div id="rp9-shade-list"></div>'
          + '<p id="rp9-shade-note"></p><p id="rp9-status"></p><div id="parent"><div id="rp9-solar-access"></div><div id="rp9-shade-hours"></div></div>';
        document.body.dataset.modeExpert = '1';
        const zone = { id: 'z1', label: 'Pan', vertices: RING, obstacles: [], buildingId: null };
        const panneaux = [-3, -1.5, 0, 1.5, 3].flatMap((x) => [-1.5, 1.5].map((y) => ({ cx: x, cy: y })));
        const ctx = {
          areas: [zone], activeAreaId: 'z1', vertices: RING, closed: true, obstacles: [], batiments: [],
          roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true,
          layoutPlan: { grid: { panels: panneaux, kwc: 0.5 * panneaux.length } }, layoutOptimalCount: panneaux.length,
          shadeObstructions: [], environment: [], shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN,
          centroid: CENTRE, centroidLat: LAT, activeArea: () => zone, pushWorkshopHistory: () => {},
        } as unknown as Ctx;
        const ui = createShadingUi(ctx, { map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
        const poteau = withPoleDiameter(withEnvHeight(newEnvironmentObject('env-1', 'poteau', versLngLat(0, -9.5)), 8), 0.3);
        if (avecOmbre) {
          ctx.shadeObstructions.push({ id: 's1', base: versLngLat(0, -30), tip: versLngLat(0, 10), heightM: 30, halfWidthM: 6 });
          ui.recomputeShading();
          expect(1 - ctx.shadeAnnualFactor).toBeGreaterThan(0.02); // l'ombre de 30 m pèse (≈ 2,8 %) avant d'être effacée
          ui.reset();
        }
        ctx.environment!.push(poteau);
        ui.recomputeShading();
        const verdict = document.querySelector('#rp9-solar-access div.mt-1.text-white')?.textContent ?? '';
        const note = document.getElementById('rp9-shade-note')?.textContent ?? '';
        const publie = document.getElementById('rp9-solar-access')?.getAttribute('data-ombre-perte') ?? null;
        return { verdict, note, publie, facteur: ctx.shadeAnnualFactor };
      };
      try {
        const apresEffacer = monter(true);
        const poteauSeul = monter(false);
        expect(1 - apresEffacer.facteur).toBeLessThan(0.05); // quelques %, plus −72 %
        expect(apresEffacer.facteur).toBeCloseTo(poteauSeul.facteur, 9); // celle du seul poteau
        expect(chiffre(apresEffacer.note)).toBe(chiffre(apresEffacer.verdict));
        expect(apresEffacer.note).toBe(poteauSeul.note);
        expect(apresEffacer.publie).toBe(poteauSeul.publie);
        if (apresEffacer.publie !== null) expect(apresEffacer.publie).toBe(String(Math.round((1 - apresEffacer.facteur) * 100))); // accès solaire du pan = même chiffre
      } finally {
        delete document.body.dataset.modeExpert;
      }
    });

    it('pan non ombragé (cheminée au nord, modules au sud) : aucune perte des deux côtés, jamais un chiffre d’un côté seulement', () => {
      const cheminee = { id: 'ch-1', centerLng: versLngLat(0, 3)[0], centerLat: versLngLat(0, 3)[1], lengthM: 0.4, widthM: 0.4, heightM: 0.5, type: 'cheminee' };
      const r = lire([cheminee], [-3, -1.5, 0, 1.5, 3].map((x) => ({ cx: x, cy: -2.5 })));
      expect(r.facteur).toBeCloseTo(1, 9); // au bruit de calcul près (0,999…9)
      expect(r.verdict).not.toBe('');
      expect(chiffre(r.verdict)).toBeNull();
      expect(chiffre(r.note)).toBeNull();
      expect(r.verdict).toContain('aucune perte');
      expect(r.publie).toBeNull();
    });
  });
});

describe('Lot 69 — la matrice 12×24 du DOCUMENT ne suit pas le pan regardé', () => {
  const RING: [number, number][] = [[-7.6, 33.5], [-7.5998, 33.5], [-7.5998, 33.5002], [-7.6, 33.5002]];
  const ombre = { id: 'shade-1', base: [-7.5999, 33.49985] as [number, number], tip: [-7.5999, 33.50005] as [number, number], heightM: 40, halfWidthM: 6 };
  const pleinSoleil = (): number[][] => Array.from({ length: 12 }, () => Array.from({ length: 24 }, () => 1));
  function ctxDeuxPans(): Ctx {
    const pan = (id: string) => ({ id, label: id, vertices: RING, obstacles: [], roofType: 'flat' as const, pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, result: null, renderPlan: null });
    return {
      areas: [pan('z1'), pan('z2')], activeAreaId: 'z1', vertices: RING, obstacles: [], roofType: 'flat', pitchDeg: 10,
      facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, layoutPlan: null, layoutOptimalCount: 0,
      shadeObstructions: [{ ...ombre }], environment: [], shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null,
      sunDay: Number.NaN, sunHour: Number.NaN, centroid: [-7.5999, 33.5001], centroidLat: 33.5001,
    } as unknown as Ctx;
  }

  it('« Voir » un autre pan change la matrice affichée, jamais celle que le document écrit ; un vrai geste la réécrit', () => {
    const ctx = ctxDeuxPans();
    const ombree = matriceOmbrageDesSources(ctx, 6).factors!;
    expect(ombree.flat().some((v) => v < 1)).toBe(true); // sinon le test ne prouve rien
    const vues = new Map<string, string>();
    // Ouverture sur le pan 1 : la matrice du document est celle de ce pan.
    ctx.shadeFactors = ombree;
    suivreMatriceDocument(ctx, vues, 'z1', 'entrees-z1');
    const ecrite = serializeLayout(ctx).shading12x24;
    expect(ecrite).toEqual(serializeShading(ombree));
    // « Voir » le pan 2 : l'écran recalcule pour lui (plein soleil), le document garde la matrice écrite.
    ctx.activeAreaId = 'z2';
    ctx.shadeFactors = pleinSoleil();
    suivreMatriceDocument(ctx, vues, 'z2', 'entrees-z2');
    expect(serializeLayout(ctx).shading12x24).toEqual(ecrite);
    // Même entrée revue (arrivée du rendement, re-sérialisation) : rien ne bouge non plus.
    suivreMatriceDocument(ctx, vues, 'z2', 'entrees-z2');
    expect(serializeLayout(ctx).shading12x24).toEqual(ecrite);
    // Un geste sur le pan 2 (ses entrées changent) : la matrice du document est réécrite pour de bon.
    suivreMatriceDocument(ctx, vues, 'z2', 'entrees-z2-apres-geste');
    expect(serializeLayout(ctx).shading12x24).toEqual(serializeShading(pleinSoleil()));
    // Retour sur le pan 1, entrées inchangées : le document garde sa matrice.
    ctx.activeAreaId = 'z1';
    ctx.shadeFactors = ombree;
    suivreMatriceDocument(ctx, vues, 'z1', 'entrees-z1');
    expect(serializeLayout(ctx).shading12x24).toEqual(serializeShading(pleinSoleil()));
  });

  it('sans matrice du document posée, l\'écriture suit `shadeFactors` comme avant', () => {
    const ctx = ctxDeuxPans();
    ctx.shadeFactors = pleinSoleil();
    expect(serializeLayout(ctx).shading12x24).toEqual(serializeShading(pleinSoleil()));
  });

  it('un document rouvert garde sa matrice enregistrée tant qu\'on ne fait que regarder d\'autres pans', () => {
    const source = ctxDeuxPans();
    source.shadeFactors = matriceOmbrageDesSources(source, 6).factors;
    const doc = serializeLayout(source);
    const h = hydrateFromDevis({ id: 4, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxDeuxPans();
    appliquerHydratationAuCtx(ctx, h);
    ctx.activeAreaId = 'z2';
    ctx.shadeFactors = pleinSoleil(); // l'affichage du pan 2
    const vues = new Map<string, string>([['z1', 'e1']]);
    suivreMatriceDocument(ctx, vues, 'z2', 'e2');
    expect(serializeLayout(ctx).shading12x24).toEqual(doc.shading12x24);
  });

  // Lot 69 (reprise, C2) — Q2 du vérificateur : la matrice écrite par z1 ne survit pas à la suppression de z1.
  const site = (ctx: Ctx) => ({ signature: signatureSiteMatrice(ctx), pans: ctx.areas.map((a) => a.id) });

  it('C2 : le pan qui a écrit la matrice est supprimé → le document ne garde pas sa matrice, il prend celle du pan restant', () => {
    const ctx = ctxDeuxPans();
    const ombree = matriceOmbrageDesSources(ctx, 6).factors!;
    expect(ombree.flat().some((v) => v < 1)).toBe(true);
    const vues = new Map<string, string>();
    ctx.shadeFactors = ombree;
    suivreMatriceDocument(ctx, vues, 'z1', 'e1', site(ctx));
    expect(ctx.matriceDocumentAuteur?.pan).toBe('z1');
    ctx.activeAreaId = 'z2';
    ctx.shadeFactors = pleinSoleil();
    suivreMatriceDocument(ctx, vues, 'z2', 'e2', site(ctx));
    expect(serializeLayout(ctx).shading12x24).toEqual(serializeShading(ombree)); // « Voir » seul : gardée
    // Suppression de z1 : à l'écriture, la matrice de z1 n'est plus celle du document.
    Object.assign(ctx, { areas: ctx.areas.filter((a) => a.id !== 'z1') });
    expect(serializeLayout(ctx).shading12x24).toEqual(serializeShading(pleinSoleil()));
    // Et au prochain recalcul (même entrée de z2), la matrice du document est réécrite par z2.
    expect(matriceDocumentPerimee(ctx, site(ctx))).toBe(true);
    suivreMatriceDocument(ctx, vues, 'z2', 'e2', site(ctx));
    expect(ctx.matriceDocumentAuteur?.pan).toBe('z2');
    expect(ctx.matriceDocument).toEqual(pleinSoleil());
  });

  it('C2 : un horizon changé rend la matrice du document périmée → réécrite au recalcul suivant', () => {
    const ctx = ctxDeuxPans();
    const ombree = matriceOmbrageDesSources(ctx, 6).factors!;
    const vues = new Map<string, string>();
    ctx.shadeFactors = ombree;
    suivreMatriceDocument(ctx, vues, 'z1', 'e1', site(ctx));
    ctx.activeAreaId = 'z2';
    ctx.shadeFactors = pleinSoleil();
    suivreMatriceDocument(ctx, vues, 'z2', 'e2', site(ctx));
    expect(ctx.matriceDocument).toEqual(ombree);
    expect(matriceDocumentPerimee(ctx, site(ctx))).toBe(false);
    (ctx as { horizonProfile?: unknown }).horizonProfile = { azimuthsDeg: [0, 180], elevationsDeg: [5, 12] };
    expect(matriceDocumentPerimee(ctx, site(ctx))).toBe(true);
    suivreMatriceDocument(ctx, vues, 'z2', 'e2', site(ctx));
    expect(ctx.matriceDocument).toEqual(pleinSoleil());
    expect(matriceDocumentPerimee(ctx, site(ctx))).toBe(false); // réancrée : plus de réécriture tant que rien ne change
  });

  it('C2 : une matrice relue d\'un document (auteur inconnu) n\'est jamais déclarée périmée par la seule liste des pans', () => {
    const ctx = ctxDeuxPans();
    ctx.matriceDocument = pleinSoleil();
    ctx.matriceDocumentAuteur = null;
    expect(matriceDocumentPerimee(ctx, { signature: 'x', pans: [] })).toBe(false);
  });
});
