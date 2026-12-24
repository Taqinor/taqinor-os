// @vitest-environment jsdom
// CALX114 — l'objectif du classement est SAISI dans une puce créée par le module, et la
// ligne « Recommandé » dit selon QUOI elle est recommandée.
//
// Jusqu'ici le tableau comparatif affichait « ✓ Recommandé » sans jamais dire ce que le
// balayage cherchait : le lecteur devait savoir, de mémoire, que l'énergie annuelle posée
// classait tout. Ces tests gardent trois choses : la puce existe même quand la page hôte
// ne la fournit pas, un clic écrit `optimisation.cible` et RE-CLASSE la matrice, et la
// phrase du classement est toujours affichée — y compris quand rien n'a été saisi.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accorderRecommandee, createMatrix } from './matrix';
import { poserChoixOptimisation, cibleOptimisationSaisie, createOptimizer } from './optimizer';
import { fineGridMatrixV6, matrixGroupKey } from '../../lib/estimatorBrainV6';
import { billToAnnualKwh, viderCacheRecouvrement } from '../../lib/estimatorBrainV2'; // ACAL1505 — la cible de la carte ; lot 64
import { type LngLat } from '../../lib/roof';
import { type Ctx } from './context';
import { rectRing } from './harnaisAtelier';
import { WGS84_RADIUS } from '../../lib/geo';
import { PERIMETER_SETBACK_M, uniformSetbacks } from '../../lib/roofPro2'; // demande croisée (balayage)
// Lot 64 — espion de l'appel COÛTEUX : sur le chemin du pavage, `ringBBox` n'est appelé que par la grille 110 × 110 de
// `estimatorBrainV2::obstructionOverlapM2`, une fois par grille réellement calculée (vi.mock partiel : la vraie fonction derrière).
// Lot 65 — `distances` compte les `distToBoundary` (le test exact, coûteux) ; `sansPreTest` rebranche le test d'obstacle
// d'avant le lot 65 (chaque sonde × chaque obstacle, sans boîte englobante) : l'oracle du balayage « sans pré-test ».
const grilles = vi.hoisted(() => ({ contours: [] as string[], distances: 0, sansPreTest: false }));
vi.mock('../../lib/roof', async (orig) => { const reel = await orig<typeof import('../../lib/roof')>(); return { ...reel,
  distToBoundary: (p: [number, number], r: [number, number][]) => { grilles.distances++; return reel.distToBoundary(p, r); },
  ringBBox: (r: Parameters<typeof reel.ringBBox>[0]) => { grilles.contours.push(JSON.stringify(r)); return reel.ringBBox(r); } }; });
vi.mock('../../lib/estimatorBrainGeom', async (orig) => { const reel = await orig<typeof import('../../lib/estimatorBrainGeom')>();
  return { ...reel, makeCellTests: (...a: Parameters<typeof reel.makeCellTests>) => { const tests = reel.makeCellTests(...a); const clAt = reel.makeClearanceAt(a[2], a[3]);
    return !grilles.sansPreTest ? tests : { ...tests, hitsObstruction: (probe: [number, number][]) => a[1].some((o, i) => reel.sondeTouche(probe, o, clAt(i))) }; } }; }); // lot 67 (d8) — l'étalon exact

const LAT = 33.59;
const FACTURE = 5000;

/** Toit long et étroit : `compte` et `energie` n'y élisent PAS la même ligne. */
function rect(widthM: number, depthM: number, lng0 = -7.6, lat0 = LAT): LngLat[] {
  return rectRing(widthM, depthM, lng0, lat0);
}

const TOIT = rect(8, 24);

function makeCtx(): Ctx {
  return {
    roofType: 'flat',
    rec: { targetAnnualKwh: 12000 },
    matrixResult: fineGridMatrixV6(TOIT, LAT, FACTURE, []),
    matrixSort: { key: 'annualKwh', dir: 'desc' },
    matrixFilter: 'all',
    centroidLat: LAT,
    closed: true,
    vertices: TOIT,
    v4YieldCache: new Map<string, number | null>(),
  } as unknown as Ctx;
}

function monterDom() {
  document.body.innerHTML =
    '<div id="rp9-compare-wrap" hidden><table><tbody id="rp9-compare"></tbody></table></div>';
}

function matrice(ctx: Ctx) {
  return createMatrix(ctx, {
    renderConfig: () => {},
    monthlyBill: () => FACTURE,
    obstructionRings: () => [],
  });
}

function puces(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('#rp9-cible button[data-cible]'));
}

beforeEach(() => {
  monterDom();
  poserChoixOptimisation(null); // état module partagé : aucun objectif saisi
});

describe('CALX114 — la puce d’objectif est créée par le module', () => {
  it('les cinq objectifs du contrat sont proposés, aucun n’est pressé par défaut', () => {
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    const boutons = puces();
    expect(boutons.map((b) => b.dataset.cible)).toEqual(['compte', 'kwc', 'energie', 'ombrage', 'faitage']);
    expect(boutons.every((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true);
    for (const b of boutons) expect((b.textContent ?? '').length).toBeGreaterThan(0);
  });

  it('sans objectif saisi, la phrase affichée NOMME l’objectif historique', () => {
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    const note = document.getElementById('rp9-cible-note');
    expect(note?.textContent).toContain('Aucun objectif saisi');
    expect(note?.textContent).toContain('énergie annuelle posée');
    expect(note?.textContent).not.toContain('optimisation'); // W3e — aucune clé technique à l’écran
  });

  it('la puce existante de la page hôte n’est pas dupliquée', () => {
    const ctx = makeCtx();
    const m = matrice(ctx);
    m.paintComparison();
    m.paintComparison();
    expect(document.querySelectorAll('#rp9-cible').length).toBe(1);
  });
});

describe('CALX114 — un clic écrit l’objectif et re-classe la matrice', () => {
  it('cliquer « le plus de modules posés » change le gagnant affiché', () => {
    const ctx = makeCtx();
    const avant = ctx.matrixResult!.winner;
    matrice(ctx).paintComparison();
    puces().find((b) => b.dataset.cible === 'compte')!.click();
    expect(cibleOptimisationSaisie()).toBe('compte');
    expect(ctx.matrixResult!.cible.appliquee).toBe('compte');
    expect(ctx.matrixResult!.winner.placedCount).toBeGreaterThan(avant.placedCount);
    expect(puces().find((b) => b.dataset.cible === 'compte')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('re-cliquer l’objectif pressé le RETIRE (retour à l’objectif historique)', () => {
    const ctx = makeCtx();
    const avant = ctx.matrixResult!.winner;
    matrice(ctx).paintComparison();
    puces().find((b) => b.dataset.cible === 'compte')!.click();
    puces().find((b) => b.dataset.cible === 'compte')!.click();
    expect(cibleOptimisationSaisie()).toBeNull();
    expect(ctx.matrixResult!.cible.saisie).toBeNull();
    expect(ctx.matrixResult!.winner.placedCount).toBe(avant.placedCount);
    expect(document.getElementById('rp9-cible-note')?.textContent).toContain('Aucun objectif saisi');
  });

  it('un objectif sans mesure est REFUSÉ à l’écran en nommant le champ', () => {
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    puces().find((b) => b.dataset.cible === 'ombrage')!.click();
    const note = document.getElementById('rp9-cible-note');
    expect(ctx.matrixResult!.cible.refusee).toBe(true);
    expect(note?.textContent).toContain('aucun accès solaire');
    // La puce cliquée reste pressée : le choix est saisi, c'est la MESURE qui manque.
    expect(puces().find((b) => b.dataset.cible === 'ombrage')!.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('CALX114 — la ligne « Recommandé » dit selon quoi', () => {
  it('le badge porte l’objectif réellement appliqué', () => {
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    const premiere = document.querySelector('#rp9-compare tr');
    expect(premiere?.textContent).toContain('✓ Recommandé');
    expect(premiere?.textContent).toContain('énergie annuelle posée');
  });

  it('l’objectif saisi suit dans le badge', () => {
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    puces().find((b) => b.dataset.cible === 'compte')!.click();
    expect(document.querySelector('#rp9-compare tr')?.textContent).toContain('le plus de modules posés');
  });
});

// ACAL1505 — en calepinage le champ `rp9-bill` n'existe pas (`monthlyBill()` = 0) : le balayage prend la facture du
// lead servie (`factureCarteDe`), sinon « % du besoin » vaut 0 sur chaque ligne ; le nombre posé (solveur vivant) ne bouge pas.
describe('ACAL1505 — le balayage vise la facture du lead', () => {
  it('facture du lead servie ⇒ pctOfTarget > 0 sur le balayage (recalcul de la matrice)', () => {
    const ctx = { ...makeCtx(), opts: { factureMensuelleMad: 1200 }, matrixResult: null } as unknown as Ctx;
    createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => 0, obstructionRings: () => [] }).recomputeMatrix();
    expect(ctx.matrixResult!.targetAnnualKwh).toBeGreaterThan(0);
    expect(ctx.matrixResult!.rows.every((r) => r.pctOfTarget > 0)).toBe(true);
  });

  it('affinage PVGIS (buildMatrix) : même cible, nombre posé inchangé', async () => {
    const { createOptimizer } = await import('./optimizer');
    const lancer = async (factureLead: number) => {
      const pan = { id: 'z1', label: 'Pan A', vertices: rect(10, 7), obstacles: [], roofType: 'flat', neededPanels: 0, neededAuto: true };
      const ctx = {
        ...makeCtx(), vertices: rect(10, 7), matrixResult: null, rec: null, areas: [pan], activeAreaId: 'z1', activeArea: () => pan,
        opts: { rendementPvgis: null }, dom: {}, centroid: rect(10, 7)[0], pinned: new Set(), overhangM: 0, documentRelu: null,
        sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' }, batiments: [], environment: [],
        shadeObstructions: [], obstacles: [], neededAuto: true, neededPanels: 0, layoutPlan: null,
      } as unknown as Ctx;
      let pose = -1;
      const deps = {
        renderScene: (_p: unknown, _g: unknown, _t: unknown, _f: unknown, placed: number) => { pose = placed; },
        paintComparison: () => {}, highlightRow: () => {}, syncProductionWindow: () => {}, prefillLead: () => {}, syncChips: () => {},
        renderMatrixOptimumCard: () => {}, monthlyBill: () => 0, factureCarte: () => factureLead, obstructionRings: () => [], setStatus: () => {},
      };
      await createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]).computeMatrixPvgis();
      return { pose, pcts: ctx.matrixResult!.rows.map((r) => r.pctOfTarget) };
    };
    const sans = await lancer(0);
    const avec = await lancer(1200);
    expect(avec.pcts.every((p) => p > 0)).toBe(true);
    expect(sans.pcts.every((p) => p === 0)).toBe(true);
    expect(avec.pose).toBe(sans.pose);
  });

  // La carte « Couvre le besoin » / la phrase « Aucune pose ne couvre le besoin » se nourrissent de la facture du lead,
  // jamais du champ vide : sans elle, toutes les lignes sont à 0 % et ni l'une ni l'autre n'apparaît.
  it('facture du lead faible ⇒ carte « Couvre le besoin » ; énorme ⇒ phrase « Aucune pose ne couvre le besoin »', async () => {
    const { createOptimizer } = await import('./optimizer');
    const balayer = async (factureLead: number) => {
      document.body.innerHTML = '<div id="rp9-results"></div>';
      const pan = { id: 'z1', label: 'Pan A', vertices: rect(10, 7), obstacles: [], roofType: 'flat', neededPanels: 0, neededAuto: true };
      const ctx = {
        ...makeCtx(), vertices: rect(10, 7), matrixResult: null, rec: null, areas: [pan], activeAreaId: 'z1', activeArea: () => pan,
        opts: { rendementPvgis: null }, dom: {}, centroid: rect(10, 7)[0], pinned: new Set(), overhangM: 0, documentRelu: null,
        sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' }, batiments: [], environment: [],
        shadeObstructions: [], obstacles: [], neededAuto: true, neededPanels: 0, layoutPlan: null,
      } as unknown as Ctx;
      const deps = {
        renderScene: () => {}, paintComparison: () => {}, highlightRow: () => {}, syncProductionWindow: () => {}, prefillLead: () => {}, syncChips: () => {},
        renderMatrixOptimumCard: () => {}, monthlyBill: () => 0, factureCarte: () => factureLead, obstructionRings: () => [], setStatus: () => {},
      };
      await createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]).computeMatrixPvgis();
      const host = document.getElementById('rp9-variants');
      return {
        cartes: Array.from(host?.querySelectorAll<HTMLElement>('button.rp9-variant') ?? []).map((b) => b.textContent ?? ''),
        phrase: host?.querySelector<HTMLElement>('p[data-couverture-max]')?.textContent ?? null,
      };
    };
    const faible = await balayer(300);
    expect(faible.cartes.some((t) => t.includes('Couvre le besoin'))).toBe(true);
    expect(faible.phrase).toBeNull();
    const enorme = await balayer(2_000_000);
    expect(enorme.phrase).toMatch(/^Aucune pose ne couvre le besoin \(estimation\)/);
    expect(enorme.cartes.some((t) => t.includes('Couvre le besoin'))).toBe(false);
  });

  // ACAL1505 (C5, lot 32) — « cohérent avec la carte » : la cible du balayage est EXACTEMENT celle de la carte de couverture
  // (`optimizer.ts::cibleDeCarte` = `billToAnnualKwh(factureCarte())` quand le solveur n'a pas de cible), et chaque
  // « % du besoin » est la production de la ligne rapportée à cette cible.
  it('ACAL1505 — cible du balayage = cible de la carte (facture du lead 1 200 MAD/mois), % du besoin = production ÷ cette cible', () => {
    const ctx = { ...makeCtx(), opts: { factureMensuelleMad: 1200 }, matrixResult: null } as unknown as Ctx;
    createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => 0, obstructionRings: () => [] }).recomputeMatrix();
    const cibleCarte = billToAnnualKwh(1200);
    expect(cibleCarte).toBeGreaterThan(0);
    expect(ctx.matrixResult!.targetAnnualKwh).toBe(cibleCarte);
    for (const r of ctx.matrixResult!.rows) expect(r.pctOfTarget).toBeCloseTo((r.annualKwh / cibleCarte) * 100, 6);
  });
});

// Demande croisée (lane balayage) — `recomputeMatrix` balayait sans les retraits saisis, les dégagements d'obstacle ni le
// débord : le tableau ne notait pas le toit que `buildMatrix` (affinage PVGIS) et le solveur vivant notent.
describe('Demande croisée — recomputeMatrix passe retraits, dégagements et débord comme buildMatrix', () => {
  it('retraits de 2 m, débord 0,3 m : mêmes lignes que le balayage de buildMatrix, moins de panneaux qu’avec le retrait par défaut', () => {
    const ctx = { ...makeCtx(), matrixResult: null, overhangM: 0.3 } as unknown as Ctx;
    const retraits = uniformSetbacks(2);
    createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => FACTURE, obstructionRings: () => [], setbacksOf: () => retraits, obstructionClearances: () => [] }).recomputeMatrix();
    const attendu = fineGridMatrixV6(TOIT, LAT, FACTURE, [], { yieldFn: () => null, overhangM: 0.3, obstructionClearancesM: [], setbacksM: retraits, optimisation: null });
    expect(ctx.matrixResult!.rows.map((r) => [r.label, r.placedCount])).toEqual(attendu.rows.map((r) => [r.label, r.placedCount]));
    const parDefaut = fineGridMatrixV6(TOIT, LAT, FACTURE, [], { yieldFn: () => null });
    const max = (rows: { placedCount: number; margin: string }[]) => Math.max(...rows.filter((r) => r.margin === 'keep').map((r) => r.placedCount)); // marge gardée
    expect(max(ctx.matrixResult!.rows)).toBeLessThan(max(parDefaut.rows));
  });
});

describe('ACAL1752 — dégagement d’obstacle et ligne badgée', () => {
  const OBSTACLE = rectRing(5, 5, -7.6, LAT); // carré de 5 m au centre du toit 8 × 24 m

  it('ACAL1752 — recomputeMatrix passe le dégagement de l’obstacle : mêmes lignes que le balayage dégagé, moins de panneaux qu’à 0', () => {
    const ctx = { ...makeCtx(), matrixResult: null } as unknown as Ctx;
    createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => FACTURE, obstructionRings: () => [OBSTACLE], obstructionClearances: () => [2] }).recomputeMatrix();
    const balayer = (degagement: number) => fineGridMatrixV6(TOIT, LAT, FACTURE, [OBSTACLE], { yieldFn: () => null, obstructionClearancesM: [degagement], optimisation: null });
    const attendu = balayer(2);
    expect(ctx.matrixResult!.rows.map((r) => [r.label, r.placedCount])).toEqual(attendu.rows.map((r) => [r.label, r.placedCount]));
    const somme = (rows: { placedCount: number }[]) => rows.reduce((t, r) => t + r.placedCount, 0);
    expect(somme(ctx.matrixResult!.rows)).toBeLessThan(somme(balayer(0).rows));
  });

  it('ACAL1752 — la ligne badgée « Recommandé » est la pose de la carte recommandée (retrait 0,80 m + obstacle)', async () => {
    const { createOptimizer } = await import('./optimizer');
    const vertices = rectRing(10, 7, -7.6, LAT);
    const obstacle = rectRing(1, 1, -7.6, LAT);
    const pan = { id: 'z1', label: 'Pan A', vertices, obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, neededPanels: 0, neededAuto: true };
    const ctx = {
      rec: { targetAnnualKwh: 12000 }, closed: true, vertices, roofType: 'flat', areas: [pan], activeAreaId: 'z1', activeArea: () => pan, opts: {}, dom: {},
      centroid: vertices[0], centroidLat: LAT, pinned: new Set(), sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
      v4YieldCache: new Map(), overhangM: 0, documentRelu: null, batiments: [], environment: [], shadeObstructions: [], obstacles: [],
      neededAuto: true, neededPanels: 0, layoutPlan: null, matrixSort: { key: 'annualKwh', dir: 'desc' }, matrixFilter: 'all',
    } as unknown as Ctx;
    const partage = { obstructionRings: () => [obstacle], obstructionClearances: () => [1.5], setbacksOf: () => uniformSetbacks(0.8) };
    const deps = {
      renderScene: () => {}, paintComparison: () => {}, highlightRow: () => {}, syncProductionWindow: () => {}, prefillLead: () => {}, syncChips: () => {},
      renderMatrixOptimumCard: () => {}, monthlyBill: () => FACTURE, setStatus: () => {}, ...partage,
    };
    createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]).liveResolveFlat();
    const reco = (ctx as unknown as { liveResult: { winner: { family: string; tiltDeg: number; layout: string; margin: string } } }).liveResult.winner;
    createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => FACTURE, ...partage }).recomputeMatrix();
    const badgees = Array.from(document.querySelectorAll<HTMLTableRowElement>('#rp9-compare tr')).filter((tr) => (tr.textContent ?? '').includes('✓ Recommandé'));
    expect(badgees).toHaveLength(1);
    const [famille, inclinaison, , pose, marge] = (badgees[0].dataset.id ?? '').split('|');
    expect({ famille, inclinaison: Number(inclinaison), pose, marge }).toEqual({ famille: reco.family, inclinaison: Math.round(reco.tiltDeg), pose: reco.layout, marge: reco.margin });
  });
});

// ACAL1902 / ACAL1752 — un clic sur une ligne repavait au retrait par défaut (0,50 m), sans les retraits saisis, les
// dégagements d'obstacle ni le débord : la ligne disait 0 ou 1 panneau, la pose en dessinait 5 à 7.
const cas = [
  { nom: 'plat 10 × 7 m, retraits 2 m', toit: rectRing(10, 7, -7.6, LAT), retraits: uniformSetbacks(2), debord: 0, obstacles: [] as LngLat[][], degagements: [] as number[] },
  { nom: 'toit 8 × 24 m, retraits 2 m, débord 0,3 m', toit: TOIT, retraits: uniformSetbacks(2), debord: 0.3, obstacles: [], degagements: [] },
  // ACAL1752 — sans retrait saisi (lignes « marge gardée » ET « retirée ») : le dégagement de l'obstacle et le débord suivent le clic.
  { nom: 'toit 8 × 24 m, obstacle 1 × 1 m dégagé à 1,5 m, débord 0,3 m', toit: TOIT, retraits: undefined, debord: 0.3, obstacles: [rectRing(1, 1, -7.6, LAT)], degagements: [1.5] },
];
/** Lot 64 — la Zone 1 du geste qui figeait l'écran : 24 × 14 m, 30 obstacles 0,9 × 0,7 m en 3 rangées de 10. */
const M2LNG = 1 / (111320 * Math.cos((LAT * Math.PI) / 180));
const ZONE1 = { vertices: rectRing(24, 14, -7.6, LAT), anneaux: Array.from({ length: 30 }, (_, k) => rectRing(0.9, 0.7, -7.6 + (-10.5 + (k % 10) * 2.3) * M2LNG, LAT + (-4 + Math.floor(k / 10) * 4) / 111320)) };
describe('ACAL1902 / ACAL1752 — un clic sur une ligne pose exactement ce que la ligne annonce', () => {
  it.each(cas)('$nom : chaque ligne, cliquée, pose son propre compte', ({ toit, retraits, debord, obstacles, degagements }) => {
    const ctx = { ...makeCtx(), vertices: toit, matrixResult: null, overhangM: debord } as unknown as Ctx;
    const poses: number[] = [];
    const m = createMatrix(ctx, {
      renderConfig: (o) => { poses.push(o.grid.count); }, monthlyBill: () => FACTURE,
      obstructionRings: () => obstacles, obstructionClearances: () => degagements, setbacksOf: () => retraits,
    });
    m.recomputeMatrix();
    const { rows, neededPanels } = ctx.matrixResult!;
    for (const r of rows) m.renderMatrixRow(r);
    const annonce = rows.map((r) => [r.label, r.margin, r.fitCount, r.placedCount]);
    const pose = rows.map((r, i) => [r.label, r.margin, poses[i], neededPanels > 0 ? Math.min(neededPanels, poses[i]) : poses[i]]);
    expect(pose).toEqual(annonce);
  });
  // Lot 64 — le recouvrement obstacles ∩ toit mémorisé : le balayage d'un toit déjà vu (anneaux NEUFS, comme
  // `obstructionRings()`) rend au chiffre près celui calculé de zéro, cache vidé (le chemin d'avant).
  it.each(cas)('lot 64 — $nom : balayage identique cache vidé puis cache plein', ({ toit, retraits, debord, obstacles, degagements }) => {
    const balayer = () => fineGridMatrixV6(toit.map((p) => [p[0], p[1]] as LngLat), LAT, FACTURE, obstacles.map((o) => o.map((p) => [p[0], p[1]] as LngLat)),
      { yieldFn: () => null, overhangM: debord, obstructionClearancesM: degagements, setbacksM: retraits, optimisation: null });
    viderCacheRecouvrement();
    const deZero = balayer();
    expect(balayer()).toEqual(deZero);
  });
});

describe('ACAL1514 — recomputeMatrix compte en kWc avec le module choisi', () => {
  it('un module de 600 W sur le pan actif : kWc = posés × 0,6 ; sans choix : 0,72', () => {
    const module = { id: 'produit-9', produitId: 9, libelle: 'Module test', longueurMm: 2384, largeurMm: 1303, epaisseurMm: 35, poidsKg: null, pmaxWc: 600, source: 'test' };
    const avec = { ...makeCtx(), matrixResult: null, modulesDuDocument: [module], activeArea: () => ({ moduleId: 'produit-9' }) } as unknown as Ctx;
    matrice(avec).recomputeMatrix();
    for (const r of avec.matrixResult!.rows) expect(r.kwc).toBeCloseTo((r.placedCount * 600) / 1000, 9);
    const sans = { ...makeCtx(), matrixResult: null } as unknown as Ctx;
    matrice(sans).recomputeMatrix();
    for (const r of sans.matrixResult!.rows) expect(r.kwc).toBeCloseTo((r.placedCount * 720) / 1000, 9);
  });
});

// ACAL1525 — « Comparer les poses » dans la colonne de 320 px : de vraies puces, jamais un texte collé, et « — » sans cible.
describe('ACAL1525 — puces séparées ; % du besoin « — » sans cible', () => {
  it('chaque puce est un élément espacé ; le texte lu sépare le titre et chaque objectif', () => {
    matrice(makeCtx()).paintComparison();
    const host = document.getElementById('rp9-cible')!;
    expect(host.style.display).toBe('flex');
    expect(host.style.flexWrap).toBe('wrap');
    expect(host.style.gap).not.toBe('');
    expect(host.textContent).toMatch(/Objectif du classement : \S/);
    for (const b of puces()) expect(b.style.borderRadius).not.toBe('');
    const texte = host.textContent ?? '';
    const libelles = puces().map((b) => b.textContent ?? '');
    for (let i = 1; i < libelles.length; i++) expect(texte).toContain(`${libelles[i - 1]} ${libelles[i]}`);
  });

  it('sans cible (aucune facture) la cellule vaut « — », avec une cible un pourcentage', () => {
    const sans = { ...makeCtx(), matrixResult: fineGridMatrixV6(TOIT, LAT, 0, []) } as unknown as Ctx;
    matrice(sans).paintComparison();
    const cellules = () => Array.from(document.querySelectorAll('#rp9-compare tr')).map((tr) => tr.querySelectorAll('td')[4].textContent);
    expect(cellules().every((c) => c === '—')).toBe(true);
    matrice(makeCtx()).paintComparison();
    expect(cellules().every((c) => /^\d+ %$/.test(c ?? ''))).toBe(true);
  });
});

describe('comparatif — la puissance se lit comme dans l’ERP (deux décimales au plus, sans zéro inutile)', () => {
  it('une pose à 0,72 kWc par panneau : « 3,6 » et « 2,16 », jamais l’arrondi à une décimale', () => {
    document.body.innerHTML = '<div id="rp9-compare-wrap" hidden><table><tbody id="rp9-compare"></tbody></table></div>';
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    const lus = Array.from(document.querySelectorAll('#rp9-compare tr')).map((tr) => tr.querySelectorAll('td')[2]?.textContent);
    const attendus = ctx.matrixResult!.rows.map((r) => r.kwc.toLocaleString('fr-FR', { maximumFractionDigits: 2 }));
    for (const l of lus) expect(attendus).toContain(l);
    expect(lus.some((l) => /,\d\d$/.test(l ?? ''))).toBe(true);
  });
});

describe('ACAL546 — comparatif sans montant (atelier ERP)', () => {
  it('rp9-compare-wrap avec data-sans-montant : cinq cellules par ligne, aucune ne dit MAD', () => {
    document.body.innerHTML =
      '<div id="rp9-compare-wrap" data-sans-montant="1" hidden><table><tbody id="rp9-compare"></tbody></table></div>';
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    const lignes = Array.from(document.querySelectorAll('#rp9-compare tr'));
    expect(lignes.length).toBeGreaterThan(0);
    for (const tr of lignes) {
      expect(tr.querySelectorAll('td')).toHaveLength(5);
      expect(tr.textContent).not.toContain('MAD');
    }
  });

  it('ACAL546 — les puces d’objectif sont posées AU-DESSUS du tableau : premier enfant du bloc comparatif', () => {
    document.body.innerHTML =
      '<div id="rp9-compare-wrap" data-sans-montant="1"><table><tbody id="rp9-compare"></tbody></table></div>';
    matrice(makeCtx()).paintComparison();
    const bloc = document.getElementById('rp9-compare-wrap')!;
    expect(bloc.firstElementChild!.id).toBe('rp9-cible');
    expect(bloc.querySelectorAll('#rp9-cible .rp9-cible-chip').length).toBeGreaterThan(0);
  });

  it('sans l’attribut (aperçu public), la sixième cellule en MAD reste', () => {
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    const tr = document.querySelector('#rp9-compare tr')!;
    expect(tr.querySelectorAll('td')).toHaveLength(6);
    expect(tr.textContent).toContain('MAD');
  });

  it('ACAL546 — toit en pente sous data-sans-montant : chaque ligne a cinq cellules, aucune ne dit MAD ; sans l’attribut, six', () => {
    const lancer = (attribut: string) => {
      document.body.innerHTML = `<div id="rp9-compare-wrap"${attribut}><table><tbody id="rp9-compare"></tbody></table></div>`;
      const ctx = {
        closed: true, vertices: rect(10, 8), roofType: 'pitched', pitchDeg: 25, facingAzimuthDeg: 200, centroidLat: 33.5,
        areas: [], activeAreaId: null, opts: {}, neededAuto: true, neededPanels: 0, pinned: new Set(),
        pitchedYieldCache: new Map(), pitchedLocks: {}, overhangM: 0, documentRelu: null, batiments: [], environment: [], shadeObstructions: [], obstacles: [],
        activeArea: () => null, dom: {}, centroid: [-7, 33],
      } as unknown as Ctx;
      const deps = {
        renderScene: () => {}, paintComparison: () => {}, highlightRow: () => {}, syncProductionWindow: () => {}, prefillLead: () => {},
        syncChips: () => {}, renderMatrixOptimumCard: () => {}, monthlyBill: () => 0, factureCarte: () => 1350,
        obstructionRings: () => [], setStatus: () => {},
      };
      createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]).liveResolvePitched();
      return Array.from(document.querySelectorAll('#rp9-compare tr'));
    };
    const sans = lancer(' data-sans-montant="1"');
    expect(sans.length).toBeGreaterThan(0);
    for (const tr of sans) {
      expect(tr.querySelectorAll('td')).toHaveLength(5);
      expect(tr.textContent).not.toContain('MAD');
    }
    const avec = lancer('');
    expect(avec.length).toBeGreaterThan(0);
    expect(avec[0].querySelectorAll('td')).toHaveLength(6);
    expect(avec[0].textContent).toContain('MAD');
  });
});

// ACAL1918 — « Comparer les poses » : aucune ligne en double, et le nombre annoncé est celui que la pose affiche au clic.
describe('ACAL1918 — aucune ligne en double ; le nombre annoncé égale le nombre posé au clic', () => {
  const lignesPeintes = () =>
    Array.from(document.querySelectorAll('#rp9-compare tr')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => (td.textContent ?? '').replace(/\s*✓.*$/, '')).join('|'),
    );

  it('chaque ligne du tableau est une pose distincte', () => {
    const ctx = { ...makeCtx(), matrixResult: null } as unknown as Ctx;
    matrice(ctx).recomputeMatrix();
    const lignes = lignesPeintes();
    expect(lignes.length).toBeGreaterThan(1);
    expect(new Set(lignes).size).toBe(lignes.length);
  });

  it('cible posée à 5 : la ligne « Recommandé » et toutes les lignes annoncent au plus 5', () => {
    const ctx = { ...makeCtx(), matrixResult: null, neededPanels: 5 } as unknown as Ctx;
    matrice(ctx).recomputeMatrix();
    const premiere = document.querySelector('#rp9-compare tr')!;
    expect(premiere.textContent).toContain('Recommandé');
    expect(premiere.querySelectorAll('td')[1].textContent).toBe('5');
    for (const tr of Array.from(document.querySelectorAll('#rp9-compare tr'))) {
      expect(Number((tr.querySelectorAll('td')[1].textContent ?? '').replace(/\D/g, ''))).toBeLessThanOrEqual(5);
    }
    expect(ctx.matrixResult!.winner.placedCount).toBe(5);
  });
});

describe('lot 17 — la pastille d’orientation pressée suit la ligne cliquée', () => {
  it('ligne « aligné » : seule la pastille aligné est pressée ; ligne qui n’est ni sud ni alignée : aucune', () => {
    document.body.insertAdjacentHTML('beforeend', '<button data-azimuth="south" aria-pressed="true"></button><button data-azimuth="aligned" aria-pressed="false"></button>');
    const ctx = makeCtx(), m = matrice(ctx), ligne = ctx.matrixResult!.rows[0];
    const pressees = () => Array.from(document.querySelectorAll<HTMLElement>('[data-azimuth]')).filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.azimuth);
    m.renderMatrixRow({ ...ligne, azimuthAxis: 'aligned' });
    expect(pressees()).toEqual(['aligned']);
    m.renderMatrixRow({ ...ligne, azimuthAxis: 'span' });
    expect(pressees()).toEqual([]);
  });
});

// ACAL549 (lot 24) — `renderMatrixRow` pave avec un retrait UNIFORME (garde : le retrait par défaut, retirée : 0) ; il doit le
// transmettre à `renderConfig`, sinon la cause d'un pan vidé par ce retrait ne peut pas le nommer.
describe('ACAL549 — renderMatrixRow transmet le retrait uniforme réellement posé', () => {
  it('ligne « marge gardée » : le retrait par défaut ; ligne « marge retirée » : 0', () => {
    const ctx = makeCtx();
    const recus: (number | undefined)[] = [];
    const m = createMatrix(ctx, { renderConfig: (o) => { recus.push(o.setbackM); }, monthlyBill: () => FACTURE, obstructionRings: () => [] });
    const ligne = ctx.matrixResult!.rows[0];
    m.renderMatrixRow({ ...ligne, margin: 'keep' });
    m.renderMatrixRow({ ...ligne, margin: 'remove' });
    expect(recus).toEqual([PERIMETER_SETBACK_M, 0]);
  });
});

describe('ACAL1916b — le filtre annonce le nombre de lignes réellement montrées', () => {
  it('« Toutes les orientations (N configs) » égale le nombre de lignes du tableau', () => {
    document.body.innerHTML =
      '<select id="rp9-matrix-filter"></select><div id="rp9-compare-wrap" hidden><table><tbody id="rp9-compare"></tbody></table></div>';
    const ctx = { ...makeCtx(), matrixResult: null } as unknown as Ctx;
    matrice(ctx).recomputeMatrix();
    const lignes = document.querySelectorAll('#rp9-compare tr').length;
    const libelle = document.querySelector('#rp9-matrix-filter option[value="all"]')!.textContent ?? '';
    expect(libelle).toContain(`(${lignes} configs)`);
  });
});

// ACAL546 — le tableau est triable (en-têtes data-rp9-sort), filtrable (select rp9-matrix-filter) et un clic sur une ligne
// applique la pose. Les écouteurs d'en-tête et du select vivent dans roof-tool-pro11.ts : ils appellent `setMatrixSort` et
// posent `ctx.matrixFilter` puis repeignent ; on joue ici ces mêmes appels sur le tableau réellement peint.
describe('ACAL546 — tri, filtre et clic de ligne du tableau comparatif', () => {
  const ids = () => Array.from(document.querySelectorAll<HTMLElement>('#rp9-compare tr')).map((tr) => tr.dataset.id!);
  const montrerEnTetes = () => {
    document.body.innerHTML =
      '<select id="rp9-matrix-filter"></select><table><thead><tr><th><button data-rp9-sort="annualKwh"><span class="rp9-sort-arrow"></span></button></th></tr></thead></table>' +
      '<div id="rp9-compare-wrap" hidden><table><tbody id="rp9-compare"></tbody></table></div>';
  };

  it('un clic sur « annualKwh » (déjà actif en décroissant) range en croissant les lignes sous la ligne recommandée', () => {
    montrerEnTetes();
    const ctx = makeCtx();
    const m = matrice(ctx);
    m.paintComparison();
    const avant = ids();
    expect(avant.length).toBeGreaterThan(3);
    m.setMatrixSort('annualKwh');
    const apres = ids();
    expect(ctx.matrixSort).toEqual({ key: 'annualKwh', dir: 'asc' });
    expect(apres[0]).toBe(avant[0]); // la ligne recommandée reste épinglée en tête
    expect([...apres].sort()).toEqual([...avant].sort()); // les mêmes lignes, autrement rangées
    const kwh = Array.from(document.querySelectorAll('#rp9-compare tr')).slice(1).map((tr) => Number((tr.children[3].textContent ?? '').replace(/\D/g, '')));
    for (let i = 1; i < kwh.length; i++) expect(kwh[i]).toBeGreaterThanOrEqual(kwh[i - 1]); // croissant
    expect(kwh[kwh.length - 1]).toBeGreaterThan(kwh[0]);
    expect(document.querySelector('th')!.getAttribute('aria-sort')).toBe('ascending');
  });

  it('le filtre de groupe ne garde que les lignes de ce groupe (plus la ligne recommandée)', () => {
    montrerEnTetes();
    const ctx = makeCtx();
    const m = matrice(ctx);
    m.paintComparison();
    const options = Array.from(document.querySelectorAll<HTMLOptionElement>('#rp9-matrix-filter option')).map((o) => o.value).filter((v) => v !== 'all');
    expect(options.length).toBeGreaterThan(1);
    const tout = ids().length;
    const groupe = options[options.length - 1];
    ctx.matrixFilter = groupe; // ce que fait l'écouteur « change » du select
    m.paintComparison();
    const gardees = ids();
    expect(gardees.length).toBeLessThan(tout);
    const cle = (r: { family: string; tiltDeg: number; azimuthDeg: number; orientation: string; margin: number }) => `${r.family}|${r.tiltDeg}|${Math.round(r.azimuthDeg)}|${r.orientation}|${r.margin}`;
    const duGroupe = new Set(ctx.matrixResult!.rows.filter((r) => matrixGroupKey(r) === groupe).map(cle));
    for (const id of gardees.slice(1)) expect(duGroupe.has(id), `${id} n'est pas du groupe ${groupe}`).toBe(true);
    expect(gardees.length).toBeGreaterThan(1);
    expect((document.getElementById('rp9-matrix-filter') as HTMLSelectElement).value).toBe(groupe);
  });

  it('cliquer une ligne appelle renderConfig avec la pose de cette ligne', () => {
    montrerEnTetes();
    const ctx = makeCtx();
    const appels: { rowId?: string; grid?: { count: number } }[] = [];
    const m = createMatrix(ctx, { renderConfig: (a: unknown) => { appels.push(a as never); }, monthlyBill: () => FACTURE, obstructionRings: () => [] });
    m.paintComparison();
    const lignes = Array.from(document.querySelectorAll<HTMLElement>('#rp9-compare tr'));
    const cible = lignes[2];
    cible.click();
    expect(appels).toHaveLength(1);
    expect(appels[0].rowId).toBe(cible.dataset.id);
    expect(ctx.useRecommended).toBe(false);
  });
});

// Lot 64 — activer la Zone 1 (30 obstacles) depuis la Zone 2 figeait l'écran 17 à 20 s : la grille 110 × 110 du recouvrement
// obstacles ∩ toit était recalculée pour CHAQUE candidat du balayage, du solveur vivant et de la recommandation.
describe('Lot 64 — activer un pan à 30 obstacles ne recalcule pas le recouvrement par candidat', () => {
  it('Zone 1 → Zone 2 → Zone 1 : une grille par contour, aucune au retour, balayage et gagnant identiques', () => {
    const zones = [
      { id: 'z1', ...ZONE1 },
      { id: 'z2', vertices: rectRing(12, 9, -7.6 + 40 * M2LNG, LAT), anneaux: [0, 1, 2].map((i) => rectRing(1, 1, -7.6 + (36 + i * 3) * M2LNG, LAT)) },
    ].map((z) => ({ ...z, label: z.id, obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, neededPanels: 0, neededAuto: true }));
    let actif = zones[0];
    const ctx = {
      rec: { targetAnnualKwh: 12000 }, closed: true, vertices: actif.vertices, roofType: 'flat', areas: zones, activeAreaId: 'z1', activeArea: () => actif, opts: {}, dom: {},
      centroid: actif.vertices[0], centroidLat: LAT, pinned: new Set(), sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
      v4YieldCache: new Map(), overhangM: 0, documentRelu: null, batiments: [], environment: [], shadeObstructions: [], obstacles: [],
      neededAuto: true, neededPanels: 0, layoutPlan: null, matrixSort: { key: 'annualKwh', dir: 'desc' }, matrixFilter: 'all',
    } as unknown as Ctx & { liveResult: unknown };
    // Anneaux NEUFS à chaque appel, comme `roof-tool-pro11::obstructionRings`.
    const partage = { obstructionRings: () => actif.anneaux.map((o) => o.map((p) => [p[0], p[1]] as LngLat)), obstructionClearances: () => actif.anneaux.map(() => 0.3) };
    const deps = { renderScene: () => {}, paintComparison: () => {}, highlightRow: () => {}, syncProductionWindow: () => {}, prefillLead: () => {}, syncChips: () => {},
      renderMatrixOptimumCard: () => {}, monthlyBill: () => FACTURE, setStatus: () => {}, ...partage };
    const opt = createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]);
    const m = createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => FACTURE, ...partage });
    // Ce que `roof-tool-pro11::recompute` enchaîne à l'activation : matrice instantanée, solveur vivant, puis les deux phases PVGIS.
    const activer = (z: typeof actif) => {
      actif = z; Object.assign(ctx, { activeAreaId: z.id, vertices: z.vertices, centroid: z.vertices[0], matrixResult: null, liveResult: null, neededAuto: true });
      grilles.contours.length = 0;
      m.recomputeMatrix(); opt.liveResolveFlat(); opt.buildMatrix([...z.vertices], FACTURE); opt.buildMatrix([...z.vertices], FACTURE);
      return { grilles: [...grilles.contours], resultat: JSON.stringify([ctx.matrixResult, ctx.liveResult]) };
    };
    const premiere = activer(zones[0]);
    activer(zones[1]);
    const retour = activer(zones[0]);
    expect(premiere.grilles.length).toBeGreaterThan(0);
    expect(premiere.grilles.length).toBe(new Set(premiere.grilles).size); // une grille par contour distinct, jamais par candidat
    expect(retour.grilles).toEqual([]);
    expect(retour.resultat).toBe(premiere.resultat);
  }, 30_000); // trois activations réelles (pavage de 30 obstacles compris) : ~7 s sous jsdom
});

// Lot 65 — après le lot 64, l'activation de la Zone 1 coûtait encore ~2,8 s, dont la moitié en `distToSegment` : chaque sonde
// du pavage était testée contre CHAQUE obstacle (dedans, puis distance à ses 4 arêtes). Le pré-test par boîte englobante
// (élargie du dégagement) écarte les obstacles hors de portée : moins de tests exacts, un balayage identique au chiffre près.
describe('Lot 65 — le pré-test par boîte englobante ne change aucun chiffre du balayage', () => {
  it.each([
    cas[2],
    { nom: 'Zone 1 : 24 × 14 m, 30 obstacles dégagés à 0,3 m', toit: ZONE1.vertices, retraits: undefined, debord: 0, obstacles: ZONE1.anneaux, degagements: ZONE1.anneaux.map(() => 0.3) },
  ])('$nom : moins de tests exacts, balayage identique avec et sans pré-test', ({ toit, retraits, debord, obstacles, degagements }) => {
    const balayer = (sansPreTest: boolean) => {
      Object.assign(grilles, { distances: 0, sansPreTest });
      try {
        const r = fineGridMatrixV6(toit, LAT, FACTURE, obstacles, { yieldFn: () => null, overhangM: debord, obstructionClearancesM: degagements, setbacksM: retraits, optimisation: null });
        return { r, distances: grilles.distances };
      } finally { grilles.sansPreTest = false; }
    };
    const sans = balayer(true);
    const avec = balayer(false);
    expect(avec.distances).toBeLessThan(sans.distances);
    expect(avec.r).toStrictEqual(sans.r);
  });
});

describe('UN-CHIFFRE-CONSTRUCTEUR — le comparatif ne contredit pas la carte de la pose posée', () => {
  const production = (tr: Element) => (tr.querySelectorAll('td')[3].textContent ?? '').replace(/\s+/g, ' ').trim();
  const poser = (ctx: Ctx, carteProd: string) => {
    const w = ctx.matrixResult!.winner;
    Object.assign(ctx, {
      opts: { chiffrage: {} },
      configAffichee: { family: w.family, tiltDeg: w.tiltDeg, azimuthDeg: w.azimuthDeg, grid: { panelOrientation: w.orientation } },
      carteAffichee: { count: w.placedCount },
    });
    document.body.insertAdjacentHTML('beforeend', `<dd id="rp9-reco-prod">${carteProd}</dd>`);
  };

  it('ERP : la ligne posée reprend le chiffre et le mot de la carte, les autres se disent « estimation »', () => {
    const ctx = makeCtx();
    poser(ctx, '20 781 kWh/an<span> · simulation</span>');
    matrice(ctx).paintComparison();
    const [posee, ...autres] = Array.from(document.querySelectorAll('#rp9-compare tr'));
    expect(production(posee)).toBe('20 781 simulation');
    expect(autres.length).toBeGreaterThan(0);
    for (const tr of autres) expect(production(tr)).toMatch(/^[\d\s]+ estimation$/);
  });

  it('ERP : la carte sans chiffre ⇒ aucun chiffre sur la ligne posée', () => {
    const ctx = makeCtx();
    poser(ctx, '<span>—</span><span>production au prochain enregistrement</span>');
    matrice(ctx).paintComparison();
    expect(production(document.querySelector('#rp9-compare tr')!)).toBe('—');
  });

  it('page publique : la cellule reste le nombre seul', () => {
    const ctx = makeCtx();
    matrice(ctx).paintComparison();
    for (const tr of Array.from(document.querySelectorAll('#rp9-compare tr'))) expect(production(tr)).toMatch(/^[\d\s]+$/);
  });
});

// Rejeu du lot (point A) — la composition RÉELLE (solveur vivant, matrice, carte) : la pose posée d'après le solveur n'écrit
// pas `configAffichee`, et le comparatif n'avait alors AUCUNE ligne « simulation ».
describe('UN-CHIFFRE-CONSTRUCTEUR — composition réelle : le comparatif porte la pose de la carte', () => {
  const texte = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const lignes = () => Array.from(document.querySelectorAll('#rp9-compare tr')).map((tr) => Array.from(tr.querySelectorAll('td'), texte));
  const composer = () => {
    document.body.innerHTML = '<dd id="rp9-reco-prod"></dd><dd id="rp9-reco-kwc"></dd><dd id="rp9-reco-panels"></dd><div id="rp9-variants"></div>'
      + '<div id="rp9-compare-wrap" hidden><table><tbody id="rp9-compare"></tbody></table></div>';
    const pan = { id: 'z1', label: 'Zone 1', vertices: TOIT, obstacles: [], roofType: 'flat' };
    const ctx = {
      rec: { targetAnnualKwh: 12000 }, closed: true, vertices: TOIT, roofType: 'flat', areas: [pan], activeAreaId: 'z1', activeArea: () => pan,
      opts: { chiffrage: { simulation: { p50_kwh: 20781, a_jour: true } } }, dom: {}, centroid: TOIT[0], centroidLat: LAT, pinned: new Set(),
      sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' }, v4YieldCache: new Map(), overhangM: 0,
      documentRelu: null, batiments: [], environment: [], shadeObstructions: [], obstacles: [], neededAuto: false, neededPanels: 8,
      devisMode: true, layoutState: null, freeMode: false, layoutPlan: null, matrixSort: { key: 'annualKwh', dir: 'desc' }, matrixFilter: 'all',
    } as unknown as Ctx;
    const partage = { obstructionRings: () => [], obstructionClearances: () => [] };
    let m: ReturnType<typeof createMatrix>;
    const deps = { renderScene: () => {}, paintComparison: () => m.paintComparison(), highlightRow: (id: string | null) => m.highlightRow(id),
      syncProductionWindow: () => {}, prefillLead: () => {}, syncChips: () => {}, renderMatrixOptimumCard: () => {}, monthlyBill: () => FACTURE, setStatus: () => {}, ...partage };
    const opt = createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]);
    m = createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => FACTURE, ...partage });
    m.recomputeMatrix();
    opt.liveResolveFlat();
    return { ctx, opt, m };
  };
  const carte = () => String((document.getElementById('rp9-reco-panels')!.textContent ?? '').split(/[ ×]/)[0]);
  const verifier = (ligne: string[]) => {
    expect(ligne[1]).toBe(carte());
    expect(ligne[3]).toBe('20 781 simulation');
  };

  it('pose posée par le solveur : UNE ligne la porte, avec le chiffre de la carte', () => {
    composer();
    const toutes = lignes();
    const dites = toutes.filter((l) => l[3].endsWith('simulation'));
    expect(dites).toHaveLength(1);
    verifier(dites[0]);
    for (const l of toutes.filter((x) => x !== dites[0])) expect(l[3]).not.toContain('simulation');
  });

  it('pose absente des candidats (besoin changé après le balayage) : une ligne « Pose actuelle », une seule', () => {
    const { ctx, opt } = composer();
    ctx.neededPanels = 17;
    opt.liveResolveFlat();
    opt.liveResolveFlat();
    const dites = lignes().filter((l) => l[3].endsWith('simulation'));
    expect(dites).toHaveLength(1);
    expect(dites[0][0]).toBe('Pose actuelle');
    expect(dites[0][2]).toBe(texte(document.getElementById('rp9-reco-kwc')).replace(' kWc', ''));
    verifier(dites[0]);
  });

  it('« Couvre le besoin » : une carte d’un autre nombre n’est pas la pose posée', () => {
    const { ctx, opt } = composer();
    for (const besoin of [17, 22, 30]) { // à 30, la carte « Couvre le besoin » en propose 34
      ctx.neededPanels = besoin;
      opt.liveResolveFlat();
      for (const bouton of Array.from(document.querySelectorAll<HTMLElement>('[data-variant][aria-pressed="true"]'))) {
        // figures ET phrase : « 30 panneaux … » suivi de « 34 panneaux suffisent » est le défaut
        expect(new Set(Array.from(texte(bouton).matchAll(/(\d+) panneaux/g), (x) => x[1]))).toEqual(new Set([carte()]));
      }
    }
    expect(document.querySelector('[data-variant]')).not.toBeNull();
  });
});

// Lot 69 (D4) — un seul chiffre : sur un L, la pose par ailes loge plus que la meilleure ligne du tableau.
describe('« Recommandé » ne contredit jamais la pose automatique', () => {
  it('L où les ailes gagnent : aucune ligne « Recommandé » (ni phrase) ne porte moins que ce qui est posé', async () => {
    const m = (Math.PI / 180) * WGS84_RADIUS;
    const l = [[0, 0], [16, 0], [16, 7], [9, 7], [9, 12], [0, 12]].map(([x, y]) => [-7.6 + x / (m * Math.cos((LAT * Math.PI) / 180)), LAT + y / m] as LngLat);
    document.body.innerHTML = '<table><tbody id="rp9-compare"></tbody></table>';
    const pan = { id: 'z1', label: 'Pan A', vertices: l, obstacles: [], roofType: 'flat', neededPanels: 0, neededAuto: true };
    const ctx = {
      ...makeCtx(), vertices: l, matrixResult: null, rec: { targetAnnualKwh: 1e6 }, areas: [pan], activeAreaId: 'z1', activeArea: () => pan,
      opts: { rendementPvgis: null }, dom: {}, centroid: l[0], pinned: new Set(), overhangM: 0, documentRelu: null,
      sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' }, batiments: [], environment: [],
      shadeObstructions: [], obstacles: [], neededAuto: true, neededPanels: 0, layoutPlan: null,
    } as unknown as Ctx;
    let posee = 0;
    const tableau = createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => 100000, obstructionRings: () => [] });
    const deps = {
      renderScene: (...a: unknown[]) => { posee = a[4] as number; }, paintComparison: tableau.paintComparison, highlightRow: () => {}, syncProductionWindow: () => {},
      prefillLead: () => {}, syncChips: () => {}, renderMatrixOptimumCard: () => {}, monthlyBill: () => 100000, factureCarte: () => 100000,
      obstructionRings: () => [], setStatus: () => {},
    };
    await createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]).computeMatrixPvgis();
    expect(posee, 'les ailes doivent gagner sur ce L').toBeGreaterThan(ctx.matrixResult!.winner.placedCount);
    expect(Array.from(document.querySelectorAll<HTMLElement>('.rp9-reco-ligne')).filter((e) => !e.hidden)).toHaveLength(0);
    // lot 69 (O2) — quand aucune ligne n'est recommandée, une phrase dit pourquoi, avec le nombre réellement posé
    const raison = document.querySelector<HTMLElement>('.rp9-reco-absente')!;
    expect(raison.hidden).toBe(false);
    expect(raison.textContent).toContain(`le remplissage automatique pose ${posee} panneaux`);
  }, 120000);

  it('L — cliquer la puce d’objectif ne perd pas le badge : il est recalculé avec la matrice', () => {
    const m = (Math.PI / 180) * WGS84_RADIUS;
    const l = [[0, 0], [16, 0], [16, 7], [9, 7], [9, 12], [0, 12]].map(([x, y]) => [-7.6 + x / (m * Math.cos((LAT * Math.PI) / 180)), LAT + y / m] as LngLat);
    document.body.innerHTML = '<div id="rp9-compare-wrap"><table><tbody id="rp9-compare"></tbody></table></div>';
    const ctx = { ...makeCtx(), vertices: l, matrixResult: null } as unknown as Ctx;
    const tableau = createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => 100000, obstructionRings: () => [] });
    tableau.recomputeMatrix();
    ctx.poseAuto = ctx.matrixResult!.winner.placedCount; // ce que la résolution vivante a posé
    accorderRecommandee(ctx);
    const visibles = () => Array.from(document.querySelectorAll<HTMLElement>('.rp9-reco-ligne')).filter((e) => !e.hidden).length;
    expect(visibles()).toBe(1);
    const puce = () => document.querySelector<HTMLButtonElement>('#rp9-cible button[data-cible]')!;
    puce().click();
    expect(visibles()).toBe(ctx.matrixResult!.winner.placedCount === ctx.poseAuto ? 1 : 0);
    puce().click(); // objectif retiré : le classement d'avant revient
    expect(visibles()).toBe(1);
    expect(document.querySelector<HTMLElement>('.rp9-reco-absente')!.hidden).toBe(true);
  }, 120000);
});
