// @vitest-environment jsdom
//
// CALX112/113/116 — lane LAYOUT (rp11/layoutEditor.ts, rp11/freeMode.ts).
//
// Ces trois tâches ajoutent des GESTES au placement libre (dupliquer, symétriser) et à la
// sélection (lasso) — elles vivent DANS `createLayoutEditor`, qui a besoin d'une carte
// MapLibre + d'un `Ctx` pour se construire. Ce fichier fournit le harnais minimal (mêmes
// conventions que les autres tests roofPro11 : `ctx` partiel typé `as unknown as Ctx`, seuls
// les champs lus sont fournis — cf. `prefill.test.ts`).
//
// CONVENTION DE REPÈRE DES FIXTURES : `pack.azimuthDeg = 0` donne, par `geomAxes(0)`,
// u = [-1, 0] et s = [0, 1] EXACTEMENT (sin/cos de 0, aucun bruit flottant) — donc dans ce
// fichier, et SEULEMENT ici : coordonnée u ≡ −(x ENU), coordonnée v ≡ y ENU. Un panneau
// « posé à l'abscisse u » a donc son centre ENU en `cx = -u, cy = v`.
import { describe, expect, it, vi } from 'vitest';
import { occupiedCount } from '../../lib/layoutVariability'; // ACAL891
import { createLayoutEditor } from './layoutEditor';
import { creerBarreSelection } from './barreSelection';
import { creerAnnulerAtelier } from './annulerAtelier';
import { glisserAimante } from './reperesAlignement';
import { DEFAULT_FREE_MARGINS, auSensChoisi, freeGeomFrom } from './freeMode';
import { type Ctx } from './context';
import { type LayoutPlan } from './types';
import { createLayoutState } from '../../lib/layoutVariability';
import { addFreePanel, placeFreePanels, type FreePanel } from '../../lib/freeLayout';
import { carteEditeurFactice, depsEditeur, rectRing } from './harnaisAtelier';
import { viderCollage } from './collage'; // ACAL553
import { afficherCauseGlisse, natureSilhouette, placerBulleCause, silhouetteDuLot, silhouetteGeoJSON, peindreSilhouette, texteDeMesure, zoneLibreDe, zoneVisibleDe, Z_CAUSE_GLISSE } from './silhouetteGlisse'; // ACAL551
import { margesCarte, retenirMargesCarte } from './zoneLibre'; // ACAL551 (reprise)
import type { FreeCheck, FreeGeom } from '../../lib/freeLayout'; // ACAL551
import { enregistrerAtelier, exempleRoofLayoutV2, ouvrirAtelier } from './harnaisDocument'; // ACAL549
import { reinitialiserNumerotation } from './numerotation'; // ACAL549
import { mentionDoublons, signalerPansSuperposes } from './panneauxEnDouble'; // P102-01
import { poserPlansEnregistres } from './poseEnregistree'; // P102-01
import { serializeLayout } from './prefill'; // ACAL1528 — le document relu après un collage
import { packFlushPlane } from '../../lib/estimatorBrainV3'; // Lot 69 (R1)
import { PANEL2_LONG_M, PANEL2_SHORT_M } from '../../lib/roofPro2'; // Lot 69 (R1)
import { packConfig } from '../../lib/estimatorBrainV2'; // Lot 69 — poses mélangées
import { solveLive } from '../../lib/estimatorBrainV7';
import { tenirPoseLibre } from './panExistant';
import { empreintePlan, ramenerAuxCentres, ramenerSiValide, resnapEnMasse } from './layoutResnap'; // Lot 69 (R1)
import { celluleDessinee, poseMasqueeSurCoque } from './poseMasquee';

/** Un contour CARRÉ centré sur l'origine ENU, de demi-côté `halfWidthM`. */
function squareRingENU(halfWidthM: number): [number, number][] {
  return [
    [-halfWidthM, -halfWidthM],
    [halfWidthM, -halfWidthM],
    [halfWidthM, halfWidthM],
    [-halfWidthM, halfWidthM],
  ];
}

/** Plan de pavage minimal : azimut 0 (repère exact, voir en-tête), panneau widthM × depthM. */
function makePlan(halfWidthM: number, widthM = 2, depthM = 1): LayoutPlan {
  return {
    pack: {
      origin: [-7.6, 33.5],
      ringENU: squareRingENU(halfWidthM),
      azimuthDeg: 0,
    },
    grid: {
      rowWidthM: widthM,
      footprintPerPanelM2: widthM * depthM,
      slopeLenM: depthM,
      panels: [], // vide : `renderLayoutPanel` sort tôt, aucun rendu de table requis ici
    },
    tiltDeg: 0,
    family: 'S',
    flush: false,
  } as unknown as LayoutPlan;
}

/** Carte MapLibre FACTICE : juste assez pour que `createLayoutEditor` se construise et que
 *  ses gestes de base (dragPan/curseur) ne lèvent rien. Le conteneur est attaché au DOM —
 *  sans quoi `document.getElementById` ne retrouverait JAMAIS l'échafaudage de secours que
 *  `buildFallbackLayoutDom` y insère (un nœud détaché n'est pas dans le document). */
function makeMap() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const boxZoomDisable = vi.fn();
  const boxZoomEnable = vi.fn();
  const map = carteEditeurFactice(container, { disable: boxZoomDisable, enable: boxZoomEnable });
  return { map, boxZoomDisable, boxZoomEnable };
}

const makeDeps = depsEditeur;

/** `ctx` PLACEMENT LIBRE minimal : mode libre actif d'entrée, un plan de pavage et les
 *  panneaux fournis déjà posés. Les tableaux (vertices/obstacles/areas) sont des refs
 *  STABLES réelles — `applyWorkshopSnapshot` (Ctrl+Z) les vide/repeuple en place. */
function makeFreeCtx(plan: LayoutPlan | null, panels: FreePanel[]): Ctx {
  return {
    layoutMode: true,
    closed: true,
    vertices: [],
    obstacles: [],
    areas: [],
    roofType: 'flat',
    pitchDeg: 0,
    facingAzimuthDeg: 0,
    facingManual: false,
    neededPanels: 0,
    layoutPlan: plan,
    layoutState: null,
    layoutSel: null,
    layoutOptimalCount: 0,
    freeMode: true,
    freeState: { panels },
  } as unknown as Ctx;
}

function buildFreeEditor(halfWidthM: number, panels: FreePanel[], widthM = 2, depthM = 1) {
  const { map, boxZoomDisable, boxZoomEnable } = makeMap();
  const ctx = makeFreeCtx(makePlan(halfWidthM, widthM, depthM), panels);
  const editor = createLayoutEditor(ctx, makeDeps(map));
  return { editor, ctx, boxZoomDisable, boxZoomEnable };
}

describe('CALX112 — dupliquerSelection', () => {
  it('4 modules dupliqués à 3 m donnent 8 modules, en UN SEUL pas d’historique (Ctrl+Z exact)', () => {
    // u = 0, 6, 12, 18 (rangée simple, v = 0) → cx = -u, cy = 0. Demi-côté du toit très
    // généreux : les copies décalées de +3 (u = 3, 9, 15, 21) tiennent largement dedans.
    const panels: FreePanel[] = [0, 6, 12, 18].map((u) => ({ cx: -u, cy: 0 }));
    const before = panels.map((p) => ({ ...p }));
    const { editor } = buildFreeEditor(40, panels);

    const ok = editor.dupliquerSelection([0, 1, 2, 3], 3);
    expect(ok).toBe(true);
    expect(editor.freePanels()).toHaveLength(8);

    // Les 4 copies sont bien décalées de 3 m le long de l'axe des rangées (u), donc de
    // -3 m en x ENU sous cette convention — et rien d'autre n'a bougé.
    const after = editor.freePanels();
    for (let i = 0; i < 4; i++) {
      expect(after[i]).toEqual(before[i]);
      expect(after[4 + i].cx).toBeCloseTo(before[i].cx - 3, 9);
      expect(after[4 + i].cy).toBeCloseTo(before[i].cy, 9);
    }

    // Ctrl+Z : UN SEUL pas d'historique annule TOUT le geste, à l'état EXACT d'avant.
    expect(editor.undo()).toBe(true);
    expect(editor.freePanels()).toEqual(before);
    expect(editor.undo()).toBe(false); // rien de plus à annuler : c'était un seul pas
  });

  it('une copie qui sortirait du toit est refusée EN BLOC, en nommant le motif — rien n’est copié', () => {
    const panels: FreePanel[] = [{ cx: -8.5, cy: 0 }]; // u = 8.5
    const { editor, ctx } = buildFreeEditor(10, panels);

    const ok = editor.dupliquerSelection([0], 5); // u → 13.5, hors du toit (demi-côté 10)
    expect(ok).toBe(false);
    expect(editor.freePanels()).toEqual(panels); // rien n'a bougé, rien n'a été copié

    const note = document.getElementById('rp9-layout-note');
    expect(note?.textContent).toContain('sortirait du toit');
    expect(ctx.freeState?.panels).toHaveLength(1);
  });

  it('un chevauchement avec un module existant est refusé, sans rien copier', () => {
    // Deux panneaux voisins ; dupliquer le premier à 6 m atterrirait EXACTEMENT sur le
    // second (u : 0→6, second déjà à u=6) → chevauchement.
    const panels: FreePanel[] = [
      { cx: 0, cy: 0 }, // u = 0
      { cx: -6, cy: 0 }, // u = 6
    ];
    const { editor } = buildFreeEditor(30, panels);

    const ok = editor.dupliquerSelection([0], 6);
    expect(ok).toBe(false);
    expect(editor.freePanels()).toEqual(panels);
    expect(document.getElementById('rp9-layout-note')?.textContent).toContain('chevaucherait');
  });

  it('le bouton « Dupliquer » reste inactif tant qu’aucun pas > 0 n’est saisi', () => {
    const panels: FreePanel[] = [{ cx: 0, cy: 0 }];
    buildFreeEditor(20, panels);
    const btn = document.getElementById('rp9-free-dup-btn') as HTMLButtonElement | null;
    const input = document.getElementById('rp9-free-dup-step') as HTMLInputElement | null;
    expect(btn).not.toBeNull();
    expect(btn!.disabled).toBe(true);
    input!.value = '300';
    input!.dispatchEvent(new Event('input'));
    expect(btn!.disabled).toBe(false);
    input!.value = '';
    input!.dispatchEvent(new Event('input'));
    expect(btn!.disabled).toBe(true);
  });
});

describe('CALX113 — symetriserSelection', () => {
  it('symétrie appliquée deux fois de suite rend l’état initial à 10⁻⁹ près', () => {
    const panels: FreePanel[] = [{ cx: -5, cy: 0 }]; // u = 5, v = 0
    const before = panels.map((p) => ({ ...p }));
    const { editor } = buildFreeEditor(20, panels);

    // Axe = la droite u = 0 (deux points ENU distincts sur x = 0, cf. l'en-tête du fichier).
    const axis = { a: [0, -5] as [number, number], b: [0, 5] as [number, number] };

    expect(editor.symetriserSelection([0], axis)).toBe(true);
    const mirrored = editor.freePanels()[0];
    expect(mirrored.cx).toBeCloseTo(5, 9); // u = -5 → cx = 5
    expect(mirrored.angleDeg).toBeCloseTo(180, 9); // orientation réfléchie AVEC le centre

    expect(editor.symetriserSelection([0], axis)).toBe(true);
    const back = editor.freePanels()[0];
    expect(back.cx).toBeCloseTo(before[0].cx, 9);
    expect(back.cy).toBeCloseTo(before[0].cy, 9);
    expect(((back.angleDeg ?? 0) % 360 + 360) % 360).toBeCloseTo(0, 9);
  });

  it('un module dont l’image sortirait du posable fait refuser le geste ENTIER, en nommant le motif', () => {
    const panels: FreePanel[] = [{ cx: -8.5, cy: 0 }]; // u = 8.5
    const before = panels.map((p) => ({ ...p }));
    const { editor } = buildFreeEditor(10, panels);

    // Axe vertical à u = 10 (bord du toit) : l'image part à u = 11.5, hors du posable.
    const axis = { a: [-10, -5] as [number, number], b: [-10, 5] as [number, number] };
    const ok = editor.symetriserSelection([0], axis);
    expect(ok).toBe(false);
    expect(editor.freePanels()).toEqual(before); // tout ou rien : rien n'a bougé

    const note = document.getElementById('rp9-layout-note');
    expect(note?.textContent).toContain('sortirait du toit');
  });

  it('deux points confondus ne définissent aucun axe : le geste est refusé sans rien muter', () => {
    const panels: FreePanel[] = [{ cx: -5, cy: 0 }];
    const { editor } = buildFreeEditor(20, panels);
    const same = [1, 1] as [number, number];
    expect(editor.symetriserSelection([0], { a: same, b: same })).toBe(false);
    expect(editor.freePanels()).toEqual(panels);
  });
});

describe('CALX116 — panelsInLasso', () => {
  // Anneau en « L » (concave) : bande basse [0,10]×[0,4] + colonne droite [4,10]×[4,10].
  // Sa boîte ENGLOBANTE est le carré [0,10]×[0,10] tout entier — un panneau posé dans le
  // coin NON couvert (l'encoche haut-gauche) doit donc être retenu par la boîte mais PAS
  // par l'anneau réel : c'est exactement la garantie que le lasso doit apporter.
  const LASSO_RING: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [4, 10],
    [4, 4],
    [0, 4],
  ];

  it('retient les modules de la poche, PAS ceux de la boîte englobante (placement libre)', () => {
    const panels: FreePanel[] = [
      { cx: 2, cy: 7 }, // dans l'ENCOCHE (boîte englobante seulement) — à exclure
      { cx: 7, cy: 7 }, // dans la colonne droite — à retenir
      { cx: 2, cy: 2 }, // dans la bande basse — à retenir
    ];
    const { editor } = buildFreeEditor(20, panels);
    expect(editor.panelsInLasso(LASSO_RING)).toEqual([1, 2]);
  });

  it('même garantie en mode lattice (emplacements validés)', () => {
    const { map } = makeMap();
    const ctx = makeFreeCtx(makePlan(20), []);
    ctx.freeMode = false;
    ctx.layoutState = createLayoutState([{ cx: 2, cy: 7 }, { cx: 7, cy: 7 }, { cx: 2, cy: 2 }], 3);
    const editor = createLayoutEditor(ctx, makeDeps(map));
    expect(editor.panelsInLasso(LASSO_RING)).toEqual([1, 2]);
  });

  it('anneau dégénéré (< 3 points) ⇒ aucune sélection, jamais une exception', () => {
    const { editor } = buildFreeEditor(20, [{ cx: 1, cy: 1 }]);
    expect(editor.panelsInLasso([[0, 0], [1, 1]])).toEqual([]);
  });

  it('la bascule cadre/lasso est une puce du module, par défaut sur CADRE', () => {
    const { editor } = buildFreeEditor(20, []);
    expect(editor.isLassoMode()).toBe(false);
    const btn = document.getElementById('rp9-layout-lasso') as HTMLButtonElement | null;
    expect(btn).not.toBeNull();
    expect(btn!.getAttribute('aria-pressed')).toBe('false');
    btn!.click();
    expect(editor.isLassoMode()).toBe(true);
    expect(btn!.getAttribute('aria-pressed')).toBe('true');
  });

  it('ACAL869 — le Lasso injecté va DANS le volet « Réglages avancés » : 5 boutons hors volet après injection', () => {
    document.body.innerHTML = '<div id="rp9-layout-window"><div id="rp9-layout-panel">'
      + ['fill', 'select', 'clear-sel', 'undo', 'redo'].map((i) => `<button type="button" id="rp9-layout-${i}"></button>`).join('')
      + '<details id="rp9-layout-avance"><summary>Réglages avancés</summary><div></div></details></div></div>';
    const { map } = makeMap();
    createLayoutEditor(makeFreeCtx(makePlan(20), []), makeDeps(map));
    const hors = [...document.querySelectorAll('#rp9-layout-panel button')].filter((b) => !b.closest('#rp9-layout-avance'));
    expect(hors.map((b) => b.id)).toHaveLength(5);
    expect(document.getElementById('rp9-layout-lasso')!.closest('#rp9-layout-avance')).not.toBeNull();
    document.body.innerHTML = '';
  });

  it('le box-zoom MapLibre reste désactivé (piège documenté layoutEditor.ts:309-318) — jamais réactivé par ce module', () => {
    const { boxZoomDisable, boxZoomEnable } = buildFreeEditor(20, []);
    expect(boxZoomDisable).toHaveBeenCalledTimes(1);
    expect(boxZoomEnable).not.toHaveBeenCalled();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ACAL28 — `hydrateLayout` en mode LIBRE repose la face E/O enregistrée (chevrons dos à
// dos conservés), comme l'entrée en mode libre (`enterFreeMode`).
// ═══════════════════════════════════════════════════════════════════════════════
describe('ACAL28 — hydrateLayout free conserve face E/W', () => {
  it('hydrateLayout free conserve face E/W', () => {
    const { map } = makeMap();
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = [
      { cx: 0, cy: 0 },
      { cx: -3, cy: 0 },
    ];
    const ctx = makeFreeCtx(plan, []);
    (ctx as unknown as { freeMode: boolean; freeState: unknown }).freeMode = false;
    (ctx as unknown as { freeMode: boolean; freeState: unknown }).freeState = null;
    const editor = createLayoutEditor(ctx, makeDeps(map));
    const enregistres = [
      { cx: 0, cy: 0, face: 'E' as const },
      { cx: -3, cy: 0, face: 'W' as const },
      { cx: -6, cy: 0 },
    ];
    expect(editor.hydrateLayout(enregistres, [-7.6, 33.5], 'free')).toBe(true);
    const reposes = editor.freePanels();
    expect(reposes.map((p) => p.face)).toEqual(['E', 'W', undefined]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Lot 22 (reprise pose libre) — le placement libre appartient à SON pan. « Voir » un autre
// pan rejouait `recalc` avec les panneaux libres du pan quitté (`occupiedCenters`), les
// reposait sur le nouveau pan et figeait le sens du nouveau pan (`reenterCustomLayout`).
// On rejoue ici l'ordre réel de `selectArea` → `loadArea` → `recalc` → `hydrateLayout`.
// ═══════════════════════════════════════════════════════════════════════════════
describe('Lot 22 (reprise pose libre) — le placement libre appartient à son pan', () => {
  it('passer de A (libre) à B ne porte ni les panneaux ni la géométrie figée de A ; revenir sur A la retrouve intacte', () => {
    const { map } = makeMap();
    const planA = makePlan(40);
    (planA.grid as unknown as { panels: unknown[] }).panels = [{ cx: 0, cy: 0 }, { cx: -3, cy: 0 }];
    const planB = makePlan(15);
    (planB.grid as unknown as { panels: unknown[] }).panels = [{ cx: 4, cy: 4 }];
    const ctx = makeFreeCtx(planA, []) as unknown as Ctx & Record<string, unknown>;
    Object.assign(ctx, { freeMode: false, freeState: null, layoutMode: false, activeAreaId: 'A' });
    const editor = createLayoutEditor(ctx, makeDeps(map));
    const poseA = [{ cx: 0.4, cy: 0.3 }, { cx: -3.2, cy: 0.1 }, { cx: -7.1, cy: 2.5 }];
    const figeeA = { areaId: 'A', sens: 'portrait' as const, tiltDeg: 10 };
    ctx.poseLibreFigee = figeeA;
    expect(editor.hydrateLayout(poseA, [-7.6, 33.5], 'free')).toBe(true);
    expect(editor.isFreeMode()).toBe(true);

    // « Voir » B : `loadArea` remet la lattice à zéro, pose la géométrie enregistrée de B (aucune : B n'est pas libre),
    // puis `recalc` capture les centres posés, re-pave B et re-entre la disposition.
    ctx.activeAreaId = 'B';
    Object.assign(ctx, { layoutState: null, layoutPlan: planB, poseLibreFigee: null });
    const prev = editor.occupiedCenters();
    expect(prev).toEqual([]); // rien du pan A ne part vers B
    editor.reenterCustomLayout(prev, planA.pack.origin);
    expect(editor.isFreeMode()).toBe(false);
    expect(ctx.freeState).toBeNull();
    expect(editor.freePanels()).toEqual([]);
    expect(ctx.poseLibreFigee).toBeNull(); // le sens de B n'est pas figé par la pose de A

    // Retour sur A : sa pose libre enregistrée revient telle quelle, avec SA géométrie figée.
    ctx.activeAreaId = 'A';
    Object.assign(ctx, { layoutState: null, layoutPlan: planA, poseLibreFigee: figeeA });
    expect(editor.occupiedCenters()).toEqual([]);
    expect(editor.hydrateLayout(poseA, [-7.6, 33.5], 'free')).toBe(true);
    expect(editor.freePanels().map((p) => [p.cx, p.cy])).toEqual(poseA.map((p) => [p.cx, p.cy]));
    expect(ctx.poseLibreFigee).toEqual(figeeA);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Lot 69 (reprise, Q5) — un recalcul qui n'est pas un geste de pose (facture, section du Rail) pendant que l'éditeur
// est ouvert ne déplace plus une rangée : la lattice re-pavée a un pas de 1,0 m, la pose en cours tient ses rangées à
// 0 et 1,12 m. Re-snap seul : la seconde rangée tombe à 1,0 (écart 0,12). Avec `ramener` : elle reste à 1,12.
// ═══════════════════════════════════════════════════════════════════════════════
describe('Lot 69 (reprise, Q5) — re-entrer la pose sans geste ne la déplace pas', () => {
  const douze = Array.from({ length: 12 }, (_, i) => ({ cx: (i % 4) * 1.2, cy: Math.floor(i / 4) * 1.0 }));
  const enCours = [0, 1.12].flatMap((cy) => [0, 1.2, 2.4, 3.6].map((cx) => ({ cx, cy })));
  // Lot 69 (R1) — `planAvant` : le plan d'avant le recalcul (null = geste de pose). 'meme' : même empreinte (la facture
  // ne change que le pas) ; 'autreOrigine' : le pan a bougé.
  function reentrer(avant: 'geste' | 'meme' | 'autreOrigine', origineAvant: readonly [number, number]) {
    const { map } = makeMap();
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = douze.map((c) => ({ ...c }));
    const planAvant = avant === 'geste' ? null : (structuredClone(plan) as LayoutPlan);
    if (planAvant && avant === 'autreOrigine') (planAvant.pack as { origin: [number, number] }).origin = [-7.7, 33.6];
    const ctx = makeFreeCtx(plan, []) as unknown as Ctx & Record<string, unknown>;
    Object.assign(ctx, { freeMode: false, freeState: null, layoutMode: true, layoutState: null, activeAreaId: 'A' });
    const editor = createLayoutEditor(ctx, makeDeps(map));
    editor.reenterCustomLayout(enCours, origineAvant, planAvant);
    const rangees = [...new Set(editor.occupiedCenters().map((c) => Math.round(c.cy * 100) / 100))].sort((x, y) => x - y);
    return { rangees, n: editor.occupiedCenters().length, plan: ctx.layoutPlan as LayoutPlan };
  }

  it('re-snap seul (geste de pose) : la seconde rangée glisse de 12 cm — le défaut que `ramener` corrige', () => {
    const r = reentrer('geste', [-7.6, 33.5]);
    expect(r.n).toBe(8);
    expect(r.rangees).toEqual([0, 1]);
    expect(Math.abs(1.12 - r.rangees[1])).toBeCloseTo(0.12, 6);
  });

  it('recalcul sans geste, plan de même empreinte (saisie de facture) : rien ne bouge, rangées à 0 et 1,12', () => {
    const r = reentrer('meme', [-7.6, 33.5]);
    expect(r.n).toBe(8);
    expect(r.rangees).toEqual([0, 1.12]);
    expect(r.plan.grid.panels.filter((p) => Math.abs(p.cy - 1.12) < 1e-9)).toHaveLength(4);
  });

  it('origine du plan changée : rien n\'est ramené (les centres ne sont plus dans le même repère)', () => {
    const r = reentrer('autreOrigine', [-7.7, 33.6]);
    expect(r.rangees).toEqual([0, 1]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Lot 69 (contre-vérification, R1) — la pente change pendant que l'éditeur est ouvert, puis un recalcul SANS geste
// (facture) re-entre la pose : l'origine du pan ne bouge pas, mais la profondeur en plan d'un panneau, si. Ramener
// chaque case à son ancien centre posait des rangées qui se chevauchent et des panneaux dans le retrait (mesuré
// 30° → 20° et 40° → 15°). Le plan d'empreinte changée garde le re-snap normal ; la garde par case refuse seule.
// ═══════════════════════════════════════════════════════════════════════════════
describe('Lot 69 (R1) — pente changée, recalcul sans geste : aucune case invalide', () => {
  const LAT = 33.59, LNG = -7.62, H = 6;
  const dLat = H / 111320, dLng = H / (111320 * Math.cos((LAT * Math.PI) / 180));
  const ring: [number, number][] = [[LNG - dLng, LAT - dLat], [LNG + dLng, LAT - dLat], [LNG + dLng, LAT + dLat], [LNG - dLng, LAT + dLat]];
  /** Le plan affleurant tel que l'optimiseur l'adapte (`flushToPack`). */
  function planFlush(pitchDeg: number): LayoutPlan {
    const fp = packFlushPlane({ ring, pitchDeg, facingAzimuthDeg: 180 });
    const fg = fp.best;
    const portrait = fg.orientation === 'portrait';
    return {
      pack: { origin: fp.origin, ringENU: fp.ringENU, azimuthDeg: fp.facingAzimuthDeg, tiltDeg: fp.pitchDeg, family: 'south', areaM2: fp.areaM2, usableAreaM2: fp.usableAreaM2 },
      grid: {
        panelOrientation: fg.orientation, count: fg.count, kwc: fg.kwc, rowPitchM: fg.rowPitchM, panels: fg.panels.map((p) => ({ ...p })),
        slopeLenM: portrait ? PANEL2_LONG_M : PANEL2_SHORT_M, rowWidthM: portrait ? PANEL2_SHORT_M : PANEL2_LONG_M, footprintPerPanelM2: fg.footprintPerPanelM2,
      },
      tiltDeg: fp.pitchDeg, family: 'south', flush: true,
    } as unknown as LayoutPlan;
  }
  /** Le plus grand chevauchement entre deux cases d'une même colonne (m), 0 si aucun. */
  function chevauchement(plan: LayoutPlan, centres: { cx: number; cy: number }[]): number {
    const g = freeGeomFrom(plan, [])!;
    const cols = new Map<number, number[]>();
    for (const c of centres) {
      const k = Math.round((c.cx * g.u[0] + c.cy * g.u[1]) * 1000);
      cols.set(k, [...(cols.get(k) ?? []), c.cx * g.s[0] + c.cy * g.s[1]]);
    }
    let pire = 0;
    for (const vs of cols.values()) {
      vs.sort((a, b) => a - b);
      for (let i = 1; i < vs.length; i++) pire = Math.max(pire, g.depthM - (vs[i] - vs[i - 1]));
    }
    return pire;
  }
  function reentrer(avant: LayoutPlan | null, apres: LayoutPlan, centres: { cx: number; cy: number }[]) {
    const { map } = makeMap();
    const ctx = makeFreeCtx(apres, []) as unknown as Ctx & Record<string, unknown>;
    Object.assign(ctx, { freeMode: false, freeState: null, layoutMode: true, layoutState: null, activeAreaId: 'A' });
    const editor = createLayoutEditor(ctx, makeDeps(map));
    editor.reenterCustomLayout(centres, apres.pack.origin, avant);
    return editor.occupiedCenters().map((c) => [Math.round(c.cx * 1000), Math.round(c.cy * 1000)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }

  it.each([[30, 20], [40, 15]])('%i° → %i° : même pose que le re-snap normal, aucune rangée chevauchée, aucune case hors pavage', (de, vers) => {
    const A = planFlush(de), B = planFlush(vers);
    expect(B.pack.origin).toEqual(A.pack.origin); // l'origine ne bouge pas : l'ancienne garde laissait ramener
    expect(empreintePlan(B)).not.toBe(empreintePlan(A));
    const centres = A.grid.panels.map((p) => ({ cx: p.cx, cy: p.cy }));
    // Le défaut tel que mesuré : ramener sans contrôle chevauche les rangées.
    const cellsBrut = B.grid.panels.map((p, index) => ({ index, cx: p.cx, cy: p.cy }));
    const reposesBrut = resnapEnMasse(cellsBrut, centres);
    ramenerAuxCentres(B, cellsBrut, centres, reposesBrut);
    expect(chevauchement(B, reposesBrut.map((i) => cellsBrut[i]))).toBeGreaterThan(0.02);
    // La garde par case, seule, refuse aussi ce retour (cases intactes).
    const cells = B.grid.panels.map((p, index) => ({ index, cx: p.cx, cy: p.cy }));
    const avantGarde = cells.map((c) => ({ ...c }));
    const g = freeGeomFrom(B, [])!;
    expect(ramenerSiValide(B, cells, centres, resnapEnMasse(cells, centres), { u: g.u, s: g.s, depthM: g.depthM, rowPitchM: B.grid.rowPitchM })).toBeNull();
    expect(cells).toEqual(avantGarde);
    // Le recalcul sans geste rend exactement le re-snap normal : chaque case est une case du pavage neuf.
    const sansGeste = reentrer(A, B, centres);
    expect(sansGeste).toEqual(reentrer(null, B, centres));
    const pavage = new Set(B.grid.panels.map((p) => `${Math.round(p.cx * 1000)},${Math.round(p.cy * 1000)}`));
    expect(sansGeste.every(([x, y]) => pavage.has(`${x},${y}`))).toBe(true);
    expect(chevauchement(B, sansGeste.map(([x, y]) => ({ cx: x / 1000, cy: y / 1000 })))).toBeLessThanOrEqual(0.002);
  });

  it('saisie de facture sur le même plan affleurant : rien ne bouge', () => {
    const B = planFlush(20);
    const centres = B.grid.panels.slice(0, 6).map((p) => ({ cx: p.cx, cy: p.cy }));
    const attendu = centres.map((c) => [Math.round(c.cx * 1000), Math.round(c.cy * 1000)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    expect(reentrer(structuredClone(B), B, centres)).toEqual(attendu);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// R74-O3 — « N panneaux reposés à l'identique » dit la pose RELUE : la phrase se tait dès
// que la pose courante n'est plus celle-là (cible changée, re-pavage, pose disparue), au
// lieu de rester affichée sur un plan qui montre autre chose.
// ═══════════════════════════════════════════════════════════════════════════════
describe('R74-O3 — la note « reposés à l’identique » suit la pose courante', () => {
  const six = [0, -3, -6, -9, -12, -15].map((cx) => ({ cx, cy: 0 }));
  function editeurRelu(mode: 'lattice' | 'free') {
    document.body.innerHTML = '';
    const { map } = makeMap();
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = six.map((p) => ({ ...p }));
    const ctx = makeFreeCtx(plan, []);
    Object.assign(ctx, { freeMode: false, freeState: null, layoutOptimalCount: 6 });
    const editor = createLayoutEditor(ctx, makeDeps(map));
    expect(editor.hydrateLayout(six, [-7.6, 33.5], mode)).toBe(true);
    const note = () => document.getElementById('rp9-layout-note')?.textContent ?? '';
    return { editor, ctx, note };
  }

  it('grille : relue à 6, la cible passe à 5 (plan re-rendu) → la phrase des 6 se tait', () => {
    const { editor, ctx, note } = editeurRelu('lattice');
    expect(note()).toContain("Disposition du dossier rechargée — 6 panneaux reposés à l'identique.");
    editor.renderLayoutPanel(); // même pose : la phrase reste vraie, elle reste
    expect(note()).toContain('6 panneaux reposés');
    // « Panneaux à poser » = 5 : le rendu du gagnant remet l'état à zéro (scene3d.renderScene sans occupation).
    Object.assign(ctx, { layoutState: null, layoutOptimalCount: 5 });
    editor.renderLayoutPanel();
    expect(occupiedCount(ctx.layoutState!)).toBe(5);
    expect(note()).not.toContain('reposés à l');
  });

  it('grille : une case vidée sans note de geste → la phrase des 6 se tait', () => {
    const { editor, ctx, note } = editeurRelu('lattice');
    ctx.layoutState!.occupied.delete(5);
    editor.renderLayoutPanel();
    expect(note()).not.toContain('reposés à l');
  });

  it('libre : relu à 6, un panneau en moins → la phrase des 6 se tait', () => {
    const { editor, ctx, note } = editeurRelu('free');
    expect(note()).toContain('6 panneaux reposés');
    editor.renderLayoutPanel();
    expect(note()).toContain('6 panneaux reposés');
    ctx.freeState!.panels.pop();
    editor.renderLayoutPanel();
    expect(note()).not.toContain('reposés à l');
  });

  it('pose disparue (plan sans emplacement) → la phrase se tait', () => {
    const { editor, ctx, note } = editeurRelu('lattice');
    (ctx.layoutPlan!.grid as unknown as { panels: unknown[] }).panels = [];
    editor.renderLayoutPanel();
    expect(note()).not.toContain('reposés à l');
  });
});

// ACAL1330 — un calepinage rangé à 0 panneau se rouvre VIDE (D-ACAL-75, « rejouer ») : jamais avec
// l'occupation par défaut du gagnant (5 ici) sous un « Enregistré » qui dirait autre chose.
describe('ACAL1330 — une pose enregistrée vide se rejoue vide', () => {
  function monterVide() {
    document.body.innerHTML = '';
    const { map } = makeMap();
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = [0, -3, -6, -9, -12, -15].map((cx) => ({ cx, cy: 0 }));
    const ctx = makeFreeCtx(plan, []);
    Object.assign(ctx, { freeMode: false, freeState: null, layoutState: null, layoutOptimalCount: 5 });
    const editor = createLayoutEditor(ctx, makeDeps(map));
    const note = () => document.getElementById('rp9-layout-note')?.textContent ?? '';
    return { editor, ctx, note };
  }

  it('panels: [] → 0 case occupée, gardée au rendu suivant, et la note le dit', () => {
    const { editor, ctx, note } = monterVide();
    expect(editor.rejouerPoseEnregistree({ panels: [], origin: [-7.6, 33.5], mode: 'lattice' }, true)).toBe(true);
    expect(occupiedCount(ctx.layoutState!)).toBe(0);
    expect(note()).toContain('aucun panneau posé');
    editor.renderLayoutPanel();
    expect(occupiedCount(ctx.layoutState!)).toBe(0);
  });

  it('aucune géométrie enregistrée → rien de rejoué (le gagnant reste)', () => {
    const { editor } = monterVide();
    expect(editor.rejouerPoseEnregistree(undefined)).toBe(false);
    expect(editor.rejouerPoseEnregistree({ mode: 'lattice' })).toBe(false);
  });

  it('pose non vide → même chemin que hydrateLayout', () => {
    const { editor, ctx } = monterVide();
    expect(editor.rejouerPoseEnregistree({ panels: [{ cx: 0, cy: 0 }, { cx: -3, cy: 0 }], origin: [-7.6, 33.5] })).toBe(true);
    expect(occupiedCount(ctx.layoutState!)).toBe(2);
  });

  it('Lot 69 (reprise) : seul le rejeu pose le marqueur « pose rejouée » ; un geste de l’atelier, Annuler, ou rien de rejoué le retirent', () => {
    document.body.innerHTML = '';
    const { map } = makeMap();
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = [0, -3, -6, -9, -12, -15].map((cx) => ({ cx, cy: 0 }));
    const ctx = makeFreeCtx(plan, []);
    Object.assign(ctx, { freeMode: false, freeState: null, layoutState: null, layoutOptimalCount: 5 });
    let empreintesPrises = 0;
    const editor = createLayoutEditor(ctx, { ...makeDeps(map), empreintePoseVivante: () => `pose-${++empreintesPrises}` });
    expect(ctx.poseRejouee ?? null).toBeNull();
    expect(editor.rejouerPoseEnregistree({ panels: [{ cx: 0, cy: 0 }, { cx: -3, cy: 0 }], origin: [-7.6, 33.5] })).toBe(true);
    expect(ctx.poseRejouee).toBe('pose-1'); // l'empreinte est prise APRÈS le rejeu
    ctx.pushWorkshopHistory?.(); // un geste va toucher la pose
    expect(ctx.poseRejouee).toBeNull();
    expect(editor.rejouerPoseEnregistree({ panels: [{ cx: 0, cy: 0 }], origin: [-7.6, 33.5] })).toBe(true);
    expect(ctx.poseRejouee).toBe('pose-2');
    editor.undo(); // Annuler restaure une autre pose
    expect(ctx.poseRejouee).toBeNull();
    ctx.poseRejouee = 'reste';
    expect(editor.rejouerPoseEnregistree(undefined)).toBe(false); // rien de rejoué : rien n'est « intact »
    expect(ctx.poseRejouee).toBeNull();
  });
});

// ACAL411 — la barre Pivoter / Aligner / Répartir pilote les fonctions de sélection libre.
describe('ACAL411 — barre de sélection : aligner, répartir, pivoter', () => {
  function monterBarre(panels: FreePanel[]) {
    const { map } = makeMap();
    const ctx = makeFreeCtx(makePlan(40), panels);
    let barre: { rafraichir: () => void } | undefined;
    const editor = createLayoutEditor(ctx, { ...makeDeps(map), onSelectionChange: () => barre?.rafraichir() });
    const hote = document.createElement('div');
    document.body.appendChild(hote);
    const statuts: string[] = [];
    barre = creerBarreSelection({ hote: () => hote, editeur: editor, setStatus: (m) => void statuts.push(m) });
    const clic = (txt: string) =>
      [...hote.querySelectorAll('button')].find((b) => b.textContent === txt)!.click();
    return { editor, hote, statuts, clic };
  }

  it('« Aligner en rangée » met 3 centres sur la même coordonnée v, « Répartir » refuse à 2 panneaux', () => {
    const { editor, hote, statuts, clic } = monterBarre([
      { cx: 0, cy: 0 },
      { cx: -4, cy: 1.5 },
      { cx: -8, cy: -1 },
    ]);
    const barre = hote.querySelector('#rp9-barre-selection') as HTMLElement;
    expect(barre.style.display).toBe('none');
    editor.setSelection([0, 1, 2]);
    expect(barre.style.display).toBe('flex');
    clic('Aligner en rangée');
    const cys = editor.freePanels().map((p) => p.cy);
    expect(cys[1]).toBeCloseTo(cys[0], 9);
    expect(cys[2]).toBeCloseTo(cys[0], 9);
    expect(document.getElementById('rp9-layout-note')?.textContent).toContain('Aligné — 3 panneaux');
    editor.setSelection([0, 1]);
    clic('Répartir');
    expect(statuts.at(-1)).toContain('au moins 3 panneaux');
  });

  it('« Pivoter » lit un angle libre ; un angle illisible est refusé en nommant le champ', () => {
    const { editor, hote, statuts, clic } = monterBarre([{ cx: 0, cy: 0 }]);
    editor.setSelection([0]);
    (hote.querySelector('input') as HTMLInputElement).value = 'abc';
    clic('Pivoter');
    expect(statuts.at(-1)).toContain('angle');
    (hote.querySelector('input') as HTMLInputElement).value = '12,5';
    clic('Pivoter');
    expect(editor.freePanels()[0].angleDeg).toBeCloseTo(12.5, 9);
  });
});

// ACAL425 — aimantation et repères pendant le glissé libre.
describe('ACAL425 — glissé libre : colle au voisin à moins du seuil et publie un repère ; coupé par A', () => {
  const panels: FreePanel[] = [{ cx: 0, cy: 0 }, { cx: -2.05, cy: 0.03 }]; // u = 0 et 2,05 : 5 cm du collage
  function essai(actif: boolean, poserOk = true) {
    const { map } = makeMap();
    const plan = makePlan(40);
    const editor = createLayoutEditor(makeFreeCtx(plan, panels.map((p) => ({ ...p }))), makeDeps(map));
    const g = freeGeomFrom(plan, [])!;
    const poses: Array<[number, number]> = [];
    const segs: unknown[][] = [];
    const res = glisserAimante({
      actif, idx: 1, g, panels, anchor: { cx: -6, cy: 0 }, dx: 3.95, dy: 0.03,
      snap: editor.freeSnapCandidate,
      poser: (dx, dy) => {
        poses.push([dx, dy]);
        return { ok: poserOk || poses.length > 1 };
      },
      reperes: { afficher: (s) => void segs.push([...s]) },
    });
    return { res, poses, segs, g };
  }

  it('collé : la position vise u = 2 (bord à bord), un repère longe le bord commun', () => {
    const { poses, segs } = essai(true);
    expect(poses).toHaveLength(1);
    expect(poses[0][0]).toBeCloseTo(4, 9); // cx cible -2 depuis -6
    expect(segs.at(-1)).toHaveLength(1);
  });

  it('aimantation coupée : ni collage ni repère ; collage refusé par une contrainte dure : ignoré', () => {
    const coupe = essai(false);
    expect(coupe.poses).toEqual([[3.95, 0.03]]);
    expect(coupe.segs.at(-1)).toEqual([]);
    const dur = essai(true, false);
    expect(dur.poses).toHaveLength(2);
    expect(dur.poses[1]).toEqual([3.95, 0.03]);
    expect(dur.segs.at(-1)).toEqual([]);
  });

  it('marges par défaut (écart 2 cm, relâchable) : le collage garde l’écart, il est posé et publie un repère', () => {
    const { map } = makeMap();
    const plan = makePlan(40);
    const ctx = makeFreeCtx(plan, [{ cx: 0, cy: 0 }, { cx: -6, cy: 0 }]);
    const editor = createLayoutEditor(ctx, makeDeps(map));
    const g = freeGeomFrom(plan, [])!;
    const st = (ctx as unknown as { freeState: { panels: FreePanel[] } }).freeState;
    const segs: unknown[][] = [];
    const res = glisserAimante({
      actif: true, idx: 1, g, panels: st.panels, anchor: { cx: -6, cy: 0 }, dx: 3.95, dy: 0,
      snap: editor.freeSnapCandidate, marges: DEFAULT_FREE_MARGINS,
      poser: (dx, dy) => placeFreePanels(st, g, [{ index: 1, cx: -6 + dx, cy: dy }], DEFAULT_FREE_MARGINS),
      reperes: { afficher: (s) => void segs.push([...s]) },
    });
    expect(res.ok).toBe(true);
    expect(st.panels[1].cx).toBeCloseTo(-2.02, 9); // u = 2 + 0,02 : bord à bord + l'écart
    expect(segs.at(-1)).toHaveLength(1);
  });
});

// ACAL412 — Annuler / Rétablir joignables hors du panneau de disposition.
describe('ACAL412 — Ctrl+Z hors mode disposition restaure le sommet et redessine', () => {
  function monter() {
    const { map } = makeMap();
    const ctx = makeFreeCtx(makePlan(40), []);
    (ctx as unknown as { layoutMode: boolean }).layoutMode = false;
    (ctx as unknown as { vertices: [number, number][] }).vertices = [[0, 0], [1, 0], [1, 1]];
    const editor = createLayoutEditor(ctx, makeDeps(map));
    const redessins = vi.fn();
    const statuts: string[] = [];
    const a = creerAnnulerAtelier({
      ancre: null,
      editeur: editor,
      modeDisposition: () => Boolean(ctx.layoutMode && ctx.layoutState),
      apres: redessins,
      setStatus: (m) => void statuts.push(m),
      ctx, // ACAL1901 — le bouton de la barre passe par le même geste
    });
    return { ctx, a, redessins, statuts };
  }

  it('un sommet déplacé s’annule par Ctrl+Z puis se rétablit, avec redessin', () => {
    const { ctx, a, redessins } = monter();
    ctx.pushWorkshopHistory?.(); // photo AVANT le déplacement, comme obstaclesUi
    (ctx as unknown as { vertices: [number, number][] }).vertices = [[0, 0], [1, 0], [5, 5]];
    const evt = { key: 'z', ctrlKey: true, target: document.body, preventDefault: vi.fn() };
    expect(a.surFrappe(evt)).toBe(true);
    expect(evt.preventDefault).toHaveBeenCalled();
    expect(ctx.vertices[2]).toEqual([1, 1]);
    expect(redessins).toHaveBeenCalledTimes(1);
    expect(a.surFrappe({ key: 'y', ctrlKey: true, target: document.body })).toBe(true);
    expect(ctx.vertices[2]).toEqual([5, 5]);
  });

  it('rien à annuler : la touche reste au navigateur ; champ de saisie et mode disposition : intacts', () => {
    const { ctx, a, statuts } = monter();
    const evt = { key: 'z', ctrlKey: true, target: document.body, preventDefault: vi.fn() };
    expect(a.surFrappe(evt)).toBe(false);
    expect(evt.preventDefault).not.toHaveBeenCalled();
    expect(statuts.at(-1)).toBe('Rien à annuler.');
    ctx.pushWorkshopHistory?.();
    const champ = document.createElement('input');
    expect(a.surFrappe({ key: 'z', ctrlKey: true, target: champ })).toBe(false); // Ctrl+Z dans un champ
    expect(a.annuler()).toBe(true); // la photo est restée intacte
  });

  // R105-13 — les ↶ ↷ du panneau de droite et ceux de la barre lisent la MÊME pile.
  it('les deux paires Annuler / Rétablir ont toujours le même état', () => {
    document.body.innerHTML = '<div><button id="ancre"></button></div>';
    const ctx = makeFreeCtx(makePlan(40), []);
    Object.assign(ctx, { layoutMode: false, vertices: [[0, 0], [1, 0], [1, 1]] });
    const editor = createLayoutEditor(ctx, makeDeps(makeMap().map));
    creerAnnulerAtelier({
      ancre: document.getElementById('ancre'), editeur: editor, ctx,
      modeDisposition: () => false, apres: () => {}, setStatus: () => {},
    });
    const etat = (selecteur: string) => (document.querySelector(selecteur) as HTMLButtonElement).disabled;
    const paires = () => [
      [etat('[data-geste-atelier="annuler"]'), etat('[data-geste-atelier="retablir"]')],
      [etat('#rp9-layout-undo'), etat('#rp9-layout-redo')],
    ];
    expect(paires()).toEqual([[true, true], [true, true]]);
    ctx.pushWorkshopHistory?.();
    expect(paires()).toEqual([[false, true], [false, true]]);
    (document.querySelector('[data-geste-atelier="annuler"]') as HTMLButtonElement).click();
    expect(paires()).toEqual([[true, false], [true, false]]);
    (document.getElementById('rp9-layout-redo') as HTMLButtonElement).click();
    expect(paires()).toEqual([[false, true], [false, true]]);
  });

  // Lot 66 (Rejeu 31) — Ctrl+Z après « Poser en série » sans effet défait le geste RÉEL d'avant (la hauteur tapée) : il le dit.
  it('Ctrl+Z qui défait une hauteur d’obstacle nomme l’obstacle et les deux valeurs', () => {
    const { ctx, a, statuts } = monter();
    const o = { id: 'c1', centerLng: 0, centerLat: 0, lengthM: 0.6, widthM: 0.6, type: 'cheminee' as const };
    (ctx as unknown as { obstacles: unknown[] }).obstacles = [{ ...o }];
    ctx.pushWorkshopHistory?.(); // photo AVANT la saisie de la hauteur
    (ctx as unknown as { obstacles: unknown[] }).obstacles = [{ ...o, heightM: 8 }];
    expect(a.surFrappe({ key: 'z', ctrlKey: true, target: document.body })).toBe(true);
    expect(statuts.at(-1)).toBe('Action annulée : hauteur de la cheminée 8,0 m → non renseignée.');
    expect(a.surFrappe({ key: 'y', ctrlKey: true, target: document.body })).toBe(true);
    expect(statuts.at(-1)).toBe('Action rétablie : hauteur de la cheminée non renseignée → 8,0 m.');
  });

  // ACAL1901 (T3-POSE-001) — le bouton Annuler de la barre (#rp9-layout-undo, cliqué par la coque) défait COMME Ctrl+Z.
  it('clic sur Annuler hors mode disposition : sommet restauré ET redessiné ; Rétablir de même', () => {
    document.body.innerHTML = ''; // ids uniques : les boutons sont ceux de CET éditeur
    const { ctx, redessins } = monter();
    ctx.pushWorkshopHistory?.(); // photo AVANT le coin glissé (70 → 91 m²)
    (ctx as unknown as { vertices: [number, number][] }).vertices = [[0, 0], [1, 0], [5, 5]];
    (document.getElementById('rp9-layout-undo') as HTMLButtonElement).click();
    expect(ctx.vertices[2]).toEqual([1, 1]);
    expect(redessins).toHaveBeenCalledTimes(1); // le toit et sa surface sont redessinés, comme Ctrl+Z
    (document.getElementById('rp9-layout-redo') as HTMLButtonElement).click();
    expect(ctx.vertices[2]).toEqual([5, 5]);
    expect(redessins).toHaveBeenCalledTimes(2);
    ctx.pushWorkshopHistory?.(); // un obstacle posé : même chemin
    (ctx as unknown as { obstacles: unknown[] }).obstacles = [{ id: 'o1' }];
    (document.getElementById('rp9-layout-undo') as HTMLButtonElement).click();
    expect(ctx.obstacles).toEqual([]);
    expect(redessins).toHaveBeenCalledTimes(3);
  });

  // ACAL2031 — figé SANS `opts.chiffrage` (site public, aperçu interne `/preview/toiture-3d-pro-11`, retiré du build par
  // ACAL332) : l'Annuler de la barre, hors disposition, n'est pas réservé à l'ERP.
  it('sans chiffrage, Annuler hors disposition passe par annulerGeste puis par undo', () => {
    document.body.innerHTML = '';
    const { ctx } = monter();
    expect((ctx as unknown as { opts?: { chiffrage?: unknown } }).opts?.chiffrage).toBeUndefined();
    const geste = { annuler: vi.fn(() => true), retablir: vi.fn(() => true) };
    ctx.annulerGeste = geste; // posé par creerAnnulerAtelier (roof-tool-pro11, ERP comme site public)
    ctx.pushWorkshopHistory?.();
    (ctx as unknown as { vertices: [number, number][] }).vertices = [[0, 0], [1, 0], [5, 5]];
    (document.getElementById('rp9-layout-undo') as HTMLButtonElement).click();
    expect(geste.annuler).toHaveBeenCalledTimes(1); // le geste unique, pas l'undo de l'éditeur
    expect(ctx.vertices[2]).toEqual([5, 5]);
    // Sans annulerGeste posé : le repli est l'undo de l'éditeur, comme avant ACAL1901.
    document.body.innerHTML = '';
    const sans = makeFreeCtx(makePlan(40), []);
    Object.assign(sans, { layoutMode: false, vertices: [[0, 0], [1, 0], [1, 1]] });
    createLayoutEditor(sans, makeDeps(makeMap().map));
    sans.pushWorkshopHistory?.();
    (sans as unknown as { vertices: [number, number][] }).vertices = [[0, 0], [1, 0], [5, 5]];
    (document.getElementById('rp9-layout-undo') as HTMLButtonElement).click();
    expect(sans.vertices[2]).toEqual([1, 1]);
    (document.getElementById('rp9-layout-redo') as HTMLButtonElement).click();
    expect(sans.vertices[2]).toEqual([5, 5]);
  });
});

// ACAL1403 — les boutons Annuler / Rétablir de la barre suivent la pile dès qu'un geste est photographié.
describe('ACAL1403 — Annuler / Rétablir actifs dès qu’un geste est à défaire', () => {
  it('un pushWorkshopHistory active Annuler ; undo active Rétablir et grise Annuler ; redo l’inverse', () => {
    document.body.innerHTML = ''; // les autres cas laissent leur échafaudage : ids uniques
    const { editor, ctx } = buildFreeEditor(40, []);
    const annuler =document.getElementById('rp9-layout-undo') as HTMLButtonElement;
    const retablir = document.getElementById('rp9-layout-redo') as HTMLButtonElement;
    expect(annuler.disabled).toBe(true);
    expect(retablir.disabled).toBe(true);
    ctx.pushWorkshopHistory?.();
    expect(annuler.disabled).toBe(false);
    expect(retablir.disabled).toBe(true);
    expect(editor.undo()).toBe(true);
    expect(annuler.disabled).toBe(true);
    expect(retablir.disabled).toBe(false);
    expect(editor.redo()).toBe(true);
    expect(annuler.disabled).toBe(false);
    expect(retablir.disabled).toBe(true);
  });
});

// ACAL418 — « Retirer la sélection » : le geste caché Alt + clic reçoit un bouton visible.
describe('ACAL418 — barre de sélection : Retirer la sélection', () => {
  function monterRetrait(mode: 'free' | 'lattice', n: number) {
    const { map } = makeMap();
    const centres = Array.from({ length: n }, (_, i) => ({ cx: -4 * i, cy: 0 }));
    const ctx = makeFreeCtx(makePlan(40), mode === 'free' ? centres : []);
    ctx.layoutState = createLayoutState(centres, n); // le pavage existe aussi avant le placement libre
    if (mode === 'lattice') {
      ctx.freeMode = false;
      ctx.layoutState = createLayoutState(centres, n);
    }
    let barre: { rafraichir: () => void } | undefined;
    const editor = createLayoutEditor(ctx, { ...makeDeps(map), onSelectionChange: () => barre?.rafraichir() });
    const hote = document.createElement('div');
    document.body.appendChild(hote);
    const statuts: string[] = [];
    barre = creerBarreSelection({
      hote: () => hote, editeur: editor, setStatus: (m) => void statuts.push(m),
      photographier: () => ctx.pushWorkshopHistory?.(),
    });
    const clic = (txt: string) =>
      [...hote.querySelectorAll('button')].find((b) => b.textContent === txt)!.click();
    const nombre = () => (mode === 'free' ? editor.freePanels().length : ctx.layoutState!.occupied.size);
    return { editor, hote, statuts, clic, nombre };
  }

  it('placement libre : 3 panneaux se retirent en UN pas, Ctrl + Z les rend', () => {
    const { editor, statuts, clic, nombre } = monterRetrait('free', 5);
    editor.setSelection([0, 2, 4]);
    clic('Retirer la sélection');
    expect(nombre()).toBe(2);
    expect(statuts.at(-1)).toContain('3 panneau(x) retiré(s)');
    expect(editor.undo()).toBe(true);
    expect(nombre()).toBe(5);
  });

  it('emplacements validés : retrait annulable ; le pan entier est refusé', () => {
    const { editor, hote, statuts, clic, nombre } = monterRetrait('lattice', 4);
    editor.setSelection([0, 1, 2]);
    const barre = hote.firstElementChild as HTMLElement; // (ids dupliqués entre tests : pas de `#id`)
    expect(barre.style.display).toBe('flex');
    const aligner = [...hote.querySelectorAll('button')].find((b) => b.textContent === 'Aligner en rangée')!;
    expect(aligner.style.display).toBe('none'); // geste libre : masqué ici
    clic('Retirer la sélection');
    expect(nombre()).toBe(1);
    expect(editor.undo()).toBe(true);
    expect(nombre()).toBe(4);
    editor.setSelection([0, 1, 2, 3]);
    clic('Retirer la sélection');
    expect(nombre()).toBe(4);
    expect(statuts.at(-1)).toContain('gardez au moins un panneau');
  });

  it('placement libre : tout retirer est refusé aussi, sans rien toucher', () => {
    const { editor, statuts, clic, nombre } = monterRetrait('free', 2);
    editor.setSelection([0, 1]);
    clic('Retirer la sélection');
    expect(nombre()).toBe(2);
    expect(statuts.at(-1)).toContain('gardez au moins un panneau');
  });

  it('mutant : sans photo d’historique, Ctrl + Z ne rend rien (le test le sait)', () => {
    const { map } = makeMap();
    const ctx = makeFreeCtx(makePlan(40), [{ cx: 0, cy: 0 }, { cx: -4, cy: 0 }, { cx: -8, cy: 0 }]);
    ctx.layoutState = createLayoutState([{ cx: 0, cy: 0 }, { cx: -4, cy: 0 }, { cx: -8, cy: 0 }], 3);
    const editor = createLayoutEditor(ctx, makeDeps(map));
    const hote = document.createElement('div');
    document.body.appendChild(hote);
    creerBarreSelection({ hote: () => hote, editeur: editor, setStatus: () => {} }); // pas de `photographier`
    editor.setSelection([0]);
    [...hote.querySelectorAll('button')].find((b) => b.textContent === 'Retirer la sélection')!.click();
    expect(editor.freePanels()).toHaveLength(2);
    expect(editor.undo()).toBe(false);
    expect(editor.freePanels()).toHaveLength(2);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// ACAL551 — silhouette du panneau glissé : rouge (dur), ambre (marge réglable), rien (valide).
// ═══════════════════════════════════════════════════════════════════════════════
describe('ACAL551 — silhouette du glissé', () => {
  const verdict = (violations: FreeCheck['violations'], hard: boolean): FreeCheck =>
    ({ ok: violations.length === 0, violations, hard, edgeM: 0.2, panelM: null });
  const g = { u: [1, 0], s: [0, 1], widthM: 2, depthM: 1 } as unknown as FreeGeom;

  it('natureSilhouette : obstacle ⇒ dur, retrait ou écart seul ⇒ relâchable, valide ⇒ rien', () => {
    expect(natureSilhouette(verdict(['obstacle'], true))).toBe('dur');
    expect(natureSilhouette(verdict(['overlap'], true))).toBe('dur');
    expect(natureSilhouette(verdict(['setback'], false))).toBe('relachable');
    expect(natureSilhouette(verdict(['gap'], false))).toBe('relachable');
    expect(natureSilhouette(verdict([], false))).toBeNull();
    expect(natureSilhouette(null)).toBeNull();
  });

  it('silhouetteGeoJSON rend un anneau de 4 coins (fermé) par membre du lot', () => {
    const coins: [number, number][][] = [
      [[0, 0], [2, 0], [2, 1], [0, 1]],
      [[3, 0], [5, 0], [5, 1], [3, 1]],
    ];
    const f = silhouetteGeoJSON(coins, [-7.6, 33.5], 'dur');
    expect(f).toHaveLength(2);
    for (const e of f) {
      expect(e.properties.nature).toBe('dur');
      const anneau = e.geometry.coordinates[0];
      expect(anneau).toHaveLength(5);
      expect(anneau[0]).toEqual(anneau[4]);
      expect(new Set(anneau.slice(0, 4).map((p) => p.join())).size).toBe(4);
    }
  });

  it('silhouetteDuLot : position valide ⇒ null ; refusée ⇒ une silhouette par membre, à la position visée', () => {
    const membres = [{ index: 0, cx: 0, cy: 0 }, { index: 1, cx: 3, cy: 0 }];
    const panels = [{ cx: 0, cy: 0 }, { cx: 3, cy: 0 }];
    expect(silhouetteDuLot(g, panels, membres, 1, 1, verdict([], false), [-7.6, 33.5])).toBeNull();
    const f = silhouetteDuLot(g, panels, membres, 1, 1, verdict(['obstacle'], true), [-7.6, 33.5])!;
    expect(f).toHaveLength(2);
    // le premier membre visé à (1, 1) : centre est/nord décalé d'un mètre de l'origine
    const lngs = f[0].geometry.coordinates[0].map((p) => p[0]);
    const lats = f[0].geometry.coordinates[0].map((p) => p[1]);
    expect(Math.min(...lngs)).toBeGreaterThanOrEqual(-7.6 - 1e-12);
    expect(Math.max(...lngs)).toBeGreaterThan(-7.6 + 1.5 / (111320 * Math.cos(33.5 * Math.PI / 180)));
    expect(Math.min(...lats)).toBeGreaterThan(33.5 + 0.4 / 111320);
  });

  it('peindreSilhouette crée la source et la couche à la demande, efface sur null, ignore une carte inerte', () => {
    const sources = new Map<string, { setData: (d: unknown) => void; data: unknown }>();
    const couches: unknown[] = [];
    const carte = {
      getSource: (id: string) => sources.get(id),
      addSource: (id: string, spec: { data: unknown }) => sources.set(id, { data: spec.data, setData(d) { this.data = d; } }),
      addLayer: (spec: unknown) => couches.push(spec),
    };
    const f = silhouetteGeoJSON([[[0, 0], [2, 0], [2, 1], [0, 1]]], [-7.6, 33.5], 'relachable');
    peindreSilhouette(carte, f);
    expect(couches).toHaveLength(1);
    expect((sources.get('rp9-glisse-silhouette')!.data as { features: unknown[] }).features).toHaveLength(1);
    peindreSilhouette(carte, null);
    expect((sources.get('rp9-glisse-silhouette')!.data as { features: unknown[] }).features).toHaveLength(0);
    expect(couches).toHaveLength(1); // pas de couche en double
    expect(() => peindreSilhouette({}, f)).not.toThrow();
    expect(() => peindreSilhouette(null, null)).not.toThrow();
  });

  it('texteDeMesure garde la cause en toutes lettres', () => {
    expect(texteDeMesure(verdict(['obstacle'], true))).toBe('Rive : 20 cm · Voisin : — — il tomberait sur un obstacle (ou son dégagement)');
  });

  // ACAL551 (relevé 06/12 : fenêtre de 900 px, cause écrite à y ≈ 1592) — pendant le glissé, la cause du refus s'écrit DANS la vue,
  // près du curseur, jamais dans la note du panneau d'édition, plus bas que l'écran.
  it('ACAL551 — placerBulleCause garde la bulle dans la zone visible (bas, droite, bulle plus grande que la zone)', () => {
    const zone = { x0: 0, y0: 0, x1: 1440, y1: 900 };
    const bulle = { w: 320, h: 44 };
    const bas = placerBulleCause({ x: 700, y: 890 }, bulle, zone);
    expect(bas.top + bulle.h).toBeLessThanOrEqual(zone.y1);
    expect(bas.top).toBeGreaterThanOrEqual(zone.y0);
    expect(bas.top + bulle.h).toBeLessThanOrEqual(890); // retournée AU-DESSUS du curseur, qu'elle ne couvre pas
    const droite = placerBulleCause({ x: 1430, y: 100 }, bulle, zone);
    expect(droite.left + bulle.w).toBeLessThanOrEqual(zone.x1);
    expect(droite.left).toBeGreaterThanOrEqual(zone.x0);
    const libre = placerBulleCause({ x: 200, y: 200 }, bulle, zone);
    expect(libre.left).toBeGreaterThan(200); // place disponible : à droite et sous le curseur
    expect(libre.top).toBeGreaterThan(200);
    const trop = placerBulleCause({ x: 5, y: 5 }, { w: 2000, h: 2000 }, zone);
    expect(trop).toEqual({ left: 8, top: 8 }); // jamais au-delà du bord haut-gauche
  });

  it('ACAL551 — zoneVisibleDe retranche ce qui dépasse la fenêtre (carte de 1 600 px dans une fenêtre de 900)', () => {
    expect(zoneVisibleDe({ left: 0, top: 0, width: 1200, height: 1600 }, { w: 1440, h: 900 })).toEqual({ x0: 0, y0: 0, x1: 1200, y1: 900 });
    expect(zoneVisibleDe({ left: 100, top: -300, width: 1200, height: 1600 }, { w: 1000, h: 900 })).toEqual({ x0: 0, y0: 300, x1: 900, y1: 1200 });
  });

  it('ACAL551 — afficherCauseGlisse écrit la cause dans la vue, dans la fenêtre, et l’efface au relâchement', () => {
    const hote = document.createElement('div');
    document.body.appendChild(hote);
    hote.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1200, height: 1600, right: 1200, bottom: 1600, x: 0, y: 0, toJSON: () => ({}) });
    const carte = { getContainer: () => hote };
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
    afficherCauseGlisse(carte, 'Ici : il tomberait sur un obstacle (ou son dégagement).', { x: 600, y: 890 });
    const bulle = hote.querySelector<HTMLElement>('#rp9-glisse-cause')!;
    expect(bulle.textContent).toContain('il tomberait sur un obstacle');
    expect(parseFloat(bulle.style.top)).toBeLessThan(890);
    expect(parseFloat(bulle.style.top) + (bulle.offsetHeight || 44)).toBeLessThanOrEqual(900);
    expect(bulle.getAttribute('aria-live')).toBe('polite');
    afficherCauseGlisse(carte, null);
    expect(hote.querySelector<HTMLElement>('#rp9-glisse-cause')!.hidden).toBe(true);
    expect(() => afficherCauseGlisse({}, 'x', { x: 1, y: 1 })).not.toThrow();
    expect(() => afficherCauseGlisse(null, null)).not.toThrow();
    hote.remove(); // aucune bulle orpheline dans le document : un seul `#rp9-glisse-cause` à la fois (comme en page)
  });

  // ACAL551 (reprise) — la bulle était bornée à la FENÊTRE : sur une carte de 970 px dont le panneau de droite commence à
  // x = 554, elle se posait sous ce panneau. Elle se borne à la zone LIBRE, avec les marges mesurées par l'hôte (les mêmes
  // que le cadrage du toit, ACAL1422).
  it('ACAL551 (reprise) — carte de 970 px, panneau de droite à x = 554 : la bulle tient entière dans la zone libre', () => {
    const rect = { left: 0, top: 0, width: 970, height: 790 };
    const marges = { haut: 88, gauche: 60, droite: 970 - 554, bas: 0 };
    const zone = zoneLibreDe(rect, { w: 1440, h: 900 }, marges);
    expect(zone).toEqual({ x0: 60, y0: 88, x1: 554, y1: 790 });
    const curseur = { x: (60 + 554) / 2, y: (88 + 790) / 2 }; // au milieu de la zone libre
    const bulle = { w: 320, h: 44 };
    const { left, top } = placerBulleCause(curseur, bulle, zone);
    expect(left).toBeGreaterThanOrEqual(60);
    expect(left + bulle.w).toBeLessThanOrEqual(554); // jamais sous le panneau de droite
    expect(top).toBeGreaterThanOrEqual(88);
    expect(top + bulle.h).toBeLessThanOrEqual(790);
    // Sans marges (plein écran, site public) : la zone visible, inchangée.
    expect(zoneLibreDe(rect, { w: 1440, h: 900 })).toEqual(zoneVisibleDe(rect, { w: 1440, h: 900 }));
  });

  it('ACAL551 (reprise) — afficherCauseGlisse lit les marges retenues pour la carte, passe au-dessus des pièces de la carte et part avec elle', () => {
    const hote = document.createElement('div');
    document.body.appendChild(hote);
    hote.getBoundingClientRect = () => ({ left: 0, top: 0, width: 970, height: 790, right: 970, bottom: 790, x: 0, y: 0, toJSON: () => ({}) });
    const surRetrait: (() => void)[] = [];
    const carte = { getContainer: () => hote, once: (type: string, f: () => void) => { if (type === 'remove') surRetrait.push(f); } };
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
    retenirMargesCarte(carte, { haut: 88, gauche: 60, droite: 416, bas: 0 });
    afficherCauseGlisse(carte, 'Ici : il chevaucherait un autre panneau.', { x: 307, y: 439 });
    const bulle = hote.querySelector<HTMLElement>('#rp9-glisse-cause')!;
    const largeur = bulle.offsetWidth || Math.min(352, bulle.textContent!.length * 7 + 20);
    expect(parseFloat(bulle.style.left)).toBeGreaterThanOrEqual(60);
    expect(parseFloat(bulle.style.left) + largeur).toBeLessThanOrEqual(554);
    // Au-dessus du calque des pièces de la carte (+10) et du statut (+11), sous les menus (≥ 1000) et dialogues (1300).
    expect(bulle.style.zIndex).toBe(Z_CAUSE_GLISSE);
    const niveau = Number(/\+\s*(\d+)\)$/.exec(Z_CAUSE_GLISSE)?.[1]);
    expect(niveau).toBeGreaterThan(11);
    expect(niveau).toBeLessThan(1000);
    // La carte démontée (`map.remove()` émet « remove ») : la bulle part avec elle.
    expect(surRetrait).toHaveLength(1);
    surRetrait.forEach((f) => f());
    expect(hote.querySelector('#rp9-glisse-cause')).toBeNull();
    hote.remove();
  });

  it('ACAL551 (reprise) — un cadrage sans marges (plein écran) fait oublier les marges de la carte : la bulle revient à la zone visible', () => {
    const carte = {};
    retenirMargesCarte(carte, { haut: 88, gauche: 60, droite: 416, bas: 0 });
    expect(margesCarte(carte)).toEqual({ haut: 88, gauche: 60, droite: 416, bas: 0 });
    retenirMargesCarte(carte, undefined);
    expect(margesCarte(carte)).toBeUndefined();
    expect(margesCarte(null)).toBeUndefined();
  });
});

describe('ACAL553 — copier / coller la sélection libre', () => {
  it('3 panneaux copiés d’un pan se collent dans un autre, au même écartement relatif', () => {
    viderCollage();
    const src = buildFreeEditor(40, [0, 6, 12].map((u) => ({ cx: -u, cy: 0 })));
    src.editor.setSelection([0, 1, 2]);
    expect(src.editor.copierSelection()).toBe(true);
    const dest = buildFreeEditor(40, []);
    expect(dest.editor.collerSelection()).toBe(true);
    const posés = dest.editor.freePanels();
    expect(posés).toHaveLength(3);
    expect(posés[1].cx - posés[0].cx).toBeCloseTo(-6, 9);
    expect(posés[2].cx - posés[1].cx).toBeCloseTo(-6, 9);
    expect(dest.editor.selection()).toEqual([0, 1, 2]); // les collés restent sélectionnés
  });

  it('un collage dont un membre sort du pan : rien de collé, refus nommé', () => {
    viderCollage();
    const src = buildFreeEditor(40, [0, 6, 12].map((u) => ({ cx: -u, cy: 0 })));
    src.editor.setSelection([0, 1, 2]);
    src.editor.copierSelection();
    const petit = buildFreeEditor(5, []); // lot de 12 m de large : tient pas dans 10 m
    expect(petit.editor.collerSelection()).toBe(false);
    expect(petit.editor.freePanels()).toEqual([]);
    expect(document.getElementById('rp9-layout-note')?.textContent).toContain('Collage refusé');
    expect(document.getElementById('rp9-layout-note')?.textContent).toContain('rien n’a été collé');
  });

  it('Ctrl+C sans sélection libre : aucun effet ; rien en mémoire : Ctrl+V sans effet', () => {
    viderCollage();
    const { editor } = buildFreeEditor(40, [{ cx: 0, cy: 0 }]);
    editor.setSelection([]);
    expect(editor.copierSelection()).toBe(false);
    expect(editor.collerSelection()).toBe(false);
    expect(editor.freePanels()).toHaveLength(1);
  });
});

describe('ACAL1528 — Ctrl+V : un seul collage, une seule note vraie', () => {
  it("l'écran qui rappelle le geste sur la même frappe ne recolle pas : 2 → 4 panneaux, note « Collé », jamais « refusé »", () => {
    viderCollage();
    const { editor, ctx } = buildFreeEditor(40, [0, 6].map((u) => ({ cx: -u, cy: 0 })));
    ctx.layoutState = { cells: [], occupied: new Set<number>() } as unknown as Ctx['layoutState']; // la frappe n'est lue qu'avec une disposition
    editor.setSelection([0, 1]);
    expect(editor.copierSelection()).toBe(true);
    // Le gestionnaire de l'écran (fenêtre) appelle `raccourcis.coller` → `collerSelection` : un second chemin.
    const ecran = vi.fn(() => { editor.collerSelection(); });
    window.addEventListener('keydown', ecran);
    try {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true }));
    } finally { window.removeEventListener('keydown', ecran); }
    expect(editor.freePanels()).toHaveLength(4);
    const note = document.getElementById('rp9-layout-note')?.textContent ?? '';
    expect(note).toContain('Collé — 2 panneaux');
    expect(note).not.toContain('refusé');
    expect(ecran).not.toHaveBeenCalled(); // la frappe traitée par l'atelier ne remonte pas à l'écran
  });

  it('ACAL1528 — le document relu après un Ctrl+V porte les 4 panneaux libres (2 copiés + 2 collés), en mode libre', () => {
    viderCollage();
    const { editor, ctx } = buildFreeEditor(40, [0, 6].map((u) => ({ cx: -u, cy: 0 })));
    ctx.layoutState = { cells: [], occupied: new Set<number>() } as unknown as Ctx['layoutState'];
    // Le pan actif du montage : une zone figée par identifiant, comme l'atelier la tient.
    Object.assign(ctx, {
      areas: [{ id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 0, neededPanels: 2, neededAuto: false }],
      activeAreaId: 'z1', neededPanels: 2, neededAuto: false,
    });
    const lire = () => (serializeLayout(ctx, null).zones[0].geometry as unknown as { mode?: string; count: number; panels: Array<{ cx: number; cy: number }> });
    expect(lire().panels).toHaveLength(2); // témoin : avant le collage, le document porte 2 panneaux
    editor.setSelection([0, 1]);
    expect(editor.copierSelection()).toBe(true);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true }));
    const g = lire();
    expect(g.mode).toBe('free');
    expect(g.count).toBe(4);
    expect(g.panels).toHaveLength(4);
    expect(g.panels).toEqual(editor.freePanels().map((p) => expect.objectContaining({ cx: p.cx, cy: p.cy })));
  });

  it('un collage REFUSÉ est lui aussi traité : l’écran ne rappelle pas le geste (un seul appel, une seule note)', () => {
    viderCollage();
    const src = buildFreeEditor(40, [0, 6, 12].map((u) => ({ cx: -u, cy: 0 })));
    src.editor.setSelection([0, 1, 2]);
    expect(src.editor.copierSelection()).toBe(true);
    const { editor, ctx } = buildFreeEditor(5, []); // lot de 12 m de large : ne tient pas dans 10 m
    ctx.layoutState = { cells: [], occupied: new Set<number>() } as unknown as Ctx['layoutState'];
    const ecran = vi.fn(() => { editor.collerSelection(); });
    window.addEventListener('keydown', ecran);
    const frappe = new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true });
    try {
      document.body.dispatchEvent(frappe);
    } finally { window.removeEventListener('keydown', ecran); }
    expect(editor.freePanels()).toEqual([]);
    expect(document.getElementById('rp9-layout-note')?.textContent).toContain('Collage refusé');
    expect(ecran).not.toHaveBeenCalled(); // avant : le refus remontait, l'écran recollait et réécrivait le refus
    expect(frappe.defaultPrevented).toBe(true); // la frappe est consommée par l'atelier, pas rendue au navigateur
  });

  it('Ctrl+V sans rien en mémoire : la frappe n’est pas prise (elle reste au navigateur et à l’écran)', () => {
    viderCollage();
    const { ctx } = buildFreeEditor(40, [{ cx: 0, cy: 0 }]);
    ctx.layoutState = { cells: [], occupied: new Set<number>() } as unknown as Ctx['layoutState'];
    const frappe = new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(frappe);
    expect(frappe.defaultPrevented).toBe(false);
  });
});

describe('ACAL1529 — le glissé et son relâchement disent la même chose', () => {
  /** Glisse le panneau (0, 0) vers `cibles` (ENU, mètres ; 10 pixels = 1 m dans cette carte factice), puis relâche. */
  function glisser(cibles: [number, number][], retraitM: number, opts: { obstacle?: boolean; sourceTardive?: boolean } = {}) {
    document.body.innerHTML = '';
    const container = document.createElement('div');
    document.body.appendChild(container);
    const peint: { nature?: string }[][] = [];
    const source = { setData: (d: { features: { properties: { nature: string } }[] }) => { peint.push(d.features.map((f) => f.properties)); } };
    let sourceAjoutee = !opts.sourceTardive; // ACAL551 — la couche n'est créée que si la source n'existe pas encore
    const couches: { paint: Record<string, unknown> }[] = [];
    const origine: [number, number] = [-7.6, 33.5];
    const cos = Math.cos(origine[1] * Math.PI / 180);
    const M = 111320;
    const map = {
      ...carteEditeurFactice(container),
      unproject: (p: { x: number; y: number }) => ({ lng: origine[0] + (p.x / 10) / (M * cos), lat: origine[1] + (p.y / 10) / M }), // 10 pixels = 1 m
      getSource: () => (sourceAjoutee ? source : undefined), addSource: () => { sourceAjoutee = true; }, addLayer: (c: { paint: Record<string, unknown> }) => { couches.push(c); },
    } as unknown as ReturnType<typeof carteEditeurFactice>;
    const ctx = makeFreeCtx(makePlan(10), [{ cx: 0, cy: 0 }]) as unknown as Record<string, unknown>;
    Object.assign(ctx, { layoutState: { cells: [], occupied: new Set<number>() } });
    if (opts.obstacle) ctx.obstacles = [{ id: 'o1', type: 'cheminee', centerLng: origine[0] - 6 / (M * cos), centerLat: origine[1], lengthM: 1, widthM: 1 }];
    const editor = createLayoutEditor(ctx as unknown as Ctx, makeDeps(map));
    editor.setFreeMargins({ setbackM: retraitM, gapM: 0 });
    const appels = (map.on as unknown as { mock: { calls: [string, (e: unknown) => void][] } }).mock.calls;
    const sur = (ev: string, mx: number, my: number, x = mx * 10, y = my * 10) => appels.filter(([n]) => n === ev).forEach(([, f]) => f({ point: { x, y }, originalEvent: {}, preventDefault: () => undefined }));
    const note = () => document.getElementById('rp9-layout-note')?.textContent ?? '';
    sur('mousedown', 0, 0);
    const notes: string[] = [];
    for (const [x, y] of cibles) { sur('mousemove', x, y); notes.push(note()); }
    const peinturesAvantRelachement = peint.length; // ACAL551 — ce que le glissé seul a peint, avant que le relâchement n'efface
    sur('mouseup', cibles[cibles.length - 1][0], cibles[cibles.length - 1][1]);
    return { notes, final: note(), peint, peinturesAvantRelachement, couches, panneaux: editor.freePanels() };
  }
  it("marge réglable seule franchie : silhouette ambre, note du retrait, et le relâchement refuse comme la note l'a dit", () => {
    const r = glisser([[-4, 0], [-8.6, 0]], 1);
    expect(r.notes[1]).toBe('Ici : il passerait sous le retrait de rive que vous avez fixé.');
    expect(r.peint.some((f) => f.some((p) => p.nature === 'relachable'))).toBe(true); // silhouette ambre
    expect(r.final).toContain('Déplacement refusé');
    expect(r.final).toContain('retrait de rive');
    expect(r.final).not.toContain('Déplacé');
    expect(r.panneaux).toEqual([{ cx: 0, cy: 0 }]); // refusé : le panneau est revenu à son départ
  });
  it('un glissé qui finit sur une position valide : « Déplacé », panneau à la position visée', () => {
    const r = glisser([[-3, 0], [-4, 0]], 1);
    expect(r.final).toContain('Déplacé — 1 panneau');
    expect(r.panneaux[0].cx).toBeCloseTo(-4, 6);
  });

  // ACAL551 — `peint` reçoit chaque peinture dans l'ordre : chaque mousemove peint, le mouseup efface.
  it('ACAL551 — au relâchement la silhouette est effacée (dernière peinture vide) et rien d’autre ne bouge', () => {
    const r = glisser([[-4, 0], [-8.6, 0]], 1);
    expect(r.peint.some((f) => f.length > 0)).toBe(true); // elle a bien été peinte pendant le glissé
    expect(r.peint[r.peint.length - 1]).toEqual([]);
    expect(r.panneaux).toEqual([{ cx: 0, cy: 0 }]);
  });
  it('ACAL551 — un glissé qui reste valide ne peint aucune silhouette', () => {
    const r = glisser([[-3, 0], [-4, 0]], 1);
    expect(r.peint.every((f) => f.length === 0)).toBe(true);
  });
  it('ACAL551 — revenir sur une position valide après un obstacle efface la silhouette AVANT le relâchement', () => {
    const r = glisser([[-6, 0], [-3, 0]], 1, { obstacle: true });
    const duGlisse = r.peint.slice(0, r.peinturesAvantRelachement);
    expect(duGlisse.some((f) => f.some((p) => p.nature === 'dur')), 'la silhouette rouge a été peinte sur l’obstacle').toBe(true);
    expect(duGlisse[duGlisse.length - 1], 'dernière peinture du glissé : vide').toEqual([]);
  });
  it('ACAL551 — sur un obstacle : la couche peint « dur » en rouge #ff6b6b, le reste en ambre', () => {
    const r = glisser([[-6, 0]], 1, { obstacle: true, sourceTardive: true });
    expect(r.couches).toHaveLength(1);
    const couleur = r.couches[0].paint['fill-color'] as unknown[];
    expect(couleur.slice(0, 3)).toEqual(['match', ['get', 'nature'], 'dur']);
    expect(couleur[3]).toBe('#ff6b6b');
    expect(couleur[4]).not.toBe('#ff6b6b');
  });
  it('ACAL551 — sur un obstacle, la silhouette peinte est de nature « dur »', () => {
    const r = glisser([[-6, 0]], 1, { obstacle: true });
    expect(r.peint.some((f) => f.some((p) => p.nature === 'dur'))).toBe(true);
  });
  it('ACAL551 — sur un obstacle, la note du glissé dit la cause en toutes lettres', () => {
    const r = glisser([[-6, 0]], 1, { obstacle: true });
    expect(r.notes[0]).toContain('il tomberait sur un obstacle');
  });
});

describe('ACAL510 — pan existant : ses modules ne se glissent pas', () => {
  function presser(existant: boolean) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const map = { ...carteEditeurFactice(container), unproject: () => ({ lng: -7.6, lat: 33.5 }) } as unknown as ReturnType<typeof carteEditeurFactice>;
    const ctx = makeFreeCtx(makePlan(40), [{ cx: 0, cy: 0 }]) as unknown as Record<string, unknown>;
    Object.assign(ctx, { layoutState: { cells: [], occupied: new Set<number>() }, activeAreaId: 'z1', areas: [{ id: 'z1', label: 'Pan A', vertices: [], obstacles: [], ...(existant ? { existant: true } : {}) }] });
    createLayoutEditor(ctx as unknown as Ctx, makeDeps(map));
    const appels = (map.on as unknown as { mock: { calls: [string, (e: unknown) => void][] } }).mock.calls;
    const preventDefault = vi.fn();
    appels.find(([ev]) => ev === 'mousedown')![1]({ point: { x: 0, y: 0 }, originalEvent: {}, preventDefault });
    return { ctx, map, preventDefault };
  }
  it('un module d’un pan `existant` : refus nommant le pan, rien n’est saisi', () => {
    const { ctx, map } = presser(true);
    expect(ctx.layoutSel ?? null).toBeNull();
    expect(map.dragPan.disable).not.toHaveBeenCalled();
    const notes = [...document.querySelectorAll('#rp9-layout-note')].map((n) => n.textContent);
    expect(notes).toContain('Zone 1 : pan existant (déjà posé) — ses modules ne se modifient pas ; décochez « Pan existant » pour le modifier');
  });
  it('sans le drapeau : le module est saisi comme avant', () => {
    const { ctx, map } = presser(false);
    expect(ctx.layoutSel).toBe(0);
    expect(map.dragPan.disable).toHaveBeenCalled();
  });
});

// ACAL891 — « Remplir » au-delà de la limite mesurée : le refus nommé, rien n'est posé.
const limiteInjectee = vi.hoisted(() => ({ valeur: null as number | null }));
vi.mock('./limiteModules', async (orig) => ({ ...(await orig<typeof import('./limiteModules')>()), limiteModules: () => limiteInjectee.valeur }));

describe('ACAL891 — Remplir et la limite de modules', () => {
  const remplir = (limite: number | null) => {
    document.body.innerHTML = ''; // le gabarit de secours (ids uniques) est reposé pour CE cas
    limiteInjectee.valeur = limite;
    const { map } = makeMap();
    const panneaux = [{ cx: 0, cy: 0 }, { cx: -4, cy: 0 }, { cx: -8, cy: 0 }];
    const ctx = makeFreeCtx(makePlan(40), panneaux);
    (ctx as unknown as { freeMode: boolean }).freeMode = false;
    ctx.layoutState = createLayoutState(panneaux, 1); // 1 posé + 2 libres = 3 au total
    createLayoutEditor(ctx, makeDeps(map));
    (document.getElementById('rp9-layout-fill') as HTMLButtonElement).click();
    const porteur = document.getElementById('rp9-layout-fill-refus');
    return { posés: occupiedCount(ctx.layoutState!), note: porteur?.textContent ?? '', horsVolet: !!porteur && !porteur.closest('#rp9-layout-avance'), annonce: porteur?.getAttribute('role') ?? '' };
  };
  it('limite 2 < 3 modules visés ⇒ message et zéro pose', () => {
    const r = remplir(2);
    expect(r.note).toBe('« Remplir automatiquement » est limité à 2 panneaux par zone et ce toit en recevrait 3 : réduisez le contour, ou tracez le toit en plusieurs zones.');
    expect(r.posés).toBe(1);
    expect(r.horsVolet).toBe(true); // visible volet replié, près du bouton
    expect(r.annonce).toBe('status'); // annoncé aux lecteurs d’écran
  });
  it('la limite du produit est le plafond dur de la maison (2 000), pas la taille du garde de performance', async () => {
    const reel = await vi.importActual<typeof import('./limiteModules')>('./limiteModules');
    expect(reel.limiteModules()).toBe(2000);
    expect(reel.refusLimiteModules(2000, reel.limiteModules())).toBeNull();
    expect(reel.refusLimiteModules(2001, reel.limiteModules())).not.toBeNull();
  });
  it('sous la limite, ou limite absente ⇒ inchangé (rempli)', () => {
    expect(remplir(5).posés).toBe(3);
    expect(remplir(null).posés).toBe(3);
  });
});

describe('ACAL1530 — « Personnaliser la disposition » reste présent quand le seuil écarte tout', () => {
  const monter = (cellules: number) => {
    document.body.innerHTML = '';
    const { map } = makeMap();
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = Array.from({ length: cellules }, (_, i) => ({ cx: -4 * i, cy: 0 }));
    const editor = createLayoutEditor(makeFreeCtx(plan, []), makeDeps(map));
    editor.renderLayoutPanel();
    return { fenetre: document.getElementById('rp9-layout-window') as HTMLElement, bouton: document.getElementById('rp9-layout-toggle') as HTMLButtonElement };
  };
  it('le bloc reste présent quand un seuil écarte des emplacements : il dit pourquoi, le bouton ne se touche pas dans le vide', () => {
    const { fenetre, bouton } = monter(0);
    expect(fenetre.hidden).toBe(false);
    expect(document.getElementById('rp9-layout-indispo')?.textContent).toContain('seuil d’accès solaire');
    expect(bouton.disabled).toBe(true);
  });
  it('avec des emplacements : aucune phrase d’indisponibilité, bouton actif', () => {
    const { fenetre, bouton } = monter(3);
    expect(fenetre.hidden).toBe(false);
    expect(document.getElementById('rp9-layout-indispo')?.hidden ?? true).toBe(true);
    expect(bouton.disabled).toBe(false);
  });
});

describe('Demande croisée — l\'historique de l\'atelier rend le pan actif et les surfaces de pose', () => {
  it('Annuler après « pan de tracé remplacé par un champ au sol » rend le pan, le pan actif et l\'absence de surface', () => {
    const { map } = makeMap();
    const pan = (id: string) => ({ id, label: id, vertices: [], obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, neededPanels: 0, neededAuto: true, result: null, renderPlan: null });
    const areas = [pan('area-1'), pan('area-2')];
    const ctx = makeFreeCtx(makePlan(40), []) as unknown as Record<string, unknown>;
    Object.assign(ctx, { areas, activeAreaId: 'area-2', surfacesPose: [{ id: 'sol-0', genre: 'sol' }] });
    const editor = createLayoutEditor(ctx as unknown as Ctx, makeDeps(map));
    (ctx.pushWorkshopHistory as () => void)(); // ce que fait deleteArea avant de retirer le pan
    areas.splice(1, 1);
    ctx.activeAreaId = 'area-1';
    (ctx.surfacesPose as unknown[]).push({ id: 'sol-1', genre: 'sol' });
    expect(editor.undo()).toBe(true);
    expect((ctx.areas as { id: string }[]).map((a) => a.id)).toEqual(['area-1', 'area-2']);
    expect(ctx.activeAreaId).toBe('area-2');
    expect((ctx.surfacesPose as { id: string }[]).map((x) => x.id)).toEqual(['sol-0']);
    expect(editor.redo()).toBe(true);
    expect((ctx.areas as { id: string }[]).map((a) => a.id)).toEqual(['area-1']);
    expect(ctx.activeAreaId).toBe('area-1');
    expect((ctx.surfacesPose as { id: string }[]).map((x) => x.id)).toEqual(['sol-0', 'sol-1']);
  });
});

// R2-09 / R2-05 — LE formateur de puissance (virgule, 2 décimales) et le libellé « Posés ÷ cible » (atelier ERP seulement).
describe('R2-09 / R2-05 — fenêtre de pose : kWc au format français, « Posés ÷ cible » en ERP seulement', () => {
  const rendre = (opts: Record<string, unknown>, pourquoi = '', suite: Record<string, unknown> = {}) => {
    document.body.innerHTML = `<div id="hote"><dd id="rp9-layout-cover">—</dd><dt id="dt-cover">Couverture besoin${pourquoi}</dt></div>`;
    const { map } = makeMap();
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = [{ cx: 0, cy: 0 }];
    const ctx = makeFreeCtx(plan, [{ cx: 0, cy: 0 }, { cx: -4, cy: 0 }, { cx: -8, cy: 0 }]);
    (ctx as unknown as { opts: unknown }).opts = opts;
    Object.assign(ctx, { neededPanels: 6, ...suite });
    const editor = createLayoutEditor(ctx, makeDeps(map));
    editor.renderLayoutPanel();
    return { kwc: document.getElementById('rp9-layout-kwc')?.textContent, cover: document.getElementById('rp9-layout-cover')?.textContent,
      dt: document.getElementById('dt-cover')?.textContent };
  };
  it('ERP : « Posés ÷ cible » et puissance « x,xx kWc » ; site public : « Couverture besoin » d’avant', () => {
    const erp = rendre({ chiffrage: null });
    expect(erp.dt).toBe('Posés ÷ à poser'); // aucune cible servie ici (réaligné : le mot « cible » ne se dit que si une cible est servie)
    expect(erp.cover).toBe('50 %');
    expect(erp.kwc).toMatch(/^\d+,\d{2} kWc$/);
    const pub = rendre({});
    expect(pub.dt).toBe('Couverture besoin');
    expect(pub.kwc).toMatch(/^\d+,\d{2} kWc$/);
  });

  // T4-X8-012 (une cible) — « Posés ÷ cible » se divise par LA cible servie (le nombre à poser, 6, est un autre champ) ; sans cible servie : d'avant.
  it('T4-X8-012 (une cible) : « Posés ÷ cible » compte contre la cible servie dans le module posé ; sans cible servie, contre le nombre à poser ; public inchangé', () => {
    const servie = (n: number, watt = 720) => ({ chiffrage: null, hydrate: { devis: { origineCible: 'factures', libelleOrigineCible: 'Factures du lead', cible: { panneaux: n, panel_watt: watt } } } });
    expect(rendre(servie(4)).cover).toBe('75 %'); // 3 posés / 4 servis (le nombre à poser, 6, donnerait 50 %)
    expect(rendre({ chiffrage: null }).cover).toBe('50 %');
    expect(rendre(servie(4, 550)).cover).toBe('50 %'); // aucun compte servi pour ce module : le nombre à poser, comme avant
    expect(rendre({ hydrate: servie(4).hydrate }).cover).toBe('50 %'); // site public : jamais lu
  });

  // P102-07 (suite) — la cible est celle du dossier : le pourcentage compte aussi les panneaux des autres pans, et le libellé le dit.
  it('à plusieurs pans, « Posés ÷ cible » compte tout le dossier ; sans cible servie, le nombre à poser reste celui du pan ouvert', () => {
    const servie = { chiffrage: null, hydrate: { devis: { origineCible: 'factures', libelleOrigineCible: 'Factures du lead', cible: { panneaux: 12, panel_watt: 720 } } } };
    const pans = { activeAreaId: 'b', areas: [{ id: 'a', geometrieEnregistree: { panels: [], count: 6, kwc: 0 }, result: null }, { id: 'b', result: null }] };
    expect(rendre(servie, '', pans)).toMatchObject({ cover: '75 %', dt: 'Posés en tout ÷ cible' }); // (6 + 3) / 12
    expect(rendre({ chiffrage: null }, '', pans)).toMatchObject({ cover: '50 %', dt: 'Posés ÷ à poser' }); // 3 / 6
    expect(rendre({}, '', pans).dt).toBe('Couverture besoin');
  });

  // Même règle que « N posés / M cible » : « cible » seulement si une cible est servie, sinon « à poser ».
  it('le libellé du ratio dit « cible » seulement avec une cible servie ; sinon « Posés ÷ à poser »', () => {
    const servie = { chiffrage: null, hydrate: { devis: { origineCible: 'factures', libelleOrigineCible: 'Factures du lead', cible: { panneaux: 4, panel_watt: 720 } } } };
    expect(rendre(servie).dt).toBe('Posés ÷ cible');
    const sans = rendre({ chiffrage: null }).dt;
    expect(sans).not.toMatch(/cible/);
    expect(sans).toBe('Posés ÷ à poser');
  });

  // ACAL876 — le « ? » (Pourquoi ce chiffre ?) du 4e compteur survit au changement de libellé.
  it('ACAL876 — le libellé « Posés ÷ … » ne retire pas le « ? » du compteur', () => {
    const bouton = '<button type="button" data-grandeur="toit.pose_couverture">?</button>';
    rendre({ chiffrage: null }, bouton);
    expect(document.querySelectorAll('#dt-cover button[data-grandeur="toit.pose_couverture"]')).toHaveLength(1);
    expect(document.getElementById('dt-cover')?.firstChild?.nodeValue).toBe('Posés ÷ à poser');
  });

  // ACAL1520 — la puissance du bandeau suit le module DÉSIGNÉ du pan (comme la pastille), pas le 720 Wc par défaut.
  it('ACAL1520 — 5 panneaux de 710 Wc lisent « 3,55 kWc » ; sans module désigné : 3,60 (défaut 720 Wc)', () => {
    const module710 = { id: 'm710', libelle: 'Module 710', source: 'catalogue', longueurMm: 2384, largeurMm: 1303, pmaxWc: 710 };
    const rendreAvec = (moduleId: string | undefined) => {
      document.body.innerHTML = '';
      const { map } = makeMap();
      const plan = makePlan(40);
      (plan.grid as unknown as { panels: unknown[] }).panels = [{ cx: 0, cy: 0 }];
      const ctx = makeFreeCtx(plan, [0, 1, 2, 3, 4].map((i) => ({ cx: -4 * i, cy: 0 })));
      (ctx as unknown as { opts: unknown }).opts = { modulesDisponibles: { modules: [{ module: module710, selectionnable: true }] } };
      (ctx as unknown as { activeArea: () => unknown }).activeArea = () => ({ id: 'a1', ...(moduleId ? { moduleId } : {}) });
      createLayoutEditor(ctx, makeDeps(map)).renderLayoutPanel();
      return document.getElementById('rp9-layout-kwc')?.textContent;
    };
    expect(rendreAvec('m710')).toBe('3,55 kWc');
    expect(rendreAvec(undefined)).toBe('3,60 kWc');
  });
});

describe('ACAL1945 — à l’étape Toit en Guidé, la carte ne montre aucun panneau posé ; ils reviennent à l’étape Panneaux', () => {
  const monter = () => {
    document.body.innerHTML = '<div class="rp9-host cal-coque" data-etape="toit" data-expert="0"></div>';
    const { map } = makeMap();
    const ctx = makeFreeCtx(makePlan(40), [0, 1, 2, 3, 4].map((i) => ({ cx: -4 * i, cy: 0 })));
    const deps = makeDeps(map);
    const editor = createLayoutEditor(ctx, deps);
    const coque = document.querySelector('.cal-coque') as HTMLElement;
    const dernierRendu = () => {
      const appels = (deps.renderScene as unknown as { mock: { calls: unknown[][] } }).mock.calls;
      const a = appels[appels.length - 1];
      return { maxCount: a[4] as number, occupes: (a[6] as Set<number>).size };
    };
    return { editor, ctx, coque, dernierRendu };
  };
  it('drapeau posé par l’étape Toit (Guidé) : aucune cellule dessinée, la pose passée à la scène reste entière', () => {
    const { editor, ctx, coque, dernierRendu } = monter();
    coque.dataset.poseMasquee = '1';
    editor.renderCustomLayout();
    expect(dernierRendu()).toEqual({ maxCount: 5, occupes: 5 }); // le plan de rendu du pan garde son compte
    expect(celluleDessinee(0, new Set([0]), 1, poseMasqueeSurCoque())).toBe(false);
    expect((ctx.freeState as { panels: unknown[] }).panels).toHaveLength(5);
  });
  it('drapeau retiré (étape Panneaux) puis signal d’étape : les 5 panneaux reviennent sans geste de l’utilisateur', () => {
    const { editor, coque, dernierRendu } = monter();
    coque.dataset.poseMasquee = '1';
    editor.renderCustomLayout();
    delete coque.dataset.poseMasquee;
    document.dispatchEvent(new CustomEvent('cal:pose-etape'));
    expect(dernierRendu()).toEqual({ maxCount: 5, occupes: 5 });
  });
  it('sans drapeau (Expert, étape Panneaux, site public) : rendu d’avant, 5 panneaux', () => {
    const { editor, dernierRendu } = monter();
    editor.renderCustomLayout();
    expect(dernierRendu()).toEqual({ maxCount: 5, occupes: 5 });
  });
});

/* ACAL549 — l'ERP montre « Enregistrer » quand l'empreinte du document sérialisé change (D-ACAL-180). Un réglage de pose
   saisi SEUL (retrait de rive, écart entre panneaux, orientation) doit donc changer ce document ; le retour à la valeur
   d'avant le rend identique, et un document rouvert redonne la valeur saisie au champ. */
describe('ACAL549 — un réglage de pose saisi seul change le document enregistré', () => {
  const rouvrir = (doc: unknown) => ouvrirAtelier({ id: null, geometrie: { roof_layout: JSON.parse(JSON.stringify(doc)) }, cibleVendue: false }).c;
  function atelier(doc: unknown = exempleRoofLayoutV2()) {
    reinitialiserNumerotation();
    const c = rouvrir(doc);
    if (!c.freeMargins) c.freeMargins = { ...DEFAULT_FREE_MARGINS }; // l'hôte (roof-tool-pro11.ts) part de ces marges
    createLayoutEditor(c, makeDeps(makeMap().map));
    return { c, doc: () => JSON.stringify(enregistrerAtelier(c)) };
  }
  const saisir = (id: string, valeur: string) => {
    const champ = document.getElementById(id) as HTMLInputElement;
    champ.value = valeur;
    champ.dispatchEvent(new Event('change'));
  };
  it.each([['rp9-free-setback', '30'], ['rp9-free-gap', '5']])('%s saisi seul : le document change, revenir le rend identique', (id, valeur) => {
    const { c, doc } = atelier();
    const avant = doc();
    expect(doc()).toBe(avant); // témoin : sans geste, rien ne bouge
    saisir(id, valeur);
    expect(c.freeMargins[id === 'rp9-free-setback' ? 'setbackM' : 'gapM']).toBeCloseTo(Number(valeur) / 100, 9); // l'outil a pris la saisie
    expect(doc()).not.toBe(avant);
    saisir(id, id === 'rp9-free-setback' ? String(DEFAULT_FREE_MARGINS.setbackM * 100) : String(DEFAULT_FREE_MARGINS.gapM * 100));
    expect(doc()).toBe(avant);
  });
  it('orientation épinglée seule (portrait → paysage) : le document change', () => {
    const { c, doc } = atelier();
    const avant = doc();
    c.pinned!.add('orient');
    c.sel = { ...c.sel, orient: 'landscape' };
    expect(doc()).not.toBe(avant);
  });
  it('un retrait enregistré revient au champ à la réouverture, et le document rouvert reste identique', () => {
    const { doc } = atelier();
    saisir('rp9-free-setback', '30');
    const enregistre = JSON.parse(doc());
    const { c, doc: docRouvert } = atelier(enregistre);
    expect(c.freeMargins.setbackM).toBeCloseTo(0.3, 9);
    expect(JSON.parse(docRouvert())).toEqual(enregistre);
  });
});

describe('P101-00 — un second doigt rend le glissé de panneau à sa place', () => {
  it('pose libre : le panneau glissé revient au départ, la carte est rendue', () => {
    const { map } = makeMap();
    const origine: [number, number] = [-7.6, 33.5];
    (map as unknown as { unproject: unknown }).unproject = (p: { x: number; y: number }) => ({
      lng: origine[0] + p.x / (111320 * Math.cos((origine[1] * Math.PI) / 180)),
      lat: origine[1] + p.y / 111320,
    });
    const ctx = makeFreeCtx(makePlan(40), [{ cx: 0, cy: 0 }]);
    (ctx as unknown as { layoutState: unknown }).layoutState = { cells: [], occupied: new Set() };
    createLayoutEditor(ctx, makeDeps(map));
    const appels = (map.on as unknown as ReturnType<typeof vi.fn>).mock.calls;
    const emettre = (type: string, e: object) => appels.filter((c) => c[0] === type).forEach((c) => c[1](e));
    const doigt = (x: number, n = 1) => ({ point: { x, y: 0 }, points: Array(n).fill({ x, y: 0 }), preventDefault: () => {} });
    const panneau = () => (ctx as unknown as { freeState: { panels: FreePanel[] } }).freeState.panels[0];
    emettre('touchstart', doigt(0));
    emettre('touchmove', doigt(30));
    expect(panneau().cx).toBeGreaterThan(5);
    emettre('touchstart', doigt(30, 2));
    expect(panneau().cx).toBeCloseTo(0, 9);
    expect(map.dragPan.enable).toHaveBeenCalled();
    emettre('touchmove', doigt(40));
    emettre('touchend', doigt(40));
    expect(panneau().cx).toBeCloseTo(0, 9);
  });
});

// P102-01 (suite) — la pose À LA MAIN suit la règle du pavage automatique : rien ne se pose là où un autre pan est déjà.
// Le pan ouvert est un carré de 80 m ; « Zone 1 » en recouvre la bande x de −35 à −5 (u de 5 à 35).
describe('P102-01 — la pose à la main laisse vide la partie commune à deux pans', () => {
  const COS = Math.cos((33.5 * Math.PI) / 180);
  const AUTRE = rectRing(30, 60, -7.6 - 20 / (111320 * COS));
  const CASES = [{ cx: 0, cy: 0 }, { cx: -4, cy: 0 }, { cx: -8, cy: 0 }, { cx: -12, cy: 0 }]; // la 2e touche Zone 1, les deux dernières y sont
  const superposer = (ctx: Ctx, autre = AUTRE) => Object.assign(ctx as unknown as Record<string, unknown>, {
    activeAreaId: 'b', vertices: rectRing(80, 80),
    areas: [{ id: 'a', vertices: autre, obstacles: [] }, { id: 'b', vertices: [], obstacles: [] }],
  });
  const note = () => document.getElementById('rp9-layout-note')?.textContent ?? '';
  const cases = (occupees: number[], autre = AUTRE) => {
    document.body.innerHTML = '';
    limiteInjectee.valeur = null;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const map = { ...carteEditeurFactice(container), unproject: (p: { x: number; y: number }) => ({ lng: -7.6 + p.x / 10 / (111320 * COS), lat: 33.5 + p.y / 10 / 111320 }) } as unknown as ReturnType<typeof carteEditeurFactice>;
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = CASES;
    const ctx = makeFreeCtx(plan, []);
    superposer(ctx, autre);
    (ctx as unknown as { freeMode: boolean }).freeMode = false;
    ctx.layoutState = createLayoutState(CASES, 0);
    occupees.forEach((i) => ctx.layoutState!.occupied.add(i));
    const editor = createLayoutEditor(ctx, makeDeps(map));
    editor.renderLayoutPanel();
    const appels = (map.on as unknown as ReturnType<typeof vi.fn>).mock.calls;
    const sur = (type: string, x: number) => appels.filter((c) => c[0] === type).forEach((c) => c[1]({ point: { x: x * 10, y: 0 }, originalEvent: {}, preventDefault: () => {} }));
    return { ctx, editor, sur, posees: () => [...ctx.layoutState!.occupied].sort((a, b) => a - b) };
  };
  const clic = (id: string) => (document.getElementById(id) as HTMLButtonElement).click();

  it('« Remplir » remplit le reste du pan et dit pourquoi la partie commune reste vide', () => {
    const { posees } = cases([0]);
    clic('rp9-layout-fill');
    expect(posees()).toEqual([0, 1]);
    expect(note()).toContain('2 panneaux');
    expect(note()).toContain('La partie commune avec le pan « Zone 1 » reste vide : un même endroit ne porte qu’un panneau.');
  });
  it('« + » dit pourquoi il s’éteint une fois le reste du pan rempli', () => {
    const { posees } = cases([0]);
    clic('rp9-layout-plus');
    clic('rp9-layout-plus');
    expect(posees()).toEqual([0, 1]);
    expect((document.getElementById('rp9-layout-plus') as HTMLButtonElement).disabled).toBe(true);
    expect(note()).toContain('La partie commune avec le pan « Zone 1 » reste vide');
  });
  it('le mini-plan refuse la case commune en nommant l’autre pan', () => {
    const { posees } = cases([0]);
    const touche = (i: number) => (document.querySelector(`.rp9-layout-cell[data-cell="${i}"]`) as HTMLButtonElement).click();
    expect(document.querySelector('.rp9-layout-cell[data-cell="2"]')?.getAttribute('aria-label')).toBe('Emplacement commun à un autre pan 3');
    touche(0);
    touche(2);
    expect(posees()).toEqual([0]);
    expect(note()).toContain('pan « Zone 1 »');
  });
  it('glisser un panneau vers la partie commune le pose au plus près en dehors, et le dit', () => {
    const { sur, posees } = cases([0]);
    sur('mousedown', 0); sur('mousemove', -8); sur('mouseup', -8);
    expect(posees()).toEqual([1]);
    expect(note()).toContain('La partie commune avec le pan « Zone 1 » reste vide');
  });
  it('un panneau déjà en double (dossier rouvert) reste, mais peut sortir', () => {
    const { ctx, sur, posees } = cases([0, 2]);
    expect(posees()).toEqual([0, 2]);
    sur('mousedown', -8); sur('mousemove', -4); sur('mouseup', -4);
    expect(posees()).toEqual([0, 1]);
    expect(ctx.layoutState!.cells).toHaveLength(4);
  });
  it('pans côte à côte : aucune case interdite, aucune phrase', () => {
    const { posees } = cases([0], rectRing(30, 60, -7.6 - 60 / (111320 * COS)));
    clic('rp9-layout-fill');
    expect(posees()).toEqual([0, 1, 2, 3]);
    expect(note()).not.toContain('commune');
  });

  const libre = (panels: FreePanel[]) => {
    document.body.innerHTML = '';
    const r = buildFreeEditor(40, panels);
    superposer(r.ctx);
    return r;
  };
  it('placement libre : une copie dans la partie commune est refusée ; au bord de l’autre pan, elle passe', () => {
    const { editor } = libre([{ cx: 0, cy: 0 }]);
    expect(editor.dupliquerSelection([0], 8)).toBe(false);
    expect(editor.freePanels()).toHaveLength(1);
    expect(note()).toContain('un autre pan occupe déjà cet endroit');
    expect(editor.dupliquerSelection([0], 4)).toBe(true); // u de 3 à 5 : bord contre bord
  });
  it('placement libre : un collage dans la partie commune est refusé en bloc, avec la raison', () => {
    viderCollage();
    const src = buildFreeEditor(40, [0, 4].map((u) => ({ cx: -u, cy: 0 })));
    src.editor.setSelection([0, 1]);
    src.editor.copierSelection();
    const { editor, ctx } = libre([]);
    Object.assign((ctx as unknown as { areas: Record<string, unknown>[] }).areas[0], { vertices: rectRing(76, 76) });
    expect(editor.collerSelection()).toBe(false);
    expect(editor.freePanels()).toEqual([]);
    expect(note()).toContain('un autre pan occupe déjà cet endroit');
  });

  // Un dossier déjà superposé garde ses panneaux en double à l'ouverture : le geste de sortie les retire, sur le pan le plus récent.
  const poseDe = (centres: { cx: number; cy: number }[]) => ({ azimuthDeg: 0, tiltDeg: 0, family: 'south', flush: false, kwc: centres.length * 0.5,
    count: centres.length, origin: [-7.6, 33.5], panels: centres, solarAccess: { values: centres.map(() => 1) } });
  type Pan = { id: string; geometrieEnregistree?: ReturnType<typeof poseDe>; renderPlan?: { count: number } | null; annualKwhEnregistre?: number; result?: unknown; verrouille?: boolean };
  const dossier = (occupees: number[], autre: { cx: number; cy: number }[], ouvertEnPremier = false) => {
    const r = cases(occupees);
    const areas = (r.ctx as unknown as { areas: Pan[] }).areas;
    Object.assign(areas[0], { geometrieEnregistree: poseDe(autre), roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, label: 'Zone', neededPanels: 0, result: null, renderPlan: null, annualKwhEnregistre: 900 });
    poserPlansEnregistres(areas as never, 'b');
    if (ouvertEnPremier) areas.reverse();
    document.body.insertAdjacentHTML('beforeend', '<div><p id="rp9-status"></p></div>');
    signalerPansSuperposes(r.ctx);
    return { ...r, autre: () => (r.ctx as unknown as { areas: Pan[] }).areas.find((a) => a.id === 'a')!, dit: () => document.getElementById('rp9-doublons')?.textContent ?? '' };
  };
  const retirer = () => clic('rp9-doublons-retirer');
  it('dossier rouvert superposé : le nombre de doublons est dit, « Retirer » les ôte du pan le plus récent, Annuler les rend', () => {
    const { ctx, editor, posees, autre, dit } = dossier([0, 1, 2, 3], [{ cx: -8, cy: 0 }, { cx: -12, cy: 0 }, { cx: -30, cy: 0 }]);
    expect(dit()).toContain('2 panneaux sont posés là où un autre pan en a déjà');
    expect(mentionDoublons(ctx)).toBe(' (dont 2 en double)');
    expect(posees()).toEqual([0, 1, 2, 3]); // rien n'est retiré sans geste
    retirer();
    expect(posees()).toEqual([0, 1]);
    expect(autre().geometrieEnregistree!.panels).toHaveLength(3);
    expect(mentionDoublons(ctx)).toBe('');
    expect(dit()).toContain('2 panneaux en double retirés (pan « Zone 2 »)');
    expect(document.getElementById('rp9-doublons-retirer')!.hidden).toBe(true);
    editor.undo();
    expect(posees()).toEqual([0, 1, 2, 3]);
    signalerPansSuperposes(ctx);
    expect(dit()).toContain('2 panneaux sont posés');
    expect(dit()).not.toContain('retirés');
  });
  it('le pan le plus récent n’est pas ouvert : sa pose enregistrée est allégée, le pan ouvert ne bouge pas, Annuler rend tout', () => {
    const { editor, posees, autre } = dossier([0, 2], [{ cx: -8, cy: 0 }, { cx: -30, cy: 0 }], true);
    retirer();
    expect(posees()).toEqual([0, 2]);
    expect(autre().geometrieEnregistree).toMatchObject({ panels: [{ cx: -30, cy: 0 }], count: 1, kwc: 0.5, poseManuelle: true });
    expect(autre().geometrieEnregistree).not.toHaveProperty('solarAccess');
    expect(autre()).toMatchObject({ annualKwhEnregistre: 450, renderPlan: { count: 1 } });
    editor.undo();
    expect(autre().geometrieEnregistree!.panels).toHaveLength(2);
    expect(autre()).toMatchObject({ annualKwhEnregistre: 900, renderPlan: { count: 2 } });
  });
  it('un pan entièrement en double, ou verrouillé, n’est pas vidé : la raison est dite', () => {
    const vide = dossier([2, 3], [{ cx: -8, cy: 0 }, { cx: -12, cy: 0 }]);
    retirer();
    expect(vide.posees()).toEqual([2, 3]);
    expect(vide.dit()).toContain('Tous les panneaux du pan « Zone 2 » sont en double : supprimez ce pan ou corrigez son contour.');
    const ferme = dossier([0, 2], [{ cx: -8, cy: 0 }]);
    (ferme.ctx as unknown as { areas: Pan[] }).areas[1].verrouille = true;
    retirer();
    expect(ferme.posees()).toEqual([0, 2]);
    expect(ferme.dit()).toContain('Le pan « Zone 2 » est verrouillé');
  });
  it('pans superposés, panneaux à des endroits différents : aucun panneau en double, aucun bouton', () => {
    dossier([0, 2], [{ cx: -30, cy: 0 }]);
    expect(document.getElementById('rp9-superposition')).not.toBeNull();
    expect(document.getElementById('rp9-doublons')).toBeNull();
  });
});

// P100-02 — après un retrait, le panneau latéral (compte, kWc, plan) et la barre de sélection suivent le dessin.
describe('P100-02 — « Retirer la sélection » met à jour les comptes affichés', () => {
  function monter(mode: 'lattice' | 'free') {
    document.body.innerHTML = '';
    const { map } = makeMap();
    const six = [0, -3, -6, -9, -12, -15].map((cx) => ({ cx, cy: 0 }));
    const plan = makePlan(40);
    (plan.grid as unknown as { panels: unknown[] }).panels = six.map((p) => ({ ...p }));
    const ctx = makeFreeCtx(plan, []);
    Object.assign(ctx, { freeMode: false, freeState: null, layoutOptimalCount: 6 });
    let barre: { rafraichir: () => void } | undefined;
    const editor = createLayoutEditor(ctx, { ...makeDeps(map), onSelectionChange: () => barre?.rafraichir() });
    const hote = document.createElement('div');
    document.body.appendChild(hote);
    barre = creerBarreSelection({ hote: () => hote, editeur: editor, setStatus: () => {}, photographier: () => ctx.pushWorkshopHistory?.() });
    expect(editor.hydrateLayout(six, [-7.6, 33.5], mode)).toBe(true);
    const lu = (id: string) => document.getElementById(`rp9-layout-${id}`)?.textContent ?? '';
    const barreVisible = () => (hote.querySelector('#rp9-barre-selection') as HTMLElement).style.display;
    const clic = (txt: string) => [...hote.querySelectorAll('button')].find((b) => b.textContent === txt)!.click();
    return { editor, lu, barreVisible, clic };
  }

  it.each(['lattice', 'free'] as const)('%s : bouton de la barre, puis Annuler et Rétablir', (mode) => {
    const { editor, lu, barreVisible, clic } = monter(mode);
    const kwcDeSix = lu('kwc');
    expect(lu('count')).toBe('6');
    editor.setSelection([4, 5]);
    clic('Retirer la sélection');
    expect(lu('count')).toBe('4');
    expect(lu('kwc')).not.toBe(kwcDeSix);
    expect(editor.selection()).toEqual([]);
    expect(barreVisible()).toBe('none');
    expect(editor.undo()).toBe(true);
    expect(lu('count')).toBe('6');
    expect(lu('kwc')).toBe(kwcDeSix);
    expect(editor.redo()).toBe(true);
    expect(lu('count')).toBe('4');
  });

  it('retrait direct (proposition d’ombrage, un seul panneau) : le compte et le plan suivent', () => {
    const { editor, lu } = monter('lattice');
    const libres = Number(lu('free'));
    expect(editor.removeCells([0])).toBe(1);
    expect(lu('count')).toBe('5');
    expect(Number(lu('free'))).toBe(libres + 1);
  });
});

describe('E110-12 — « + » en pose libre : le refus dit sa cause', () => {
  const refus = (demiCote: number, panels: FreePanel[], obstacle = false): string => {
    document.body.innerHTML = '';
    const { ctx } = buildFreeEditor(demiCote, panels);
    if (obstacle) ctx.obstacles.push({ id: 'o1', centerLng: -7.6, centerLat: 33.5, lengthM: 20, widthM: 20, type: 'autre' } as never);
    document.getElementById('rp9-layout-plus')!.click();
    expect(ctx.freeState?.panels).toHaveLength(panels.length);
    return document.getElementById('rp9-layout-note')!.textContent ?? '';
  };

  it('contour trop petit, marges, obstacle, toit plein : quatre causes distinctes', () => {
    expect(refus(0.4, [])).toContain('ne tient pas dans le contour');
    expect(refus(1.2, [])).toContain('retrait de rive');
    expect(refus(4, [], true)).toContain('obstacles');
    expect(refus(1.05, [{ cx: 0, cy: 0.5 }, { cx: 0, cy: -0.5 }])).toContain('aucun endroit libre');
  });
});

// Lot 69 — pose par ailes (portrait ET paysage sur un même pan) puis « Placement libre » : chaque panneau garde SA pose.
describe('Lot 69 — le placement libre garde l’orientation de chaque panneau', () => {
  type Pt = [number, number];
  type Pan = { cx: number; cy: number; orient?: 'portrait' | 'landscape' };
  type Geo = { mode?: string; count: number; tiltDeg: number; origin: Pt; azimuthDeg: number; panelOrientation?: string; panels: Pan[] };
  const LAT = 33.5;
  const lngLat = ([x, y]: Pt): Pt => [-7.6 + x / (111319.49 * Math.cos((LAT * Math.PI) / 180)), LAT + y / 111319.49];
  const enL = (W: number, H: number, w: number, d: number): Pt[] => ([[W, H], [0, H], [0, d], [w, d], [w, 0], [W, 0]] as Pt[]).map(([x, y]) => lngLat([-x, -y]));

  /** Les L que la pose automatique (à plat, retrait 0,5 m) remplit dans les DEUX sens. */
  function posesMelangees(): { nom: string; plan: LayoutPlan }[] {
    const out: { nom: string; plan: LayoutPlan }[] = [];
    const setbacksM = { lateralM: 0.5, extremityM: 0.5, parapetM: 0.5 };
    for (const [W, H, w, d] of [16, 14, 18, 15, 13, 12].flatMap((W) => [14, 11, 13, 12].flatMap((H) =>
      [[7, 6], [5, 5], [6, 4]].map(([w, d]) => [W, H, w, d])))) {
      const ring = enL(W, H, w, d);
      const g = solveLive(ring, LAT, 100000, [], {}, { setbacksM }).winner;
      if (g.layout !== 'mixed') continue;
      const pack = packConfig(ring, LAT, { family: g.family, tiltDeg: g.tiltDeg, azimuthDeg: g.azimuthDeg, setbacksM });
      const grid = (g.parAiles && pack.ailes) || pack.mixed!;
      if (new Set(grid.panels.map((p) => p.orient)).size < 2) continue;
      out.push({ nom: `L ${W}×${H} encoche ${w}×${d}`, plan: { pack, grid, tiltDeg: g.tiltDeg, family: g.family, flush: false } });
      if (out.length === 14) break;
    }
    return out;
  }

  function atelier(plan: LayoutPlan) {
    const { map } = makeMap();
    const ctx = makeFreeCtx(plan, []);
    Object.assign(ctx, {
      freeMode: false, freeState: null, layoutOptimalCount: plan.grid.panels.length, activeAreaId: 'z1',
      areas: [{ id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, neededPanels: plan.grid.panels.length, neededAuto: false }],
      neededPanels: plan.grid.panels.length, neededAuto: false,
    });
    const editor = createLayoutEditor(ctx, makeDeps(map));
    const document_ = () => serializeLayout(ctx, null).zones[0].geometry as unknown as Geo;
    return { editor, ctx, document_ };
  }

  /** Paires de rectangles RÉELS (cotes du module selon SA pose) qui se recouvrent, lus comme un lecteur du document. */
  function chevauchements(geo: Geo, plan: LayoutPlan): number {
    const cos = Math.cos((geo.tiltDeg * Math.PI) / 180), a = (geo.azimuthDeg * Math.PI) / 180;
    const rowAxis: Pt = [Math.cos(a), -Math.sin(a)], stack: Pt = [Math.sin(a), Math.cos(a)];
    const dominant = plan.grid.slopeLenM >= plan.grid.rowWidthM ? 'portrait' : 'landscape';
    const r = geo.panels.map((p) => {
      const portrait = (p.orient ?? dominant) === 'portrait';
      return {
        u: p.cx * rowAxis[0] + p.cy * rowAxis[1], v: p.cx * stack[0] + p.cy * stack[1],
        w: portrait ? PANEL2_SHORT_M : PANEL2_LONG_M, d: (portrait ? PANEL2_LONG_M : PANEL2_SHORT_M) * cos,
      };
    });
    let n = 0;
    r.forEach((p, i) => r.slice(i + 1).forEach((q) => {
      if ((p.w + q.w) / 2 - Math.abs(p.u - q.u) > 1e-3 && (p.d + q.d) / 2 - Math.abs(p.v - q.v) > 1e-3) n += 1;
    }));
    return n;
  }
  const lu = (g: Geo) => g.panels.map((p) => `${p.cx.toFixed(6)} ${p.cy.toFixed(6)} ${p.orient}`).sort();

  it('entrée, enregistrement, relecture, sortie puis retour : mêmes panneaux, mêmes poses, aucun chevauchement', () => {
    const cas = posesMelangees();
    expect(cas.length).toBeGreaterThanOrEqual(12);
    expect(cas[0].nom).toBe('L 16×14 encoche 7×6');
    const fautes: string[] = [];
    for (const { nom, plan } of cas) {
      const a = atelier(plan);
      const avant = a.document_();
      a.editor.setFreeMode(true);
      const libre = a.document_();
      const relu = atelier(plan);
      relu.editor.hydrateLayout(libre.panels, libre.origin, 'free');
      const rouvert = relu.document_();
      a.editor.setFreeMode(false);
      a.editor.setFreeMode(true);
      const retour = a.document_();
      if (chevauchements(avant, plan)) fautes.push(`${nom} auto : chevauchement`);
      for (const [etape, g] of [['libre', libre], ['rouvert', rouvert], ['retour', retour]] as const) {
        const n = chevauchements(g, plan);
        if (n) fautes.push(`${nom} ${etape} : ${n} paires en chevauchement (${g.count} panneaux)`);
        if (g.mode !== 'free' || g.panelOrientation !== 'mixed') fautes.push(`${nom} ${etape} : ${g.mode} ${g.panelOrientation}`);
        if (lu(g).join() !== lu(avant).join()) fautes.push(`${nom} ${etape} : panneaux ou poses perdus`);
      }
    }
    expect(fautes).toEqual([]);
  }, 240000);


  it('document d’avant (aucune pose par panneau) : relu et réenregistré tel quel', () => {
    const { plan } = posesMelangees()[0];
    const a = atelier(plan);
    a.editor.setFreeMode(true);
    const neuf = a.document_();
    const ancien = { ...neuf, panelOrientation: undefined, panels: neuf.panels.map(({ cx, cy }) => ({ cx, cy })) };
    const relu = atelier(plan);
    relu.editor.hydrateLayout(ancien.panels, ancien.origin, 'free');
    const rouvert = relu.document_();
    expect(rouvert.panels.map(({ cx, cy }) => ({ cx, cy }))).toStrictEqual(ancien.panels); // au bit près (la numérotation n/rangee s’ajoute, comme avant)
    expect(rouvert.panels.some((p) => 'orient' in p)).toBe(false);
    expect(rouvert.panelOrientation).toBeUndefined();
  });

  it('panneau ajouté : la pose dominante ; panneau remis sur le plan après un re-pavage : la pose de sa case', () => {
    const { plan } = posesMelangees()[0];
    const a = atelier(plan);
    a.editor.setFreeMode(true);
    const g = freeGeomFrom(plan, [])!, st = a.ctx.freeState!;
    const dominante = plan.grid.slopeLenM >= plan.grid.rowWidthM ? 'portrait' : 'landscape';
    const oter = st.panels.findIndex((p) => p.orient === dominante);
    const [ote] = st.panels.splice(oter, 1);
    expect(addFreePanel(st, g, ote.cx, ote.cy, { setbackM: 0, gapM: 0 }).ok).toBe(true);
    expect(st.panels[st.panels.length - 1].orient).toBe(dominante);
    const [sorti] = st.panels.splice(0, 1); // poussé hors du toit : il revient sur la seule case libre, la sienne
    const tenu = tenirPoseLibre({ panels: [...st.panels, { ...sorti, cx: sorti.cx + 100 }] }, g, plan);
    expect(tenu.deplaces).toBe(1);
    expect(tenu.etat.panels[tenu.etat.panels.length - 1]).toEqual(sorti);
    expect(auSensChoisi(tenu.etat, 'portrait').panels.some((p) => p.orient)).toBe(false); // le sélecteur l'emporte
  });
});
