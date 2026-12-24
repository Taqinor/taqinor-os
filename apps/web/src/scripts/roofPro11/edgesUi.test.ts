// @vitest-environment jsdom
// CALX94 — correction MANUELLE du type d'une arête depuis l'atelier : choix du segment au
// clic, sélecteur créé par le module, écriture dans `ctx.areas[].edges`, survie de la
// correction à la sérialisation, et couleur 3D qui suit le type RETENU.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMaps, loadTool, setupDom, squareCorners, traceRoof } from '../../../tests/estimatorRuntimePro11.harnais'; // ACAL2080
import { createRoofTypeSelect } from '../../lib/roofTypeSelect'; // ACAL2080
import { areteAuPoint, createEdgesUi, EDGE_PICK_TOL_M, type EdgeMapLike } from './edgesUi';
import { EDGE_COLOR_BY_TYPE, EDGE_TYPE_LABELS, fusionnerAretesSaisies, type SerializedEdge } from './edges';
import { deserializeLayout, serializeLayout } from './prefill';
import { supplementsParArete } from '../../lib/roofSetbackEdge';
import { poserRetraitsSurPanActif, poserRetraitsSurPansDecoupes } from './retraitsSociete';
import { monterFormesToit } from './formesToit';
import { type Ctx } from './context';
import { panDeTest, ctxDeBase, ptM, TRIANGLE_SUD, TRIANGLE_EST, DIAGONALE_SUD } from './harnaisAtelier';
import { type AreaRecord } from './types';
import { type LngLat } from '../../lib/roof';

/** Contour en mètres. */
function polyM(pts: [number, number][]): LngLat[] {
  return pts.map(([x, y]) => ptM(x, y));
}

/** Carré 10×10 centré sur l'origine, sommets dans l'ordre SO → SE → NE → NO :
 *  segment 0 = côté SUD, 1 = EST, 2 = NORD, 3 = OUEST. */
const CARRE: [number, number][] = [
  [-5, -5],
  [5, -5],
  [5, 5],
  [-5, 5],
];


function zone(id: string, vertices: LngLat[], opts: Partial<AreaRecord> = {}): AreaRecord {
  return panDeTest(id, { vertices, pitchDeg: 30, neededPanels: 10, ...opts });
}

function makeCtx(areas: AreaRecord[], activeId = areas[0].id): Ctx {
  return {
    ...ctxDeBase(areas, activeId),
    activeArea: () => areas.find((a) => a.id === activeId),
    dom: {},
  } as unknown as Ctx;
}

function hote(): HTMLElement {
  const el = document.createElement('div');
  el.id = 'hote-test';
  document.body.appendChild(el);
  return el;
}

// ACAL2080 — le `ctx` du VRAI outil (scène WebGL absente en jsdom) : relevé au passage, rien d'autre ne change.
// ACAL1753 — chaque pavage rendu (`renderScene`) note le nombre de panneaux posés (min(grille, maxCount), comme l'outil).
const outilPris: { ctx: Ctx | null; poses: number[] } = { ctx: null, poses: [] };
vi.mock('./scene3d', async (orig) => {
  const reel = await orig<typeof import('./scene3d')>();
  return { ...reel, createScene3d: (ctx: Ctx, ...r: unknown[]) => {
    outilPris.ctx = ctx;
    const scene = (reel.createScene3d as (...a: unknown[]) => { renderScene: (...a: unknown[]) => unknown })(ctx, ...r);
    const rendre = scene.renderScene;
    scene.renderScene = (...a: unknown[]) => {
      outilPris.poses.push(Math.min((a[1] as { panels: unknown[] }).panels.length, Math.round(a[4] as number)));
      return rendre(...a);
    };
    return scene;
  } };
});

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('CALX94 — choix du segment cliqué (géométrie pure)', () => {
  it('retient le segment le plus proche du clic', () => {
    const ring = polyM(CARRE);
    expect(areteAuPoint(ring, ptM(0, -5.2))).toBe(0); // côté sud
    expect(areteAuPoint(ring, ptM(5.1, 0))).toBe(1); // côté est
    expect(areteAuPoint(ring, ptM(0, 4.9))).toBe(2); // côté nord
    expect(areteAuPoint(ring, ptM(-4.8, 0))).toBe(3); // côté ouest
  });

  it('au-delà de la tolérance de pointage, AUCUNE arête n’est choisie', () => {
    const ring = polyM(CARRE);
    expect(areteAuPoint(ring, ptM(0, 0))).toBeNull(); // centre : 5 m de tout segment
    expect(areteAuPoint(ring, ptM(0, -5 - EDGE_PICK_TOL_M - 0.5))).toBeNull();
  });

  it('contour de moins de 3 sommets : rien à corriger', () => {
    expect(areteAuPoint([ptM(0, 0), ptM(1, 0)], ptM(0.5, 0))).toBeNull();
  });
});

describe('CALX94 — sélecteur de type créé par le module', () => {
  it('crée bouton + sélecteur des SIX types, libellés en français', () => {
    const areas = [zone('z1', polyM(CARRE))];
    createEdgesUi(makeCtx(areas), { anchor: hote() });
    const select = document.getElementById('rp9-edge-type') as HTMLSelectElement;
    expect(document.getElementById('rp9-edge-mode')).toBeTruthy();
    expect(select).toBeTruthy();
    expect(Array.from(select.options).map((o) => o.value)).toEqual([
      'faitage',
      'noue',
      'arretier',
      'egout',
      'rive',
      'inconnue',
    ]);
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual([
      EDGE_TYPE_LABELS.faitage,
      EDGE_TYPE_LABELS.noue,
      EDGE_TYPE_LABELS.arretier,
      EDGE_TYPE_LABELS.egout,
      EDGE_TYPE_LABELS.rive,
      EDGE_TYPE_LABELS.inconnue,
    ]);
    // Rien n'est sélectionné au départ : le sélecteur reste inactif.
    expect(select.disabled).toBe(true);
  });

  it('une page qui fournit déjà le panneau garde SON markup', () => {
    const h = hote();
    h.innerHTML = '<div id="rp9-edge-panel"><select id="rp9-edge-type"><option value="rive">R</option></select></div>';
    createEdgesUi(makeCtx([zone('z1', polyM(CARRE))]), { anchor: h });
    expect(document.querySelectorAll('#rp9-edge-panel')).toHaveLength(1);
    expect((document.getElementById('rp9-edge-type') as HTMLSelectElement).options).toHaveLength(1);
  });

  it('clic carte en mode correction → segment sélectionné, puis le choix du sélecteur écrit la correction', () => {
    const areas = [zone('z1', polyM(CARRE))];
    const ctx = makeCtx(areas);
    const ui = createEdgesUi(ctx, { anchor: hote() });
    ui.setEdgeMode(true);
    expect(ui.handleMapClick(ptM(5.1, 0))).toBe(true);
    expect(ui.selectedEdge()).toBe(1);
    const select = document.getElementById('rp9-edge-type') as HTMLSelectElement;
    expect(select.disabled).toBe(false);
    select.value = 'faitage';
    select.dispatchEvent(new Event('change'));
    expect(areas[0].edges).toEqual([{ index: 1, type: 'faitage', manuel: true }]);
  });

  it('hors mode correction, le clic carte n’est pas capté (le tracé garde son comportement)', () => {
    const ctx = makeCtx([zone('z1', polyM(CARRE))]);
    const ui = createEdgesUi(ctx, { anchor: hote() });
    expect(ui.isEdgeMode()).toBe(false);
    expect(ui.handleMapClick(ptM(5.1, 0))).toBe(false);
    expect(ui.selectedEdge()).toBeNull();
  });

  it('le clic carte n’est abonné à la carte QUE pendant le mode', () => {
    const abonnes: string[] = [];
    const map: EdgeMapLike = {
      on: () => abonnes.push('on'),
      off: () => abonnes.push('off'),
    };
    const ui = createEdgesUi(makeCtx([zone('z1', polyM(CARRE))]), { anchor: hote(), map });
    expect(abonnes).toEqual([]);
    ui.setEdgeMode(true);
    expect(abonnes).toEqual(['on']);
    ui.setEdgeMode(false);
    expect(abonnes).toEqual(['on', 'off']);
  });

  it('un clic loin de tout segment ne corrige rien et le dit', () => {
    const messages: string[] = [];
    const ctx = makeCtx([zone('z1', polyM(CARRE))]);
    const ui = createEdgesUi(ctx, { anchor: hote(), setStatus: (m) => messages.push(m) });
    ui.setEdgeMode(true);
    expect(ui.handleMapClick(ptM(0, 0))).toBe(false);
    expect(ui.selectedEdge()).toBeNull();
    expect(messages.join(' ')).toContain('Aucune arête');
  });
});

describe('CALX94 — la correction voyage par le document', () => {
  /** Carré en pente plein sud, isolé : segment 0 (côté sud) = égout, le reste inconnu. */
  function ctxCarrePentu() {
    const areas = [zone('z1', polyM(CARRE), { facingAzimuthDeg: 180 })];
    return { areas, ctx: makeCtx(areas) };
  }

  it('une arête corrigée survit à DEUX serializeLayout consécutifs', () => {
    const { areas, ctx } = ctxCarrePentu();
    const ui = createEdgesUi(ctx, { anchor: hote() });
    const avant = serializeLayout(ctx).zones[0].edges!;
    expect(avant[0]).toEqual({ index: 0, type: 'egout' });

    ui.setEdgeType(0, 'faitage');
    const un = serializeLayout(ctx).zones[0].edges!;
    expect(un[0]).toEqual({ index: 0, type: 'faitage', manuel: true });
    const deux = serializeLayout(ctx).zones[0].edges!;
    expect(deux[0]).toEqual({ index: 0, type: 'faitage', manuel: true });
    // La saisie est bien sur l'enregistrement de zone, pas seulement dans le JSON.
    expect(areas[0].edges?.find((e) => e.index === 0)?.manuel).toBe(true);
  });

  it('une arête NON corrigée reste re-déduite quand le toit change', () => {
    const { areas, ctx } = ctxCarrePentu();
    const ui = createEdgesUi(ctx, { anchor: hote() });
    ui.setEdgeType(0, 'faitage');
    // Le pan devient PLAT : la déduction repasse tous les segments en « rive »…
    areas[0].roofType = 'flat';
    (ctx as unknown as { roofType: string }).roofType = 'flat';
    const edges = serializeLayout(ctx).zones[0].edges!;
    expect(edges.filter((e) => e.type === 'rive').map((e) => e.index)).toEqual([1, 2, 3]);
    // … sauf celui que l'utilisateur a corrigé.
    expect(edges[0]).toEqual({ index: 0, type: 'faitage', manuel: true });
  });

  // lot22 (R83 O5) — le panneau lisait l'enregistrement figé du pan (toit « plat » d'avant la saisie) : « Rive (déduit du tracé) »
  // sur un pan que la sérialisation écrit égout / inconnue. Le pan ACTIF se lit sur le `ctx` vivant, comme `serializeLayout`.
  it('le pan actif est déduit sur l’état VIVANT : le type affiché est celui que « Enregistrer » écrit', () => {
    const areas = [zone('z1', polyM(CARRE), { roofType: 'flat', facingAzimuthDeg: 90, pitchDeg: 10 })];
    const ctx = makeCtx(areas);
    Object.assign(ctx as unknown as Record<string, unknown>, { roofType: 'pitched', facingAzimuthDeg: 180, pitchDeg: 30 });
    const ui = createEdgesUi(ctx, { anchor: hote() });
    const ecrits = serializeLayout(ctx).zones[0].edges!.map((e) => e.type);
    expect(ecrits).toEqual(['egout', 'inconnue', 'inconnue', 'inconnue']);
    expect([0, 1, 2, 3].map((i) => ui.typeArete(i))).toEqual(ecrits);
    ui.selectEdge(1);
    expect(document.body.textContent).toContain('Arête nº2 — Inconnue (déduit du tracé).');
    expect(document.body.textContent).not.toContain('Rive (déduit du tracé)');
  });

  it('la couleur 3D du segment suit le type RETENU (corrigé compris)', () => {
    const { ctx } = ctxCarrePentu();
    const ui = createEdgesUi(ctx, { anchor: hote() });
    expect(ui.typeArete(0)).toBe('egout');
    expect(ui.couleurArete(0)).toBe(EDGE_COLOR_BY_TYPE.egout);
    ui.setEdgeType(0, 'noue');
    expect(ui.typeArete(0)).toBe('noue');
    expect(ui.couleurArete(0)).toBe(EDGE_COLOR_BY_TYPE.noue);
  });

  it('crochet CALX93 : la pente SAISIE du pan voyage jusqu’à la déduction (arêtier réel)', () => {
    const sud = zone('sud', polyM(TRIANGLE_SUD), { facingAzimuthDeg: 180, pitchDeg: 30 });
    const est = zone('est', polyM(TRIANGLE_EST), { facingAzimuthDeg: 90, pitchDeg: 30 });
    const ctx = makeCtx([sud, est]);
    const edges = serializeLayout(ctx).zones[0].edges!;
    expect(edges[DIAGONALE_SUD].type).toBe('arretier');
  });

  it('sans pente saisie, la même diagonale reste « inconnue » (jamais supposée)', () => {
    const sud = zone('sud', polyM(TRIANGLE_SUD), { facingAzimuthDeg: 180, pitchDeg: Number.NaN });
    const est = zone('est', polyM(TRIANGLE_EST), { facingAzimuthDeg: 90, pitchDeg: Number.NaN });
    const ctx = makeCtx([sud, est]);
    const edges = serializeLayout(ctx).zones[0].edges!;
    expect(edges[DIAGONALE_SUD].type).toBe('inconnue');
  });
});

describe('ACAL562 — retyper à la main une arête déduite « inconnue » (ce que la déduction produit)', () => {
  const degagements = {
    retraits_par_arete: [
      { type: 'egout', retrait_m: 0.4, source: 'notice X' },
      { type: 'rive', retrait_m: 0.3, source: 'notice X' },
      { type: 'faitage', retrait_m: 0.2, source: 'notice X' },
    ],
  };
  function ctxSousTable(table: unknown) {
    const areas = [zone('z1', polyM(CARRE), { facingAzimuthDeg: 180 })];
    const ctx = makeCtx(areas);
    (ctx as unknown as { opts: unknown }).opts = { reglagesAtelier: { degagements: table } };
    return { areas, ctx };
  }

  it('2 rives + 1 faîtage retypés sur des arêtes inconnues, 1 égout déduit ⇒ 3 retraits distincts société', () => {
    const { areas, ctx } = ctxSousTable(degagements);
    poserRetraitsSurPanActif(ctx); // fermeture du pan : seul l'égout déduit reçoit 0,4
    const ui = createEdgesUi(ctx, { anchor: hote() });
    ui.setEdgeType(1, 'rive');
    ui.setEdgeType(2, 'faitage');
    ui.setEdgeType(3, 'rive');
    // L'état écrit par le retypage lui-même (avant toute re-fusion à la sérialisation).
    expect(areas[0].edges!.map((e) => e.retraitM)).toEqual([0.4, 0.3, 0.2, 0.3]);
    serializeLayout(ctx);
    const edges = serializeLayout(ctx).zones[0].edges!;
    expect(edges.map((e) => e.retraitM)).toEqual([0.4, 0.3, 0.2, 0.3]);
    expect(edges.every((e) => e.retraitOrigine === 'societe')).toBe(true);
    expect(new Set(edges.map((e) => e.retraitM)).size).toBe(3);
  });

  it('un retrait SAISI n’est jamais écrasé ; un type absent de la table ne reçoit aucun chiffre', () => {
    const { areas, ctx } = ctxSousTable(degagements);
    areas[0].edges = [{ index: 1, type: 'inconnue', retraitM: 0.9 }];
    const ui = createEdgesUi(ctx, { anchor: hote() });
    ui.setEdgeType(1, 'rive');
    ui.setEdgeType(2, 'noue');
    const edges = areas[0].edges!;
    expect(edges.find((e) => e.index === 1)).toEqual({ index: 1, type: 'rive', manuel: true, retraitM: 0.9 });
    expect(edges.find((e) => e.index === 2)).toEqual({ index: 2, type: 'noue', manuel: true });
  });

  /** Lot 21 (D1) — `index → retraitM` porté par des arêtes (0 compris) : ce que la séance pave / ce que le document déclare. */
  const retraits = (edges: readonly SerializedEdge[] | undefined) =>
    Object.fromEntries((edges ?? []).filter((e) => e.retraitM !== undefined).map((e) => [e.index, e.retraitM]));
  /** Enregistrer, rouvrir (plan rejoué : arêtes relues telles quelles), ré-enregistrer sans geste. */
  function allerRetour(ctx: Ctx) {
    const doc = JSON.parse(JSON.stringify(serializeLayout(ctx))) as ReturnType<typeof serializeLayout>;
    const relus = deserializeLayout(doc);
    const ctx2 = makeCtx(relus);
    (ctx2 as unknown as { opts: unknown }).opts = (ctx as unknown as { opts: unknown }).opts;
    return { doc: doc.zones[0].edges, rouvert: relus[0].edges, reenregistre: serializeLayout(ctx2).zones[0].edges };
  }

  it('D1 — pan SANS retrait société (fermé avant la table, plan rejoué) : retyper une arête n’en pose aucun ; séance = document ; rouvrir puis enregistrer ne change rien', () => {
    const { areas, ctx } = ctxSousTable(degagements);
    createEdgesUi(ctx, { anchor: hote() }).setEdgeType(1, 'faitage');
    expect(retraits(areas[0].edges)).toEqual({}); // (iii) en séance
    const { doc, rouvert, reenregistre } = allerRetour(ctx);
    expect(retraits(doc)).toEqual(retraits(areas[0].edges)); // (i) le document dit ce que la séance a pavé
    expect(retraits(doc)).toEqual({}); // (iii) l'enregistrement n'en invente aucun
    expect(supplementsParArete(rouvert, 0)).toEqual(supplementsParArete(areas[0].edges, 0)); // (ii) même anneau posable
    expect(reenregistre).toEqual(doc); // (ii)
  });

  it('D1 — pan SOUS table : retypes + retrait saisi 0 gardé ; séance = document ; rouvrir puis enregistrer ne change rien', () => {
    const { areas, ctx } = ctxSousTable(degagements);
    poserRetraitsSurPanActif(ctx); // fermeture : égout 0,4
    areas[0].edges = [...areas[0].edges!, { index: 2, type: 'inconnue', retraitM: 0 }]; // mesuré à ras, saisi
    const ui = createEdgesUi(ctx, { anchor: hote() });
    ui.setEdgeType(1, 'rive');
    ui.setEdgeType(2, 'faitage');
    expect(retraits(areas[0].edges)).toEqual({ 0: 0.4, 1: 0.3, 2: 0 }); // (iv) rive reçoit la table ; (v) le 0 saisi reste
    const { doc, rouvert, reenregistre } = allerRetour(ctx);
    expect(retraits(doc)).toEqual(retraits(areas[0].edges)); // (i)
    expect(supplementsParArete(rouvert, 0)).toEqual(supplementsParArete(areas[0].edges, 0)); // (ii)
    expect(reenregistre).toEqual(doc); // (ii)
  });

  it('R1 — pan fermé sous une table SANS aucun de ses types déduits (rive + faîtage, pas d’égout) : retyper en rive pose 0,3 ; séance = document = pan rouvert', () => {
    const { areas, ctx } = ctxSousTable({ retraits_par_arete: [{ type: 'rive', retrait_m: 0.3 }, { type: 'faitage', retrait_m: 0.2 }] });
    poserRetraitsSurPanActif(ctx); // fermeture : rien à poser (égout absent de la table), mais le pan est fermé sous table
    expect(retraits(areas[0].edges)).toEqual({});
    createEdgesUi(ctx, { anchor: hote() }).setEdgeType(1, 'rive');
    expect(retraits(areas[0].edges)).toEqual({ 1: 0.3 }); // séance
    const { doc, rouvert, reenregistre } = allerRetour(ctx);
    expect(retraits(doc)).toEqual({ 1: 0.3 }); // document
    expect(supplementsParArete(rouvert, 0)).toEqual(supplementsParArete(areas[0].edges, 0)); // pan rouvert
    expect(reenregistre).toEqual(doc);
    // Le pan rouvert (plan rejoué : la fermeture ne repose rien) reste sous table : un second retypage pose aussi.
    const relus = deserializeLayout(JSON.parse(JSON.stringify(serializeLayout(ctx))) as ReturnType<typeof serializeLayout>);
    const ctx2 = makeCtx(relus);
    (ctx2 as unknown as { opts: unknown }).opts = (ctx as unknown as { opts: unknown }).opts;
    createEdgesUi(ctx2, { anchor: hote() }).setEdgeType(3, 'faitage');
    expect(retraits(relus[0].edges)).toEqual({ 1: 0.3, 3: 0.2 });
  });

  it('(a) table non servie (`chargerReglagesAtelier` → null) / (a2) table changée depuis la pose : le document garde le retrait de la séance', () => {
    for (const plusTard of [null, { retraits_par_arete: [{ type: 'egout', retrait_m: 0.8 }] }]) {
      const { areas, ctx } = ctxSousTable(degagements);
      poserRetraitsSurPanActif(ctx); // fermeture : égout 0,4 (ce que la séance pave)
      expect(retraits(areas[0].edges)).toEqual({ 0: 0.4 });
      (ctx as unknown as { opts: unknown }).opts = { reglagesAtelier: plusTard && { degagements: plusTard } };
      const { doc, rouvert, reenregistre } = allerRetour(ctx);
      expect(retraits(doc)).toEqual({ 0: 0.4 });
      expect(supplementsParArete(rouvert, 0)).toEqual(supplementsParArete(areas[0].edges, 0));
      expect(reenregistre).toEqual(doc);
    }
  });

  it('(b) type re-déduit après la fermeture (face 180 → 0, puce « Face du pan ») : le document garde le retrait où la séance l’a pavé', () => {
    const { areas, ctx } = ctxSousTable(degagements);
    poserRetraitsSurPanActif(ctx); // fermeture : égout 0,4 sur l'arête 0
    expect(retraits(areas[0].edges)).toEqual({ 0: 0.4 });
    areas[0].facingAzimuthDeg = 0;
    (ctx as unknown as { facingAzimuthDeg: number }).facingAzimuthDeg = 0;
    const { doc, rouvert, reenregistre } = allerRetour(ctx);
    expect(retraits(doc)).toEqual({ 0: 0.4 });
    expect(supplementsParArete(rouvert, 0)).toEqual(supplementsParArete(areas[0].edges, 0));
    expect(reenregistre).toEqual(doc);
  });

  /** ACAL1504 — le geste de R68 : puce « Forme » choisie AVANT « Créer le toit », puis fermeture du contour. La fermeture
   *  pose la table sur le pan, puis la forme en attente le REMPLACE par des pans neufs (`decouperContour`) ; le remplacement
   *  est celui de `roof-tool-pro11.ts` (`formesToit.appliquer` : splice, puis pose de la table sur les pans découpés). */
  function formeAvantCreerLeToit(forme: 'flat' | 'gable', table: unknown) {
    const contour = polyM([[-1.5, -0.75], [1.5, -0.75], [1.5, 0.75], [-1.5, 0.75]]); // 3 × 1,5 m
    const areas = [zone('area-1', contour, { roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180 })];
    const ctx = makeCtx(areas);
    (ctx as unknown as { opts: unknown }).opts = { reglagesAtelier: { degagements: table } };
    let ferme = false;
    let decoupes: AreaRecord[] = [];
    const formes = monterFormesToit({
      ancre: null, contour: () => (ferme ? contour : []), pente: () => 20, existants: () => areas, obstacles: () => 0,
      setStatus: () => {},
      appliquer: (pans) => {
        areas.splice(0, 1, ...pans);
        poserRetraitsSurPansDecoupes(ctx, pans);
        decoupes = pans;
      },
    });
    formes.cliquer(forme); // contour encore ouvert : la forme est retenue
    ferme = true;
    poserRetraitsSurPanActif(ctx); // `close()` → `poserRetraitsPuisRecalculer`
    formes.rafraichir(); // rendu d'après fermeture → la forme retenue s'applique
    return { areas, decoupes };
  }
  const tableR68 = { retraits_par_arete: [{ type: 'rive', retrait_m: 0.8 }, { type: 'egout', retrait_m: 0.4 }, { type: 'faitage', retrait_m: 0.2 }] };

  it('ACAL1504 — « Plat » choisi avant « Créer le toit » 3 × 1,5 : le pan découpé garde la table (4 rives à 0,80 m, fermé sous table) et le document la porte', () => {
    const { areas, decoupes } = formeAvantCreerLeToit('flat', tableR68);
    expect(decoupes.map((p) => p.id)).toEqual(['area-2']); // le pan fermé sous table a bien été remplacé
    expect(retraits(areas[0].edges)).toEqual({ 0: 0.8, 1: 0.8, 2: 0.8, 3: 0.8 });
    expect(areas[0].fermeSousTable).toBe(true);
    const doc = serializeLayout(makeCtx(areas, 'area-2')).zones[0];
    expect(retraits(doc.edges)).toEqual({ 0: 0.8, 1: 0.8, 2: 0.8, 3: 0.8 });
    expect(doc.fermeSousTable).toBe(true);
  });

  it('ACAL1504 — « 2 pans » choisi avant « Créer le toit » : CHAQUE pan découpé est fermé sous table et le faîtage commun reçoit 0,20 m', () => {
    const { areas, decoupes } = formeAvantCreerLeToit('gable', tableR68);
    expect(decoupes).toHaveLength(2);
    for (const p of areas) {
      expect(p.fermeSousTable).toBe(true);
      expect(p.edges?.some((e) => e.type === 'faitage' && e.retraitM === 0.2 && e.retraitOrigine === 'societe')).toBe(true);
    }
  });

  it('ACAL1504 — sans table : la découpe ne pose aucun retrait et ne marque aucun pan', () => {
    const { areas } = formeAvantCreerLeToit('flat', undefined);
    expect(retraits(areas[0].edges)).toEqual({});
    expect(areas[0].fermeSousTable).toBeUndefined();
  });

  it('sans table : aucun retrait posé par un retypage', () => {
    const { areas, ctx } = ctxSousTable(undefined);
    createEdgesUi(ctx, { anchor: hote() }).setEdgeType(1, 'rive');
    expect(areas[0].edges!.find((e) => e.index === 1)).toEqual({ index: 1, type: 'rive', manuel: true });
  });
});

describe('CALX94 — fusionnerAretesSaisies (fonction pure)', () => {
  const deduites: SerializedEdge[] = [
    { index: 0, type: 'egout' },
    { index: 1, type: 'inconnue' },
  ];

  it('sans aucune saisie, la déduction passe telle quelle', () => {
    expect(fusionnerAretesSaisies(undefined, deduites)).toEqual(deduites);
    expect(fusionnerAretesSaisies([], deduites)).toEqual(deduites);
  });

  it('un type déduit puis re-déduit n’est jamais marqué « manuel »', () => {
    const existantes: SerializedEdge[] = [{ index: 0, type: 'rive' }];
    expect(fusionnerAretesSaisies(existantes, deduites)![0]).toEqual({ index: 0, type: 'egout' });
  });

  it('le retrait SAISI par arête est reporté, même sans correction de type', () => {
    const existantes: SerializedEdge[] = [{ index: 1, type: 'inconnue', retraitM: 1.2 }];
    expect(fusionnerAretesSaisies(existantes, deduites)![1]).toEqual({ index: 1, type: 'inconnue', retraitM: 1.2 });
  });

  it('un retrait illisible ou négatif n’est pas reporté (jamais un nombre inventé)', () => {
    const existantes = [
      { index: 0, type: 'rive', retraitM: -1 },
      { index: 1, type: 'rive', retraitM: Number.NaN },
    ] as unknown as SerializedEdge[];
    const out = fusionnerAretesSaisies(existantes, deduites)!;
    expect(out.every((e) => !('retraitM' in e))).toBe(true);
  });

  it('une saisie dont le segment n’existe plus est abandonnée, jamais rattachée ailleurs', () => {
    const existantes: SerializedEdge[] = [{ index: 7, type: 'faitage', manuel: true }];
    const out = fusionnerAretesSaisies(existantes, deduites)!;
    expect(out).toEqual(deduites);
  });

  it('aucune arête déduite ⇒ rien à écrire (la clé n’est pas émise)', () => {
    expect(fusionnerAretesSaisies([{ index: 0, type: 'rive', manuel: true }], [])).toBeUndefined();
  });
});

describe('CALX99 — prendre l’azimut d’un pan depuis une arête cliquée', () => {
  it('crée le bouton « Prendre l’azimut… » à côté du bouton de correction de type', () => {
    const areas = [zone('z1', polyM(CARRE))];
    createEdgesUi(makeCtx(areas), { anchor: hote() });
    expect(document.getElementById('rp9-edge-mode')).toBeTruthy();
    expect(document.getElementById('rp9-edge-azimuth-mode')).toBeTruthy();
  });

  it('une page qui fournit déjà le panneau garde SON markup (pas de bouton azimut ajouté)', () => {
    const h = hote();
    h.innerHTML = '<div id="rp9-edge-panel"><select id="rp9-edge-type"><option value="rive">R</option></select></div>';
    createEdgesUi(makeCtx([zone('z1', polyM(CARRE))]), { anchor: h });
    expect(document.getElementById('rp9-edge-azimuth-mode')).toBeNull();
  });

  it('clic sur le côté EST en mode azimut écrit ctx.facingAzimuthDeg (90°, cap+90) et facingManual, sans sélection persistée', () => {
    const areas = [zone('z1', polyM(CARRE), { facingAzimuthDeg: 180, facingManual: false })];
    const ctx = makeCtx(areas);
    const ui = createEdgesUi(ctx, { anchor: hote() });
    ui.setAzimuthMode(true);
    expect(ui.handleMapClick(ptM(5.1, 0))).toBe(true); // côté EST (segment 1 : SE→NE, cap 0 → normale 90°)
    expect(ctx.facingAzimuthDeg).toBeCloseTo(90, 3);
    expect(ctx.facingManual).toBe(true);
    expect(areas[0].facingManual).toBe(true); // même geste que les boutons cardinaux
    expect(ui.selectedEdge()).toBeNull(); // le mode azimut ne persiste aucune sélection de type
  });

  it('sur le côté SUD (arête est-ouest), la normale rend 180° — l’exemple du Done', () => {
    const areas = [zone('z1', polyM(CARRE), { facingAzimuthDeg: 0 })];
    const ctx = makeCtx(areas);
    const ui = createEdgesUi(ctx, { anchor: hote() });
    ui.setAzimuthMode(true);
    expect(ui.handleMapClick(ptM(0, -5.2))).toBe(true); // côté SUD (segment 0)
    expect(ctx.facingAzimuthDeg).toBeCloseTo(180, 3);
  });

  it('un clic loin de tout segment ne pose aucun azimut et le dit', () => {
    const messages: string[] = [];
    const areas = [zone('z1', polyM(CARRE), { facingAzimuthDeg: 33 })];
    const ctx = makeCtx(areas);
    const ui = createEdgesUi(ctx, { anchor: hote(), setStatus: (m) => messages.push(m) });
    ui.setAzimuthMode(true);
    expect(ui.handleMapClick(ptM(0, 0))).toBe(false); // centre : hors tolérance de tout côté
    expect(ctx.facingAzimuthDeg).toBe(33); // rien n’a bougé
    expect(ctx.facingManual).toBe(false);
    expect(messages.join(' ')).toContain('Aucune arête');
  });

  it('hors mode azimut, le clic carte n’écrit aucun azimut', () => {
    const areas = [zone('z1', polyM(CARRE), { facingAzimuthDeg: 33 })];
    const ctx = makeCtx(areas);
    const ui = createEdgesUi(ctx, { anchor: hote() });
    expect(ui.isAzimuthMode()).toBe(false);
    expect(ui.handleMapClick(ptM(5.1, 0))).toBe(false); // mode « type » : aucune arête sous tolérance sélectionnée non plus, mais surtout aucun azimut écrit
    expect(ctx.facingAzimuthDeg).toBe(33);
  });

  it('les deux modes « clic sur arête » sont mutuellement exclusifs', () => {
    const ctx = makeCtx([zone('z1', polyM(CARRE))]);
    const ui = createEdgesUi(ctx, { anchor: hote() });
    ui.setEdgeMode(true);
    expect(ui.isEdgeMode()).toBe(true);
    ui.setAzimuthMode(true);
    expect(ui.isAzimuthMode()).toBe(true);
    expect(ui.isEdgeMode()).toBe(false); // armer l'azimut désarme la correction de type

    ui.setEdgeMode(true);
    expect(ui.isEdgeMode()).toBe(true);
    expect(ui.isAzimuthMode()).toBe(false); // et réciproquement
  });

  it('l’abonnement carte est UN SEUL abonnement, partagé par les deux modes', () => {
    const abonnes: string[] = [];
    const map: EdgeMapLike = {
      on: () => abonnes.push('on'),
      off: () => abonnes.push('off'),
    };
    const ui = createEdgesUi(makeCtx([zone('z1', polyM(CARRE))]), { anchor: hote(), map });
    expect(abonnes).toEqual([]);
    ui.setAzimuthMode(true);
    expect(abonnes).toEqual(['on']);
    // Basculer vers l'autre mode ne désabonne/réabonne pas (toujours au moins un mode armé).
    ui.setEdgeMode(true);
    expect(abonnes).toEqual(['on']);
    ui.setEdgeMode(false);
    expect(abonnes).toEqual(['on', 'off']);
  });
});

// ACAL2080 — l'OUTIL monté (`initRoofToolPro8`, carte factice) : à l'étape Toit, la disposition restée ouverte (pose
// libre, ou rangées : le jumeau) ne rend plus les poignées de coin inertes. Le geste est celui de la carte : appui sur
// la pastille `rp9-pts` du coin, glissé, relâché ; le coin suit, le contour est redessiné et le document le porte.
describe('ACAL2080 — étape Toit, pose libre ouverte : glisser un coin d’un pan fermé déplace ce coin', () => {
  beforeEach(() => {
    fakeMaps.length = 0; outilPris.ctx = null;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it.each([
    ['pose libre', true],
    ['rangées (jumeau)', false],
  ])('ACAL2080 — %s : le coin 1 suit le pointeur, les pastilles sont redessinées, le document enregistre le coin déplacé', async (_nom, libre) => {
    const init = await loadTool();
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document) });
    const map = fakeMaps[0];
    const ctx = outilPris.ctx!;
    traceRoof(map); // 4 coins puis « Terminer » : pan fermé
    expect(ctx.closed).toBe(true);
    // L'instance du module que l'outil lit (rechargé à chaque test par `vi.resetModules`) : l'hôte déclare l'étape Toit.
    const { poserEtapeAtelier } = await import('./presentationCarte');
    poserEtapeAtelier(map as never, 'toit');
    Object.assign(ctx, { layoutMode: true, freeMode: libre }); // la disposition restée ouverte depuis l'étape Panneaux
    const [lng0, lat0] = ctx.vertices[1];
    const autres = ctx.vertices.filter((_, i) => i !== 1).map((v) => [...v]);
    const dLng = 2 / 111320; const dLat = 1 / 111320; // ~2 m vers l'est, ~1 m vers le nord : le contour reste simple
    map.queryHits['rp9-pts'] = [{ properties: { idx: 1 } }]; // la pastille du coin 1 est sous le pointeur
    map.fire('mousedown', { lngLat: { lng: lng0, lat: lat0 }, point: { x: 0, y: 0 }, originalEvent: {}, preventDefault() {} });
    map.fire('mousemove', { lngLat: { lng: lng0 + dLng, lat: lat0 + dLat }, point: { x: 5, y: 5 } });
    map.fire('mouseup', { lngLat: { lng: lng0 + dLng, lat: lat0 + dLat }, point: { x: 5, y: 5 } });
    expect(ctx.vertices[1][0]).toBeCloseTo(lng0 + dLng, 12);
    expect(ctx.vertices[1][1]).toBeCloseTo(lat0 + dLat, 12);
    expect(ctx.vertices.filter((_, i) => i !== 1)).toEqual(autres);
    const pts = map.sourceData['rp9-pts'] as { features: { geometry: { coordinates: number[] }; properties: { idx: number } }[] };
    expect(pts.features.find((f) => f.properties.idx === 1)!.geometry.coordinates).toEqual(ctx.vertices[1]);
    const zone = serializeLayout(ctx).zones.find((z) => z.id === ctx.activeAreaId)!;
    expect(zone.vertices[1]).toEqual(ctx.vertices[1]);
  });
});

// ACAL1753 / ACAL1966 — l'OUTIL monté (`initRoofToolPro8`, carte factice) avec la table de la société « rive 0,80 m » :
// on trace un plat NEUF 3 × 1,5 m et on ferme (« Terminer » → `close()`). Le VRAI `close()` pose les retraits de la
// société AVANT le premier pavage : un seul rendu, 0 panneau ; et la pastille d'état (appel réel de
// `statutSurfaceTropPetite` avec les arêtes du pan actif) nomme les retraits d'arête et la largeur réelle du pan.
describe('ACAL1753 — close() de l’outil : la table de la société avant le premier pavage', () => {
  beforeEach(() => {
    fakeMaps.length = 0; outilPris.ctx = null; outilPris.poses = [];
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });

  async function fermerPlat3x15() {
    const init = await loadTool();
    init({
      maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document),
      reglagesAtelier: { degagements: { retraits_par_arete: [{ type: 'rive', retrait_m: 0.8 }] } },
    } as Parameters<typeof init>[0]);
    const map = fakeMaps[0];
    const lat0 = 33.59;
    const dLat = 1.5 / 111320;
    const dLng = 3 / (111320 * Math.cos((lat0 * Math.PI) / 180));
    vi.useFakeTimers();
    for (const [lng, lat] of [[-7.62, lat0], [-7.62 + dLng, lat0], [-7.62 + dLng, lat0 + dLat], [-7.62, lat0 + dLat]]) {
      map.fire('click', { lngLat: { lng, lat }, point: { x: 0, y: 0 } });
      vi.advanceTimersByTime(241);
    }
    vi.useRealTimers();
    expect(outilPris.poses, 'aucun pavage avant la fermeture').toEqual([]);
    (document.getElementById('rp9-finish') as HTMLButtonElement).click(); // close()
    return outilPris.ctx!;
  }

  it('ACAL1753 — plat neuf 3 × 1,5 m, table rive 0,80 m : close() pave UNE fois, avec les 4 rives à 0,80 m, et pose 0 panneau', async () => {
    const ctx = await fermerPlat3x15();
    expect(ctx.closed).toBe(true);
    expect(outilPris.poses, 'un seul pavage à la fermeture, déjà avec les retraits : 0 panneau').toEqual([0]);
    const edges = ctx.activeArea()!.edges!;
    expect(edges).toHaveLength(4);
    for (const e of edges) expect(e).toMatchObject({ type: 'rive', retraitM: 0.8, retraitOrigine: 'societe' });
  });

  it('ACAL1966 — même fermeture : la pastille d’état nomme les retraits des 4 arêtes et la largeur réelle du pan (1,50 m)', async () => {
    await fermerPlat3x15();
    const statut = document.getElementById('rp9-status')!.textContent ?? '';
    expect(statut).toBe('Aucun module : les retraits saisis sur 4 arêtes (0,80 m, 0,80 m, 0,80 m et 0,80 m) ne laissent aucune surface posable sur ce pan de 1,50 m de large. Élargissez le tracé.');
    expect(statut).not.toContain('0,00 m sur 0,00 m');
  });
});

// ACAL1739 — l'onglet Avancé ne montre qu'UN chiffre d'inclinaison : sur un toit en pente, le bloc propre au plat
// (`rp9-flat-only` : « Inclinaison — Recommandé 29° », curseur, azimut) est masqué et le bloc pente (inclinaison
// appliquée = pente) est seul visible ; sur un toit plat, le bloc plat revient. L'OUTIL monté, vrai clic sur les puces.
describe('ACAL1739 — un seul chiffre d’inclinaison : le bloc « recommandé » du plat est masqué sur un toit en pente', () => {
  beforeEach(() => {
    fakeMaps.length = 0; outilPris.ctx = null;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('ACAL1739 — toit en pente : bloc plat (inclinaison recommandée, curseur) masqué, bloc pente visible ; retour au plat : l’inverse', async () => {
    const init = await loadTool();
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document) });
    const plat = document.getElementById('rp9-flat-only')!;
    const pente = document.getElementById('rp9-pitched-controls')!;
    (document.querySelector('[data-rooftype="pitched"]') as HTMLButtonElement).click();
    expect(plat.hidden).toBe(true);
    expect(pente.hidden).toBe(false);
    (document.querySelector('[data-rooftype="flat"]') as HTMLButtonElement).click();
    expect(plat.hidden).toBe(false);
    expect(pente.hidden).toBe(true);
  });
});

// Face et égout — l'OUTIL monté : la note de face ne parle de l'égout que s'il a été DÉSIGNÉ (`manuel: true`, à l'écran ou
// dans le document). Un égout déduit est rangé sans `manuel` : il vient de l'ancienne face, et ne prouve rien contre la neuve.
describe('Face et égout — la note de face suit l’égout désigné, jamais un égout déduit', () => {
  beforeEach(() => {
    fakeMaps.length = 0; outilPris.ctx = null;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  const note = () => document.getElementById('rp9-facing-note')!.textContent ?? '';
  const face = (az: string) => (document.querySelector(`[data-facing="${az}"]`) as HTMLButtonElement).click();
  async function rouvrir(facingAzimuthDeg: number, edges: SerializedEdge[]) {
    const doc = {
      version: 2, pin: { lat: 33.59, lng: -7.62 }, outline: [], billKwh: null, activeAreaId: 'z1',
      zones: [{ id: 'z1', label: 'Toit', vertices: squareCorners(16), obstacles: [], roofType: 'pitched', pitchDeg: 30,
        facingAzimuthDeg, facingManual: true, neededPanels: 12, neededAuto: false, edges }],
    };
    const init = await loadTool();
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document),
      hydrate: { devis: { id: 9, geometrie: { roof_layout: doc as never }, cibleVendue: false } } } as Parameters<typeof init>[0]);
    fakeMaps[0].fire('load', {});
    return outilPris.ctx!;
  }
  /** Le geste de l'utilisateur : « Corriger le type d'une arête », clic sur le côté sud, choix dans la liste. */
  function typerCoteSud(ctx: Ctx, type: string) {
    const mode = document.getElementById('rp9-edge-mode') as HTMLButtonElement;
    if (mode.getAttribute('aria-pressed') !== 'true') mode.click();
    const [a, b] = ctx.vertices;
    fakeMaps[0].fire('click', { lngLat: { lng: (a[0] + b[0]) / 2, lat: (a[1] + b[1]) / 2 }, point: { x: 0, y: 0 } });
    const liste = document.getElementById('rp9-edge-type') as HTMLSelectElement;
    liste.value = type; liste.dispatchEvent(new Event('change'));
  }

  it('égout déduit et rangé dans le document : la face corrigée à 90° ou 270° n’affiche rien sur l’égout', async () => {
    await rouvrir(180, [{ index: 0, type: 'egout' }, { index: 1, type: 'inconnue' }, { index: 2, type: 'inconnue' }, { index: 3, type: 'inconnue' }]);
    for (const az of ['90', '270', '135']) { face(az); expect(note()).toBe('Face tenue pour ce pan (forme du toit ou votre réglage) : elle ne change pas toute seule.'); } // E110-7
  });

  it('E110-7 — pan nord rouvert actif : le curseur « Sens de la pente » dit la face du pan (Nord · 0°), et la note ne prétend pas à un réglage', async () => {
    await rouvrir(0, []);
    expect(document.getElementById('rp9-facing-value')!.textContent).toBe('Nord · 0°');
    expect((document.getElementById('rp9-facing-range') as HTMLInputElement).value).toBe('0');
    expect(note()).not.toContain('réglée à la main');
  });

  it('égout désigné et rangé dans le document : dite à l’ouverture, sans nombre de panneaux ; muette à 180°', async () => {
    await rouvrir(135, [{ index: 0, type: 'egout', manuel: true }]);
    expect(note()).toContain('n’est pas perpendiculaire à l’égout (écart de 45°)');
    expect(note()).not.toMatch(/panneau|au lieu de/);
    face('180');
    expect(note()).not.toContain('égout');
  });

  it('insérer ou supprimer un sommet : l’égout désigné reste sur son côté, ou tombe en le disant', async () => {
    const ctx = await rouvrir(180, [{ index: 0, type: 'egout', manuel: true }, { index: 1, type: 'rive', manuel: true }]);
    Object.assign(fakeMaps[0], { getZoom: () => 20 });
    const designees = () => ctx.areas[0].edges!.filter((e) => e.manuel).map((e) => [e.index, e.type]);
    const [a, b] = ctx.vertices;
    fakeMaps[0].fire('dblclick', { lngLat: { lng: (a[0] + b[0]) / 2, lat: (a[1] + b[1]) / 2 }, point: { x: 0, y: 0 }, preventDefault() {} });
    expect(ctx.vertices).toHaveLength(5);
    expect(designees()).toEqual([[0, 'egout'], [1, 'egout'], [2, 'rive']]);
    const supprimer = (idx: number) => {
      fakeMaps[0].queryHits['rp9-pts'] = [{ properties: { idx } }];
      fakeMaps[0].fire('mousedown', { lngLat: { lng: 0, lat: 0 }, point: { x: 0, y: 0 }, originalEvent: { altKey: true }, preventDefault() {} });
    };
    supprimer(4); // le coin nord-ouest ne borde aucun côté désigné
    expect(ctx.vertices).toHaveLength(4);
    expect(designees()).toEqual([[0, 'egout'], [1, 'egout'], [2, 'rive']]);
    supprimer(1); // le sommet inséré borde les deux moitiés de l'égout
    expect(designees()).toEqual([[1, 'rive']]);
    expect(document.getElementById('rp9-status')!.textContent).toContain('Le type choisi sur ce côté est retiré');
  });

  it('« Prendre l’azimut sur une arête » met à jour le curseur et la lecture de la face', async () => {
    const ctx = await rouvrir(180, []);
    const curseur = document.getElementById('rp9-facing-range') as HTMLInputElement;
    Object.assign(curseur, { min: '0', max: '360' });
    (document.getElementById('rp9-edge-azimuth-mode') as HTMLButtonElement).click();
    const [, b, c] = ctx.vertices; // le côté est
    fakeMaps[0].fire('click', { lngLat: { lng: (b[0] + c[0]) / 2, lat: (b[1] + c[1]) / 2 }, point: { x: 0, y: 0 } });
    expect(ctx.facingAzimuthDeg).toBeCloseTo(90, 3);
    expect(Number(curseur.value)).toBeCloseTo(90, 0);
    expect(document.getElementById('rp9-facing-value')!.textContent).toContain('90°');
  });

  it('la note suit aussitôt le type d’une arête et le déplacement d’un coin', async () => {
    const ctx = await rouvrir(135, []);
    expect(note()).not.toContain('égout');
    typerCoteSud(ctx, 'egout');
    expect(note()).toContain('(écart de 45°)');
    typerCoteSud(ctx, 'rive');
    expect(note()).not.toContain('égout');
    face('180');
    typerCoteSud(ctx, 'egout');
    expect(note()).not.toContain('égout');
    (document.getElementById('rp9-edge-mode') as HTMLButtonElement).click(); // mode refermé : le coin redevient saisissable
    const { poserEtapeAtelier } = await import('./presentationCarte');
    poserEtapeAtelier(fakeMaps[0] as never, 'toit');
    // Le coin sud-est monte de 8 m : le côté sud tourne de 27° (8 m sur 16 m), la face restée à 180° s'en écarte d'autant.
    const [lng, lat] = ctx.vertices[1]; const haut = { lng, lat: lat + 8 / 111320 };
    fakeMaps[0].queryHits['rp9-pts'] = [{ properties: { idx: 1 } }];
    fakeMaps[0].fire('mousedown', { lngLat: { lng, lat }, point: { x: 0, y: 0 }, originalEvent: {}, preventDefault() {} });
    fakeMaps[0].fire('mousemove', { lngLat: haut, point: { x: 5, y: 5 } });
    fakeMaps[0].fire('mouseup', { lngLat: haut, point: { x: 5, y: 5 } });
    expect(ctx.vertices[1][1]).toBeCloseTo(haut.lat, 12);
    expect(note()).toContain('(écart de 27°)');
  });
});
