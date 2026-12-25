// ACAL262 — la 3D publique dessine chaque pan avec SON module (cotes) et les
// tables des surfaces de pose publiées (ACAL261). Fonctions pures, sans WebGL.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PANEL2_LONG_M, PANEL2_SHORT_M } from '../../lib/roofPro2';
import { buildViewerModel, inferPanelPose, parseRoofLayout, type RoofLayoutZoneGeometry } from '../../lib/proposition';
import { buildViewerFullPlan, gridFromGeometry } from './viewerFullModel';
import { orientationEmise } from './orientationDocument';
import { PLAN_DEG2M, modulesDuDocument, panelQuadsLngLat } from './modulesGeo';
import { buildZone } from './viewerOnly';

const M550 = { id: 'm550', longueurMm: 2279, largeurMm: 1134, pmaxWc: 550 };

function geo(extra: Partial<RoofLayoutZoneGeometry> = {}): RoofLayoutZoneGeometry {
  return {
    azimuthDeg: 180,
    tiltDeg: 17,
    family: 'south',
    flush: true, // une seule colonne => pose de repli portrait => grand cote dans la pente
    count: 1,
    origin: [-7.6, 33.5],
    panels: [{ cx: 0, cy: 0 }],
    ...extra,
  };
}

const GEO_BRUT = {
  azimuthDeg: 180,
  tiltDeg: 17,
  family: 'south',
  flush: true,
  count: 1,
  origin: [-7.6, 33.5],
  panels: [{ cx: 0, cy: 0 }],
};

function layoutBrut(zoneGeo: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    version: 2,
    zones: [
      {
        id: 'z1',
        label: 'Pan 1',
        vertices: [[-7.6001, 33.4999], [-7.5999, 33.4999], [-7.5999, 33.5001], [-7.6001, 33.5001]],
        geometry: zoneGeo,
      },
    ],
    ...extra,
  };
}

describe('ACAL262 - grille au module du pan', () => {
  it('grille au module du pan (slopeLenM 2.279)', () => {
    const grid = gridFromGeometry(geo({ moduleId: 'm550' }), [M550]);
    expect(grid.slopeLenM).toBeCloseTo(2.279, 6);
    expect(grid.rowWidthM).toBeCloseTo(1.134, 6);
    expect(grid.kwc).toBeCloseTo(0.55, 6);
  });

  it('repli PANEL2_* seulement sans module (ancien devis, module inconnu)', () => {
    for (const grid of [
      gridFromGeometry(geo()),
      gridFromGeometry(geo({ moduleId: 'm550' }), []),
      gridFromGeometry(geo({ moduleId: 'inconnu' }), [M550]),
    ]) {
      expect(grid.slopeLenM).toBe(PANEL2_LONG_M);
      expect(grid.rowWidthM).toBe(PANEL2_SHORT_M);
    }
  });

  it('deux pans, deux modules : chacun garde SES cotes', () => {
    const autre = { id: 'm400', longueurMm: 1722, largeurMm: 1134, pmaxWc: 400 };
    expect(gridFromGeometry(geo({ moduleId: 'm400' }), [M550, autre]).slopeLenM).toBeCloseTo(1.722, 6);
    expect(gridFromGeometry(geo({ moduleId: 'm550' }), [M550, autre]).slopeLenM).toBeCloseTo(2.279, 6);
  });

  it('angleDeg du mode free est porte par le panneau', () => {
    const grid = gridFromGeometry(
      geo({ mode: 'free', moduleId: 'm550', panels: [{ cx: 0, cy: 0, angleDeg: 17 }] }),
      [M550],
    );
    expect((grid.panels[0] as { angleDeg?: number }).angleDeg).toBe(17);
  });
});

describe('ACAL262 - tables des surfaces de pose', () => {
  it('tables de surface de pose', () => {
    const layout = parseRoofLayout(
      layoutBrut(
        { ...GEO_BRUT, moduleId: 'm550' },
        {
          modules: [M550],
          poseSurfaces: [
            { id: 'omb1', kind: 'ombriere', tiltDeg: 10, engine: { modules: 60, rowPitchM: 5, tables: [{ x0: 0, x1: 6, y0: 0, y1: 2.3 }] } },
            { id: 'poubelle', kind: 'inconnu' },
          ],
        },
      ),
    );
    const plan = buildViewerFullPlan(layout);
    expect(plan).not.toBeNull();
    expect(plan!.surfacesPose).toHaveLength(1); // le genre inconnu est ignore
    expect(plan!.surfacesPose[0].engine?.tables).toEqual([{ x0: 0, x1: 6, y0: 0, y1: 2.3 }]);
    expect(plan!.zones[0].plan!.grid.slopeLenM).toBeCloseTo(2.279, 6);
  });

  it('un ancien devis (sans les nouvelles cles) reste rendu, sans surface', () => {
    const plan = buildViewerFullPlan(parseRoofLayout(layoutBrut(GEO_BRUT)));
    expect(plan!.surfacesPose).toEqual([]);
    expect(plan!.zones[0].plan!.grid.slopeLenM).toBe(PANEL2_LONG_M);
  });
});

// Documents MIXTES réels de la pose automatique sur trois toits en L (centres au dixième de mm, `p` portrait,
// `l` paysage) : la pose par ailes mêle les deux sens dans le même plan et `panels[].orient` le porte.
const L_MIXTES = [
  { nom: 'L13x12-7x6', azimuthDeg: 180, tiltDeg: 0, origin: [-7.5999318, 33.5000539] as [number, number],
    pts: '-5.6828,4.8080,p -4.3598,4.8080,p -3.0368,4.8080,p -1.7138,4.8080,p -5.6828,2.3740,p -4.3598,2.3740,p -3.0368,2.3740,p -1.7138,2.3740,p -5.1423,0.0635,l -2.7383,0.0635,l -5.1423,-1.2895,l -2.7383,-1.2895,l -0.3343,-1.2895,l 2.0697,-1.2895,l 4.4737,-1.2895,l -5.1423,-2.6425,l -2.7383,-2.6425,l -0.3343,-2.6425,l 2.0697,-2.6425,l 4.4737,-2.6425,l -5.1423,-3.9955,l -2.7383,-3.9955,l -0.3343,-3.9955,l 2.0697,-3.9955,l 4.4737,-3.9955,l -5.1423,-5.3485,l -2.7383,-5.3485,l -0.3343,-5.3485,l 2.0697,-5.3485,l 4.4737,-5.3485,l' },
  { nom: 'L14x11-6x5', azimuthDeg: 180, tiltDeg: 0, origin: [-7.5999210, 33.5000509] as [number, number],
    pts: '-6.1423,4.6818,l -3.7383,4.6818,l -1.3343,4.6818,l -6.1423,3.3288,l -3.7383,3.3288,l -1.3343,3.3288,l -6.1423,1.9758,l -3.7383,1.9758,l -1.3343,1.9758,l -6.1423,0.6228,l -3.7383,0.6228,l -1.3343,0.6228,l -6.1423,-0.7302,l -3.7383,-0.7302,l -1.3343,-0.7302,l 1.0697,-0.7302,l 3.4737,-0.7302,l -6.1423,-2.0832,l -3.7383,-2.0832,l -1.3343,-2.0832,l 1.0697,-2.0832,l 3.4737,-2.0832,l -6.1423,-3.4362,l -3.7383,-3.4362,l -1.3343,-3.4362,l 1.0697,-3.4362,l 3.4737,-3.4362,l -6.1423,-4.7892,l -3.7383,-4.7892,l -1.3343,-4.7892,l 1.0697,-4.7892,l 3.4737,-4.7892,l 6.0162,-1.9907,p 6.0162,-4.4247,p' },
  { nom: 'L14x11-5x5r90', azimuthDeg: 180, tiltDeg: 0, origin: [-7.6000610, 33.5000689] as [number, number],
    pts: '0.6092,5.0093,p 1.9322,5.0093,p 3.2552,5.0093,p 4.5782,5.0093,p 0.6092,2.5753,p 1.9322,2.5753,p 3.2552,2.5753,p 4.5782,2.5753,p -4.6828,0.1413,p -3.3598,0.1413,p -2.0368,0.1413,p -0.7138,0.1413,p 0.6092,0.1413,p 1.9322,0.1413,p 3.2552,0.1413,p 4.5782,0.1413,p -4.6828,-2.2927,p -3.3598,-2.2927,p -2.0368,-2.2927,p -0.7138,-2.2927,p 0.6092,-2.2927,p 1.9322,-2.2927,p 3.2552,-2.2927,p 4.5782,-2.2927,p -4.6828,-4.7267,p -3.3598,-4.7267,p -2.0368,-4.7267,p -0.7138,-4.7267,p 0.6092,-4.7267,p 1.9322,-4.7267,p 3.2552,-4.7267,p 4.5782,-4.7267,p -3.9503,-7.0152,l -1.5463,-7.0152,l 0.8577,-7.0152,l 3.2617,-7.0152,l' },
];
const docMixte = (c: (typeof L_MIXTES)[number]) => {
  const panels = c.pts.split(' ').map((s) => {
    const [cx, cy, o] = s.split(',');
    return { cx: Number(cx), cy: Number(cy), orient: (o === 'p' ? 'portrait' : 'landscape') as 'portrait' | 'landscape' };
  });
  return geo({
    azimuthDeg: c.azimuthDeg, tiltDeg: c.tiltDeg, origin: c.origin, flush: false,
    panelOrientation: 'mixed', count: panels.length, panels,
  });
};

/** Coins (ENU, m) des modules tels que scene3d les pose : la grille dit les cotes, `orient` les échange. */
function rectsDeLaGrille(g: RoofLayoutZoneGeometry, grid: ReturnType<typeof gridFromGeometry>): Rect[] {
  const dominantPortrait = grid.slopeLenM >= grid.rowWidthM;
  const cos = Math.cos((g.tiltDeg * Math.PI) / 180);
  const a = (g.azimuthDeg * Math.PI) / 180;
  return grid.panels.map((p) => {
    const orient = (p as { orient?: string }).orient;
    const swapped = !!orient && (orient === 'portrait') !== dominantPortrait;
    const w = swapped ? grid.slopeLenM : grid.rowWidthM;
    const d = (swapped ? grid.rowWidthM : grid.slopeLenM) * cos;
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => {
      const x = (i * w) / 2;
      const y = (j * d) / 2;
      return [p.cx + x * Math.cos(a) + y * Math.sin(a), p.cy - x * Math.sin(a) + y * Math.cos(a)] as Pt;
    });
  });
}

type Pt = [number, number];
type Rect = Pt[];
/** Axes séparateurs : deux rectangles se recouvrent de plus de 2 mm sur chacun de leurs axes. */
function recouvre(a: Rect, b: Rect): boolean {
  return [a[0], a[1], b[0], b[1]].every((_, k) => {
    const r = k < 2 ? a : b;
    const i = k % 2;
    const [ux, uy] = [r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]];
    const n = Math.hypot(ux, uy);
    const pa = a.map((p) => (p[0] * ux + p[1] * uy) / n);
    const pb = b.map((p) => (p[0] * ux + p[1] * uy) / n);
    return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > 2e-3;
  });
}
const pairesEnChevauchement = (rects: Rect[]) =>
  rects.reduce((n, a, i) => n + rects.slice(i + 1).filter((b) => recouvre(a, b)).length, 0);

describe('pose mixte (L par ailes) - la 3D de la proposition dessine chaque module dans SON sens', () => {
  it.each(L_MIXTES)('$nom : zéro chevauchement, centres et sens du document', (cas) => {
    const g = docMixte(cas);
    const grid = gridFromGeometry(g);
    const rects = rectsDeLaGrille(g, grid);
    expect(rects).toHaveLength(g.panels.length);
    expect(pairesEnChevauchement(rects)).toBe(0);
    grid.panels.forEach((p, i) => {
      expect([p.cx, p.cy]).toEqual([g.panels[i].cx, g.panels[i].cy]);
      // Côté le long de la rangée : petit côté en portrait, grand côté en paysage.
      const [u, v] = [rects[i][0], rects[i][1]];
      const attendu = g.panels[i].orient === 'portrait' ? PANEL2_SHORT_M : PANEL2_LONG_M;
      expect(Math.hypot(v[0] - u[0], v[1] - u[1])).toBeCloseTo(attendu, 6);
    });
  });
});

describe('pose mixte - les rectangles du plan 2D (panelQuadsLngLat) suivent le sens de chaque module', () => {
  it.each(L_MIXTES)('$nom : mêmes rectangles que la 3D, zéro chevauchement', (cas) => {
    const g = docMixte(cas);
    const grid = gridFromGeometry(g);
    const kx = PLAN_DEG2M * Math.cos((g.origin[1] * Math.PI) / 180);
    const quads = panelQuadsLngLat(g.origin, grid.panels, grid.slopeLenM, grid.rowWidthM, g.tiltDeg, g.azimuthDeg);
    const rects: Rect[] = quads.map((q) => q.map(([lng, lat]) => [(lng - g.origin[0]) * kx, (lat - g.origin[1]) * PLAN_DEG2M] as Pt));
    expect(pairesEnChevauchement(rects)).toBe(0);
    rectsDeLaGrille(g, grid).forEach((r, i) => r.forEach((coin, k) => {
      expect(rects[i][k][0]).toBeCloseTo(coin[0], 3);
      expect(rects[i][k][1]).toBeCloseTo(coin[1], 3);
    }));
  });
});

// `three` est déclaré sans types (src/types/three-shim.d.ts) : la seule forme lue ici, écrite localement.
type MaillageInstancie = {
  isInstancedMesh?: boolean; count: number;
  geometry: { parameters: { width: number; height: number } };
  getMatrixAt(i: number, m: unknown): void;
};

describe('pose mixte - la visionneuse simplifiée (repli de la proposition) suit le sens de chaque module', () => {
  it.each(L_MIXTES)('$nom : zéro chevauchement, chaque module à ses cotes', (cas) => {
    const g = docMixte(cas);
    const zone = buildViewerModel(parseRoofLayout(layoutBrut({ ...g })))!.zones[0];
    const racine = new THREE.Group();
    buildZone(racine, zone, [], null, false);
    const im = (racine.children as MaillageInstancie[]).find((o) => o.isInstancedMesh)!;
    expect(im.count).toBe(g.panels.length);
    const boite = im.geometry.parameters;
    const m = new THREE.Matrix4();
    const rects: Rect[] = g.panels.map((p, i) => {
      im.getMatrixAt(i, m);
      const coins = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) =>
        new THREE.Vector3((x * boite.width) / 2, (y * boite.height) / 2, 0).applyMatrix4(m));
      const petit = Math.min(zone.panelAlongM, zone.panelSlopeM);
      const grand = Math.max(zone.panelAlongM, zone.panelSlopeM);
      expect(coins[0].distanceTo(coins[1])).toBeCloseTo(p.orient === 'portrait' ? petit : grand, 3);
      return coins.map((c) => [c.x, c.y] as Pt);
    });
    expect(pairesEnChevauchement(rects)).toBe(0);
  });
});

// Documents PORTRAIT réels sans `panels[].orient` : le sens n'est écrit qu'au pan (`panelOrientation`). Un toit en T
// dont les ailes ont toutes le même sens, et un ancien devis en L (écrit avant la pose par ailes).
const PORTRAITS = [
  { nom: 'T16-11-3-9-5, ailes de même sens', tiltDeg: 0, origin: [-7.5999246, 33.5000517] as [number, number],
    pts: '-6.3495,4.058 -5.0265,4.058 -3.7035,4.058 -2.3805,4.058 -1.0575,4.058 0.2655,4.058 1.5885,4.058 2.9115,4.058 4.2345,4.058 5.5575,4.058 6.8805,4.058 8.2035,4.058 -6.3495,1.624 -5.0265,1.624 -3.7035,1.624 -2.3805,1.624 -1.0575,1.624 0.2655,1.624 1.5885,1.624 2.9115,1.624 4.2345,1.624 5.5575,1.624 6.8805,1.624 8.2035,1.624 -3.3495,-2.124 -2.0265,-2.124 -0.7035,-2.124 0.6195,-2.124 -3.3495,-4.558 -2.0265,-4.558 -0.7035,-4.558 0.6195,-4.558' },
  { nom: 'ancien L13x12-7x6', tiltDeg: 10, origin: [-7.5999318, 33.5000539] as [number, number],
    pts: '-5.6818,4.8261 -4.3588,4.8261 -3.0358,4.8261 -1.7128,4.8261 -5.6818,1.7086 -4.3588,1.7086 -3.0358,1.7086 -1.7128,1.7086 -5.6818,-1.409 -4.3588,-1.409 -3.0358,-1.409 -1.7128,-1.409 -0.3898,-1.409 0.9332,-1.409 2.2562,-1.409 3.5792,-1.409 4.9022,-1.409 -5.6818,-4.5265 -4.3588,-4.5265 -3.0358,-4.5265 -1.7128,-4.5265 -0.3898,-4.5265 0.9332,-4.5265 2.2562,-4.5265 3.5792,-4.5265 4.9022,-4.5265' },
];
const docPortrait = (c: (typeof PORTRAITS)[number]) => {
  const panels = c.pts.split(' ').map((s) => ({ cx: Number(s.split(',')[0]), cy: Number(s.split(',')[1]) }));
  return geo({ tiltDeg: c.tiltDeg, origin: c.origin, flush: false, panelOrientation: 'portrait', count: panels.length, panels });
};

describe('pose portrait écrite au pan seulement - plan 2D et repli dessinent comme la 3D', () => {
  it.each(PORTRAITS)('$nom : plan 2D aux rectangles de la 3D, zéro chevauchement', (cas) => {
    const g = docPortrait(cas);
    const kx = PLAN_DEG2M * Math.cos((g.origin[1] * Math.PI) / 180);
    const [pan] = modulesDuDocument(layoutBrut({ ...g }));
    const rects: Rect[] = pan.quads.map((q) => q.map(([lng, lat]) => [(lng - g.origin[0]) * kx, (lat - g.origin[1]) * PLAN_DEG2M] as Pt));
    expect(rects).toHaveLength(g.panels.length);
    expect(pairesEnChevauchement(rects)).toBe(0);
    rectsDeLaGrille(g, gridFromGeometry(g)).forEach((r, i) => r.forEach((coin, k) => {
      expect(rects[i][k][0]).toBeCloseTo(coin[0], 3);
      expect(rects[i][k][1]).toBeCloseTo(coin[1], 3);
    }));
  });

  it.each(PORTRAITS)('$nom : visionneuse de repli en portrait, zéro chevauchement', (cas) => {
    const g = docPortrait(cas);
    const zone = buildViewerModel(parseRoofLayout(layoutBrut({ ...g })))!.zones[0];
    expect([zone.panelPose, zone.panelAlongM, zone.panelSlopeM]).toEqual(['portrait', PANEL2_SHORT_M, PANEL2_LONG_M]);
    const racine = new THREE.Group();
    buildZone(racine, zone, [], null, false);
    const im = (racine.children as MaillageInstancie[]).find((o) => o.isInstancedMesh)!;
    const boite = im.geometry.parameters;
    const m = new THREE.Matrix4();
    const rects: Rect[] = g.panels.map((_p, i) => {
      im.getMatrixAt(i, m);
      return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => {
        const c = new THREE.Vector3((x * boite.width) / 2, (y * boite.height) / 2, 0).applyMatrix4(m);
        return [c.x, c.y] as Pt;
      });
    });
    expect(pairesEnChevauchement(rects)).toBe(0);
  });
});

// Un module du catalogue de 1,134 m de large, quatre colonnes sur deux rangées ; le dernier module est tourné à la main.
const M580 = { id: 'm580', longueurMm: 2278, largeurMm: 1134, pmaxWc: 580 };
const COTES_580 = { longM: 2.278, courtM: 1.134 };
const poseeAvecUnTourne = (pas: number, rang: number, extra: Partial<RoofLayoutZoneGeometry> = {}) => {
  const droits = [0, 1].flatMap((r) => [0, 1, 2, 3].map((c) => ({ cx: c * pas, cy: -r * rang })));
  const panels = [...droits, { cx: 4 * pas + 0.4, cy: -rang, angleDeg: 90 }];
  return geo({ moduleId: 'm580', tiltDeg: 0, flush: false, count: panels.length, panels, ...extra });
};
/** Les rectangles du plan 2D de l'ERP (le VRAI `modulesDuDocument`), en mètres dans le repère du pan. */
function planErp(g: RoofLayoutZoneGeometry): Rect[] {
  const kx = PLAN_DEG2M * Math.cos((g.origin[1] * Math.PI) / 180);
  const [pan] = modulesDuDocument(layoutBrut({ ...g }, { modules: [M580] }));
  return pan.quads.map((q) => q.map(([lng, lat]) => [(lng - g.origin[0]) * kx, (lat - g.origin[1]) * PLAN_DEG2M] as Pt));
}
const largeurs = (rects: Rect[]) => [...new Set(rects.map((r) => Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]).toFixed(3)))];
const droitsDe = (g: RoofLayoutZoneGeometry, rects: Rect[]) => rects.filter((_, i) => !g.panels[i].angleDeg);

describe('un module tourné à la main n’efface pas le sens des autres', () => {
  it('écrit par l’atelier puis relu par le plan 2D : les autres restent en portrait, sans chevauchement', () => {
    const brut = poseeAvecUnTourne(1.154, 2.3);
    const g = { ...brut, ...orientationEmise({ panelOrientation: 'portrait' }, brut.panels) };
    expect(g.panelOrientation).toBe('portrait');
    const rects = droitsDe(g, planErp(g));
    expect(largeurs(rects)).toEqual(['1.134']);
    expect(pairesEnChevauchement(rects)).toBe(0);
    expect(g.panels.at(-1)!.angleDeg).toBe(90);
  });

  it('ancien document sans sens écrit : la 3D le retrouve aux cotes du module posé', () => {
    const portrait = poseeAvecUnTourne(1.154, 2.3);
    expect(inferPanelPose(portrait, COTES_580)).toBe('portrait');
    expect(inferPanelPose(poseeAvecUnTourne(2.298, 1.2), COTES_580)).toBe('landscape');
    expect(gridFromGeometry(portrait, [M580]).rowWidthM).toBeCloseTo(1.134, 6);
  });

  const SENS = [['portrait', 1.154, 2.3, 1.134], ['landscape', 2.298, 1.2, 2.278]] as const;
  const tourner = (g: RoofLayoutZoneGeometry, angle: (i: number) => number) => ({ ...g, panels: g.panels.map((p, i) => ({ ...p, angleDeg: angle(i) })) });

  it('ancien document : un pan entièrement tourné à 180° garde son sens', () => {
    for (const [sens, pas, rang, largeur] of SENS) {
      const g = tourner(poseeAvecUnTourne(pas, rang), () => 180);
      expect(inferPanelPose(g, COTES_580)).toBe(sens);
      expect(gridFromGeometry(g, [M580]).rowWidthM).toBeCloseTo(largeur, 6);
    }
  });

  it('ancien document : un seul module droit ne suffit pas, les autres centres mesurent le pas', () => {
    for (const [sens, pas, rang] of SENS) expect(inferPanelPose(tourner(poseeAvecUnTourne(pas, rang), (i) => (i ? 90 : 0)), COTES_580)).toBe(sens);
  });

  it('ancien document : un module tourné hors trame ne brouille pas la mesure des droits', () => {
    for (const [sens, pas, rang] of SENS) {
      const g = poseeAvecUnTourne(pas, rang);
      const panels = [...g.panels.slice(0, -1), { cx: pas + 0.4, cy: -2 * rang, angleDeg: 90 }];
      expect(inferPanelPose({ ...g, panels }, COTES_580)).toBe(sens);
    }
  });

  // Modules couchés posés au pas de L'AUTRE sens (geste « Symétrie » en diagonale) : leur emprise est échangée.
  const trame = (pas: number, rang: number, x0: number, extra: { angleDeg?: number }) => [0, 1].flatMap((r) => [0, 1, 2].map((c) => ({ cx: x0 + c * pas, cy: -r * rang, ...extra })));

  it('ancien document : un pan entièrement à 90° au pas de l’autre sens garde son sens', () => {
    for (const [sens, pas, rang] of [['portrait', 2.298, 1.2], ['landscape', 1.154, 2.3]] as const) {
      for (const angleDeg of [90, 270, -90]) expect(inferPanelPose(geo({ moduleId: 'm580', panels: trame(pas, rang, 0, { angleDeg }) }), COTES_580)).toBe(sens);
    }
  });

  it('ancien document : la moitié à 90° au pas de l’autre sens ne renverse pas le pan', () => {
    for (const [sens, pas, rang, autrePas, autreRang] of [['portrait', 1.154, 2.3, 2.298, 1.2], ['landscape', 2.298, 1.2, 1.154, 2.3]] as const) {
      const panels = [...trame(pas, rang, 0, {}), ...trame(autrePas, autreRang, 3 * pas + 2.5, { angleDeg: 90 })];
      expect(inferPanelPose(geo({ moduleId: 'm580', panels }), COTES_580)).toBe(sens);
    }
  });

  it('ancien document sans sens écrit : le plan 2D suit les positions qui prouvent le sens', () => {
    for (const [pas, rang, largeur] of [[1.154, 2.3, '1.134'], [2.298, 1.2, '2.278']] as const) {
      const g = poseeAvecUnTourne(pas, rang);
      expect(largeurs(droitsDe(g, planErp(g)))).toEqual([largeur]);
      expect(pairesEnChevauchement(droitsDe(g, planErp(g)))).toBe(0);
    }
  });

  it('positions qui ne prouvent rien (modules espacés) : le repli paysage reste', () => {
    expect(largeurs(planErp(poseeAvecUnTourne(3, 3)))).toEqual(['2.278']);
  });
});
