// Montage partagé des tests de l'optimiseur : un contexte de toit plat (zone unique) et ses dépendances simulées.
import { vi } from 'vitest';
import { type Ctx } from './context';
import type { createOptimizer } from './optimizer';

export function montagePlat(vertices: number[][], opts: Record<string, unknown>, neededPanels: number) {
  const [cLng, cLat] = [(vertices[0][0] + vertices[2][0]) / 2, (vertices[0][1] + vertices[2][1]) / 2];
  const pan = { id: 'z1', label: 'Zone 1', vertices, obstacles: [], roofType: 'flat' };
  const ctx = {
    closed: true, vertices, roofType: 'flat', areas: [pan], activeAreaId: 'z1', activeArea: () => pan, opts, dom: {},
    centroid: [cLng, cLat], centroidLat: cLat, pinned: new Set<string>(), sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
    v4YieldCache: new Map(), overhangM: 0, documentRelu: null, batiments: [], environment: [], shadeObstructions: [], obstacles: [],
    neededAuto: false, neededPanels, devisMode: true, cibleVendue: false, layoutPlan: null, layoutState: null, layoutOptimalCount: 0, useRecommended: true,
    freeMode: false, freeState: null,
  } as unknown as Ctx;
  // Même effet que scene3d::renderScene : un rendu de l'optimiseur (sans occupation) remet la disposition à null.
  const renderScene = vi.fn((pack: unknown, grid: { panels: unknown[] }, tiltDeg: number, family: string, maxCount: number, flush: boolean, occ?: Set<number>) => {
    if (occ) return;
    Object.assign(ctx, { layoutPlan: { pack, grid, tiltDeg, family, flush }, layoutOptimalCount: Math.min(grid.panels.length, Math.round(maxCount)), layoutState: null });
  });
  const deps = { renderScene, paintComparison: vi.fn(), highlightRow: vi.fn(), syncProductionWindow: vi.fn(), prefillLead: vi.fn(),
    syncChips: vi.fn(), renderMatrixOptimumCard: vi.fn(), monthlyBill: () => 0, obstructionRings: () => [], obstructionClearances: () => [], setStatus: vi.fn() };
  return { ctx, pan, deps: deps as unknown as Parameters<typeof createOptimizer>[1] };
}

/** Dépendances simulées d'un optimiseur dont le rendu ne fait que noter le nombre de panneaux dessinés (`noter`). */
export function depsQuiNotent(noter: (n: number) => void) {
  return {
    renderScene: (_p: unknown, _g: unknown, _t: unknown, _f: unknown, n: number) => noter(n), paintComparison: vi.fn(), highlightRow: vi.fn(),
    syncProductionWindow: vi.fn(), prefillLead: vi.fn(), syncChips: vi.fn(), renderMatrixOptimumCard: vi.fn(), monthlyBill: () => 800,
    obstructionRings: vi.fn(() => []), obstructionClearances: () => [], setStatus: vi.fn(),
  } as unknown as Parameters<typeof createOptimizer>[1];
}
