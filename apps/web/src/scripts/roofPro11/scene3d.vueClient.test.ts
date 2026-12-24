// ACAL1839 — page « Montrer au client » : la scène d'un 2e pan (panneaux, obstacles, calques d'édition).
import { JSDOM } from 'jsdom';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScene3d } from './scene3d';
import { DEG2M } from './constants';
import { TEINTES_PRESENTATION } from './jeuPresentation';
import { poserPresentation, CALQUES_EDITION } from './presentationCarte';
import type { Ctx } from './context';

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
