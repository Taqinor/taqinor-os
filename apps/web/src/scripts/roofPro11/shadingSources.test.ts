// @vitest-environment jsdom
// CAL66 + CAL67 — BRANCHEMENT de la hauteur d'obstacle et des objets d'environnement dans
// l'ombrage VIVANT. Jusqu'ici seules les ombres tracées (WJ19) dératant la production ; une
// cheminée à hauteur saisie ou un arbre voisin n'ombraient RIEN. Ce fichier prouve, sans DOM
// ni WebGL, que la source unifiée alimente bien le moteur d'ombrage — et que sans obstruction
// renseignée, rien ne change (non-régression stricte).
import { describe, expect, it } from 'vitest';
import { createShadingUi, heatmapAccessValues } from './shadingUi'; // ACAL1984
import { TEINTE_OMBRAGE_NON_CALCULE, couleurSurPlage, htmlLegendeAcces } from './legendeAcces'; // ACAL1984, ACAL2088
import { choisirPaletteAcces, couleurAccesActive } from '../../lib/shadingEngine'; // ACAL1984, ACAL2088
import type { Ctx } from './context'; // ACAL1984
import { ctxChemineeAuSud } from './harnaisAtelier'; // ACAL2088
import { unifiedShadeEntries } from './shadingUi';
import { newEnvironmentObject, withEnvHeight, withCrownDiameter } from './environment';
import { roofObstacleShadeEntries, withHeight, defaultObstacle, resizedObstacle, type Obstacle } from '../../lib/obstacles';
import { hourlyShadeFactors, pointSolarAccess, type ShadeObstruction } from '../../lib/shadingEngine';
import { fallbackPerKwc } from '../../lib/productionEngine';

const ORIGIN: [number, number] = [-7.6, 33.5];
const LAT = 33.5;
/** 10 m au sud de l'origine, en latitude (≈ 9e-5°). */
const SOUTH_10M: [number, number] = [-7.6, 33.5 - 10 / 111320];
/** 4 m au sud : assez près pour que le cône d'occultation couvre la course du soleil. */
const SOUTH_4M: [number, number] = [-7.6, 33.5 - 4 / 111320];

describe('CAL66 — roofObstacleShadeEntries : la hauteur SAISIE fait l’ombre, rien d’autre', () => {
  it('un obstacle SANS hauteur ne produit aucune obstruction (comportement d’avant CAL66)', () => {
    const o = defaultObstacle('o1', SOUTH_10M);
    expect(roofObstacleShadeEntries([o], ORIGIN)).toEqual([]);
  });

  it('un obstacle AVEC hauteur produit une obstruction à cette hauteur exacte, non réduite du toit', () => {
    const o = withHeight(defaultObstacle('o1', SOUTH_10M), 2.5);
    const entries = roofObstacleShadeEntries([o], ORIGIN);
    expect(entries).toHaveLength(1);
    // L'obstacle est SUR le toit : sa hauteur saisie est déjà au-dessus du plan du champ.
    expect(entries[0].effHeightM).toBe(2.5);
    expect(entries[0].y).toBeLessThan(0); // au sud → y ENU négatif
    // Demi-largeur = demi-diagonale du rectangle saisi (2 × 2 m par défaut).
    expect(entries[0].halfWidthM).toBeCloseTo(Math.hypot(2, 2) / 2, 6);
  });

  it('liste vide / absente → aucune obstruction, jamais une erreur', () => {
    expect(roofObstacleShadeEntries([], ORIGIN)).toEqual([]);
    expect(roofObstacleShadeEntries(null, ORIGIN)).toEqual([]);
    expect(roofObstacleShadeEntries(undefined, ORIGIN)).toEqual([]);
  });
});

describe('CAL66 + CAL67 — unifiedShadeEntries : une seule source pour les trois familles', () => {
  const tracee: ShadeObstruction = {
    id: 's1',
    base: SOUTH_10M,
    tip: [SOUTH_10M[0], SOUTH_10M[1] + 5 / 111320],
    heightM: 9, // 9 m au-dessus du SOL
    halfWidthM: 3,
  };

  it('AUCUNE source renseignée → liste vide (non-régression stricte)', () => {
    expect(unifiedShadeEntries([], [], [], ORIGIN, 6)).toEqual([]);
    expect(unifiedShadeEntries(null, null, null, ORIGIN, 6)).toEqual([]);
  });

  it('les obstacles PLANS et les objets sans hauteur restent invisibles pour l’ombrage', () => {
    const plat = defaultObstacle('o1', SOUTH_10M);
    const arbreSansHauteur = withCrownDiameter(newEnvironmentObject('e1', 'arbre', SOUTH_10M), 4);
    expect(unifiedShadeEntries([], [plat], [arbreSansHauteur], ORIGIN, 6)).toEqual([]);
  });

  it('les trois familles se cumulent, chacune dans SON référentiel', () => {
    const cheminee = withHeight(defaultObstacle('o1', SOUTH_10M), 2); // sur le toit
    const arbre = withEnvHeight(withCrownDiameter(newEnvironmentObject('e1', 'arbre', SOUTH_10M), 4), 10); // au sol
    const entries = unifiedShadeEntries([tracee], [cheminee], [arbre], ORIGIN, 6);
    expect(entries).toHaveLength(3);
    // ombre tracée : 9 m au sol − 6 m de toit = 3 m utiles
    expect(entries[0].effHeightM).toBeCloseTo(3, 6);
    // obstacle de toiture : 2 m, tels quels
    expect(entries[1].effHeightM).toBe(2);
    // arbre : 10 m au sol − 6 m de toit = 4 m utiles
    expect(entries[2].effHeightM).toBeCloseTo(4, 6);
  });

  it('un objet d’environnement entièrement SOUS le toit est écarté (aucune ombre inventée)', () => {
    const buisson = withEnvHeight(withCrownDiameter(newEnvironmentObject('e1', 'arbre', SOUTH_10M), 2), 3);
    expect(unifiedShadeEntries([], [], [buisson], ORIGIN, 6)).toEqual([]);
  });
});

describe('CAL66 + CAL67 — la production et l’accès solaire SUIVENT réellement', () => {
  const prod = fallbackPerKwc();

  it('une cheminée HAUTE au sud masque des heures ; sans elle, la matrice est l’identité', () => {
    const sans = hourlyShadeFactors(LAT, unifiedShadeEntries([], [], [], ORIGIN, 6));
    expect(sans.flat().every((f) => f === 1)).toBe(true);

    const cheminee: Obstacle = withHeight(resizedObstacle(defaultObstacle('o1', SOUTH_4M), 3, 3), 8);
    const avec = hourlyShadeFactors(LAT, unifiedShadeEntries([], [cheminee], [], ORIGIN, 6));
    expect(avec.flat().some((f) => f < 1)).toBe(true);
  });

  it('un arbre voisin au sud dégrade l’accès solaire ; le retirer restaure EXACTEMENT 1', () => {
    const arbre = withEnvHeight(withCrownDiameter(newEnvironmentObject('e1', 'arbre', SOUTH_10M), 6), 14);
    const avec = pointSolarAccess(LAT, unifiedShadeEntries([], [], [arbre], ORIGIN, 6), prod, 0, 0);
    const sans = pointSolarAccess(LAT, unifiedShadeEntries([], [], [], ORIGIN, 6), prod, 0, 0);
    expect(avec).toBeLessThan(1);
    expect(sans).toBe(1);
  });

  it('une cheminée n’assombrit QUE ce qui est derrière elle : un point loin au nord reste dégagé', () => {
    const cheminee = withHeight(resizedObstacle(defaultObstacle('o1', SOUTH_4M), 3, 3), 8);
    const enu = unifiedShadeEntries([], [cheminee], [], ORIGIN, 6);
    // Point juste au nord de la cheminée (dans son ombre) vs point très à l'est (hors cône).
    const derriere = pointSolarAccess(LAT, enu, prod, 0, 0);
    const aCote = pointSolarAccess(LAT, enu, prod, 80, 0);
    expect(derriere).toBeLessThan(1);
    expect(aCote).toBeGreaterThan(derriere);
  });
});

// ACAL1984 — « chaque panneau » : la carte d’accès donne aussi la couleur des modules d’un pan NON actif.
describe('ACAL1984 — buildHeatmapColorFn().pan : le pan voisin reçoit la couleur de SES valeurs', () => {
  it('grille rendue du voisin, son origine ; hors table : la teinte neutre', async () => {
    const coin: [number, number][] = [[-7.60002, 33.49995], [-7.5999, 33.49995], [-7.5999, 33.5001], [-7.60002, 33.5001]];
    const grille = { panels: [{ cx: 0, cy: 0 }, { cx: 40, cy: 0 }], kwc: 1 };
    const ctx = {
      areas: [{ id: 'z1' }, { id: 'z2', vertices: coin, renderPlan: { pack: { origin: ORIGIN }, grid: grille } }],
      activeAreaId: 'z1', vertices: coin, closed: true,
      obstacles: [{ id: 'o1', centerLng: -7.6, centerLat: LAT - 3 / 111320, lengthM: 3, widthM: 3, heightM: 5 }],
      batiments: [], shadeObstructions: [], environment: [], activeArea: () => null, pushWorkshopHistory: () => {},
      centroid: ORIGIN, centroidLat: LAT, prodPerKwc: null, shadeFactors: null, layoutPlan: { grid: grille },
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const teintes: unknown[] = [];
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: (f) => teintes.push(f) });
    await ui.avecCarteDAcces(async () => 'png');
    (ctx as unknown as { vertices: unknown }).vertices = coin.map(([x, y]) => [x + 0.01, y]); // le pan actif est ailleurs : l’obstacle désigne z2
    const voisin = (teintes[0] as { pan(id: string): (i: number) => { r: number; g: number; b: number } }).pan('z2');
    const acces = heatmapAccessValues(LAT, [{
      x: 0, y: -3, effHeightM: 5, halfWidthM: Math.hypot(3, 3) / 2,
      footprint: [[-1.5, -4.5], [1.5, -4.5], [1.5, -1.5], [-1.5, -1.5]],
    }], fallbackPerKwc(), grille.panels, null);
    expect(acces[0]).toBeLessThan(acces[1]);
    expect(voisin(0)).toEqual(couleurAccesActive(acces[0]));
    expect(voisin(1)).toEqual(couleurAccesActive(acces[1]));
    expect(voisin(2)).toEqual(TEINTE_OMBRAGE_NON_CALCULE);
  });
});

// ACAL2088 — la teinte d'ensoleillement s'étale sur la plage RÉELLE des panneaux du toit (atelier) : un panneau ombré se
// voit. Écart exigé : au moins 60 niveaux de luminance (Rec. 709, sur 255), soit plus d'un quart de l'échelle ; sur la
// rampe absolue, 97 % et 100 % ne différaient que de quelques niveaux. Mutant : teinte sur la valeur brute ⇒ échec.
describe('ACAL2088 — teinte étalée sur la plage réelle des panneaux', () => {
  const luma = (c: { r: number; g: number; b: number }) => 255 * (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
  const monter = (palette: 'atelier' | 'site', panels: { cx: number; cy: number }[]) => {
    choisirPaletteAcces(palette);
    document.body.innerHTML = '<div><button id="rp9-heatmap-toggle"></button><p id="rp9-heatmap-note"></p></div>';
    const ctx = ctxChemineeAuSud(panels);
    const teintes: unknown[] = [];
    createShadingUi(ctx, { map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: (f) => teintes.push(f) });
    document.getElementById('rp9-heatmap-toggle')!.click();
    return teintes.at(-1) as (i: number) => { r: number; g: number; b: number };
  };

  it('100 % et 97 % : deux teintes nettement distinctes, l’ombré plus sombre', () => {
    const plage = { min: 0.97, max: 1 };
    try {
      choisirPaletteAcces('atelier');
      expect(luma(couleurSurPlage(1, plage)) - luma(couleurSurPlage(0.97, plage))).toBeGreaterThanOrEqual(60);
      choisirPaletteAcces('site'); // page publique et rapport d'ombrage : couleurs d'avant
      expect(couleurSurPlage(0.97, plage)).toEqual(couleurAccesActive(0.97));
    } finally { choisirPaletteAcces('site'); }
  });

  it('la carte d’accès étale les panneaux posés et publie min et max réels', () => {
    try {
      const fn = monter('atelier', [{ cx: 0, cy: 0 }, { cx: 40, cy: 0 }]);
      const [ombre, soleil] = [fn(0), fn(1)];
      expect(ombre).toEqual(couleurAccesActive(0));
      expect(soleil).toEqual(couleurAccesActive(1));
      const bouton = document.getElementById('rp9-heatmap-toggle')!;
      const [min, max] = [Number(bouton.dataset.accesMin), Number(bouton.dataset.accesMax)];
      expect(min).toBeGreaterThan(0);
      expect(min).toBeLessThan(max);
      expect(max).toBeLessThanOrEqual(1);
    } finally { choisirPaletteAcces('site'); }
  });

  it('changer de mois : la légende porte le min et le max des panneaux DE CE MOIS', () => {
    const panels = [{ cx: 0, cy: 0 }, { cx: 40, cy: 0 }];
    try {
      choisirPaletteAcces('atelier');
      document.body.innerHTML = '<div><button id="rp9-heatmap-toggle"></button><p id="rp9-heatmap-note"></p></div>';
      const ctx = ctxChemineeAuSud(panels);
      // Comme la scène : la teinte est demandée pour chaque module dès qu'elle est appliquée.
      const applyHeatmap = (f: ((i: number) => unknown) | null) => { panels.forEach((_, i) => f?.(i)); };
      createShadingUi(ctx, { map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap });
      document.getElementById('rp9-heatmap-toggle')!.click();
      const enu = unifiedShadeEntries([], ctx.obstacles, [], ORIGIN, 0);
      const borne = (v: number) => `${Math.round(v * 100) >= 100 ? 'plein soleil' : 'accès solaire'} ${Math.round(v * 100)} %`;
      const vues = new Set<string>();
      for (const mois of [11, 2, null]) {
        const select = document.getElementById('rp9-heatmap-month') as HTMLSelectElement;
        select.value = mois == null ? '' : String(mois);
        select.dispatchEvent(new Event('change'));
        const acces = heatmapAccessValues(LAT, enu, fallbackPerKwc(), panels, mois);
        const attendu = `<span>${borne(Math.min(...acces))}</span><span>${borne(Math.max(...acces))}</span>`;
        expect(document.getElementById('rp9-heatmap-legend')!.innerHTML).toContain(attendu);
        vues.add(attendu);
      }
      expect(vues.size).toBe(3); // trois périodes, trois paires de bornes : une légende en retard se voit
    } finally { choisirPaletteAcces('site'); }
  });

  it('bornes égales, ou écrites pareil : la teinte de la valeur brute, jamais une division par zéro', () => {
    try {
      choisirPaletteAcces('atelier');
      expect(couleurSurPlage(0.93, { min: 0.93, max: 0.93 })).toEqual(couleurAccesActive(0.93));
      expect(couleurSurPlage(0.931, { min: 0.93, max: 0.931 })).toEqual(couleurAccesActive(0.931));
    } finally { choisirPaletteAcces('site'); }
  });

  it('tous les panneaux égaux : une seule teinte, sans division par zéro, et une légende à une seule valeur', () => {
    try {
      const fn = monter('atelier', [{ cx: 40, cy: 0 }, { cx: 40, cy: 0 }]);
      expect(fn(0)).toEqual(fn(1));
      for (const v of Object.values(fn(0))) expect(Number.isFinite(v)).toBe(true);
      const html = htmlLegendeAcces('année entière', false, { min: 0.93, max: 0.93 });
      expect(html).toContain('tous les panneaux : accès solaire 93 %');
      expect(html).not.toContain('(0 %)');
      expect(htmlLegendeAcces('année entière', false, { min: 0.97, max: 1 })).toContain('<span>accès solaire 97 %</span><span>plein soleil 100 %</span>');
    } finally { choisirPaletteAcces('site'); }
  });
});
