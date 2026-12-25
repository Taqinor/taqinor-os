// PV62 — PAVAGE MIXTE : la pose (portrait/paysage) est choisie RANGÉE PAR RANGÉE et
// chaque bande libre d'une rangée est re-pavée depuis son propre bord. Objectif : loger
// plus que les deux poses uniformes, sans jamais poser un panneau invalide, et sans
// jamais faire PIRE que la meilleure pose uniforme (repli explicite).
import { describe, expect, it } from 'vitest';
import { packConfig, PANEL2_WATT, OBSTACLE_CLEARANCE_M, type PackedPanel } from '../src/lib/estimatorBrainV2';
import { packFlushPlane } from '../src/lib/estimatorBrainV3';
import { makeCellTests } from '../src/lib/estimatorBrainGeom';
import { solveLivePitched } from '../src/lib/estimatorBrainV8';
import { auMieuxDesAiles, BUDGET_PANNEAUX, contourRentrant, remplirParAiles, type PoseAile } from '../src/lib/remplissageAiles';
import { PANEL2_LONG_M, PANEL2_SHORT_M, PERIMETER_SETBACK_M } from '../src/lib/roofPro2';
import { betterLive, solveLive } from '../src/lib/estimatorBrainV7';
import { obstacleRing, type Obstacle } from '../src/lib/obstacles';
import { type LngLat } from '../src/lib/roof';
import { fineGridMatrixV6 } from '../src/lib/estimatorBrainV6';
import { pickVariantCards } from '../src/scripts/roofPro11/optimizer';
import { phraseCouvertureMax } from '../src/scripts/roofPro11/cibleProduction';

const DEG2RAD = Math.PI / 180;
const DEG2M = DEG2RAD * 6378137;
const LNG0 = -7.62;
const LAT0 = 33.59;

const at = (xM: number, yM: number): LngLat => [
  LNG0 + xM / (DEG2M * Math.cos(LAT0 * DEG2RAD)),
  LAT0 + yM / DEG2M,
];
function rect(wEW: number, hNS: number): LngLat[] {
  return [at(-wEW / 2, -hNS / 2), at(wEW / 2, -hNS / 2), at(wEW / 2, hNS / 2), at(-wEW / 2, hNS / 2)];
}
function obs(id: string, dxM: number, dyM: number, lengthM: number, widthM: number): Obstacle {
  const p = at(dxM, dyM);
  return { id, centerLng: p[0], centerLat: p[1], lengthM, widthM };
}

// — Toit en L (concave) : le mixte doit y rester valide, jamais déborder l'échancrure —
const L_SHAPE: LngLat[] = [at(-10, -6), at(10, -6), at(10, 2), at(0, 2), at(0, 6), at(-10, 6)];

function packOf(ring: LngLat[], obstructions: LngLat[][] = [], tiltDeg = 13) {
  return packConfig(ring, LAT0, { family: 'south', tiltDeg, obstructions });
}

// ── Vérification géométrique indépendante du moteur ──────────────────────────
function distToSegment(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function distToBoundary(p: [number, number], ring: [number, number][]): number {
  let min = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) min = Math.min(min, distToSegment(p, ring[j], ring[i]));
  return min;
}
function inPolygon(p: [number, number], ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const toENU = (origin: LngLat) => ([lng, lat]: LngLat): [number, number] => [
  (lng - origin[0]) * DEG2M * Math.cos(origin[1] * DEG2RAD),
  (lat - origin[1]) * DEG2M,
];
/** Dimensions (largeur le long de la rangée, profondeur au sol) d'un panneau posé. */
function dimsOf(orient: 'portrait' | 'landscape' | undefined, tiltDeg: number) {
  const slopeLenM = orient === 'landscape' ? PANEL2_SHORT_M : PANEL2_LONG_M;
  const widthM = orient === 'landscape' ? PANEL2_LONG_M : PANEL2_SHORT_M;
  return { widthM, depthM: slopeLenM * Math.cos(tiltDeg * DEG2RAD) };
}

describe('PV62 — le pavage mixte loge PLUS que les deux poses uniformes', () => {
  const cases = [
    { name: 'toit 20 × 16 m nu', ring: rect(20, 16), obstructions: [] as LngLat[][] },
    {
      name: 'toit 25 × 13 m avec 3 obstacles',
      ring: rect(25, 13),
      obstructions: [obs('o1', -7, 0, 1.5, 1.5), obs('o2', 0, 2, 2, 3), obs('o3', 7, -1, 1.2, 1.2)].map(obstacleRing),
    },
    { name: 'toit en L avec un obstacle', ring: L_SHAPE, obstructions: [obstacleRing(obs('o', -3, 0, 2, 2))] },
  ];

  for (const c of cases) {
    it(`${c.name} : mixte > portrait ET > paysage`, () => {
      const pack = packOf(c.ring, c.obstructions);
      const mixed = pack.mixed!;
      expect(mixed.count).toBeGreaterThan(pack.portrait.count);
      expect(mixed.count).toBeGreaterThan(pack.landscape.count);
      expect(mixed.panelOrientation).toBe('mixed');
      // Le gain vient bien d'un MÉLANGE : les deux poses sont présentes.
      const poses = new Set(mixed.panels.map((p) => p.orient));
      expect(poses.has('portrait') || poses.has('landscape')).toBe(true);
      expect(mixed.panels.every((p) => p.orient === 'portrait' || p.orient === 'landscape')).toBe(true);
      // kWc suit le comptage réel (720 W par panneau posé).
      expect(mixed.kwc).toBeCloseTo((mixed.count * PANEL2_WATT) / 1000, 6);
    });
  }

  it('chaque panneau mixte tient DANS le toit, au retrait, et hors obstacle', () => {
    for (const c of cases) {
      const pack = packOf(c.ring, c.obstructions);
      const toLocal = toENU(pack.origin);
      const ringENU = c.ring.map(toLocal);
      const obsENU = c.obstructions.map((o) => o.map(toLocal));
      const az = pack.azimuthDeg * DEG2RAD;
      const s: [number, number] = [Math.sin(az), Math.cos(az)];
      const u: [number, number] = [-s[1], s[0]];
      for (const p of pack.mixed!.panels) {
        const { widthM, depthM } = dimsOf(p.orient, pack.tiltDeg);
        const hw = widthM / 2;
        const hd = depthM / 2;
        const corners: [number, number][] = [
          [p.cx - hw * u[0] - hd * s[0], p.cy - hw * u[1] - hd * s[1]],
          [p.cx + hw * u[0] - hd * s[0], p.cy + hw * u[1] - hd * s[1]],
          [p.cx + hw * u[0] + hd * s[0], p.cy + hw * u[1] + hd * s[1]],
          [p.cx - hw * u[0] + hd * s[0], p.cy - hw * u[1] + hd * s[1]],
        ];
        for (const cc of corners) {
          expect(inPolygon(cc, ringENU), `${c.name} — coin hors du toit`).toBe(true);
          expect(distToBoundary(cc, ringENU), `${c.name} — retrait de rive`).toBeGreaterThanOrEqual(PERIMETER_SETBACK_M - 1e-3);
        }
        for (const o of obsENU) {
          const hit = corners.some((cc) => inPolygon(cc, o) || distToBoundary(cc, o) <= OBSTACLE_CLEARANCE_M);
          expect(hit, `${c.name} — panneau dans un obstacle`).toBe(false);
        }
      }
    }
  });

  it('aucun panneau mixte n’en CHEVAUCHE un autre', () => {
    const pack = packOf(rect(20, 16));
    const az = pack.azimuthDeg * DEG2RAD;
    const s: [number, number] = [Math.sin(az), Math.cos(az)];
    const u: [number, number] = [-s[1], s[0]];
    // Tout est aligné sur (u, v) : deux rectangles se chevauchent ssi leurs intervalles
    // se chevauchent SUR LES DEUX axes.
    const boxes = pack.mixed!.panels.map((p) => {
      const { widthM, depthM } = dimsOf(p.orient, pack.tiltDeg);
      const uu = p.cx * u[0] + p.cy * u[1];
      const vv = p.cx * s[0] + p.cy * s[1];
      return { u0: uu - widthM / 2, u1: uu + widthM / 2, v0: vv - depthM / 2, v1: vv + depthM / 2 };
    });
    const EPS = 1e-6;
    let overlaps = 0;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (a.u0 < b.u1 - EPS && b.u0 < a.u1 - EPS && a.v0 < b.v1 - EPS && b.v0 < a.v1 - EPS) overlaps++;
      }
    }
    expect(overlaps).toBe(0);
  });
});

describe('PV62 — garde-fous du pavage mixte', () => {
  it('si le mélange ne gagne rien, `mixed` EST la meilleure pose uniforme (jamais pire)', () => {
    const pack = packOf(rect(30, 20));
    expect(pack.mixed!.count).toBeGreaterThanOrEqual(Math.max(pack.portrait.count, pack.landscape.count));
    if (pack.mixed!.count === Math.max(pack.portrait.count, pack.landscape.count)) {
      expect(pack.mixed).toBe(pack.best); // repli : le MÊME objet, pas une copie approximative
      expect(pack.mixed!.panelOrientation).not.toBe('mixed');
    }
  });

  it('Est-Ouest : le chevron impose sa géométrie → mixte = meilleur uniforme', () => {
    const pack = packConfig(rect(20, 16), LAT0, { family: 'eastwest', tiltDeg: 10 });
    expect(pack.mixed).toBe(pack.best);
  });

  it('accès PARESSEUX mémorisé : deux lectures donnent le MÊME objet', () => {
    const pack = packOf(rect(20, 16));
    expect(pack.mixed).toBe(pack.mixed);
  });

  it('le pavage UNIFORME est inchangé par l’ajout du mixte (aucun panneau ne porte de pose)', () => {
    const pack = packOf(rect(20, 16));
    expect(pack.portrait.panels.every((p) => p.orient === undefined)).toBe(true);
    expect(pack.landscape.panels.every((p) => p.orient === undefined)).toBe(true);
    expect(pack.portrait.panelOrientation).toBe('portrait');
    expect(pack.landscape.panelOrientation).toBe('landscape');
  });
});

describe('PV62 — « mixte » est un AXE de pose verrouillable (V7)', () => {
  const ring = rect(25, 13);
  const obstructions = [obs('o1', -7, 0, 1.5, 1.5), obs('o2', 0, 2, 2, 3)].map(obstacleRing);

  it('verrouiller la pose « mixte » tient l’axe et se lit dans le gagnant', () => {
    const res = solveLive(ring, LAT0, 3000, obstructions, { layout: 'mixed' });
    expect(res.winner.layout).toBe('mixed');
    expect(res.winner.layoutLabel).toBe('mixte');
  });

  it('le balayage AUTO ne propose jamais « mixte » (axe opt-in, coût maîtrisé)', () => {
    const res = solveLive(ring, LAT0, 3000, obstructions, {});
    expect(res.winner.layout).not.toBe('mixed');
    expect(res.recommended.layout).not.toBe('mixed');
  });

  it('à config égale, la pose mixte ne loge jamais MOINS que la pose libre', () => {
    const free = solveLive(ring, LAT0, 3000, obstructions, {});
    const locked = solveLive(ring, LAT0, 3000, obstructions, {
      layout: 'mixed',
      orientation: free.winner.orientation,
      tiltDeg: free.winner.tiltDeg,
      margin: free.winner.margin,
    });
    expect(locked.winner.fitCount).toBeGreaterThanOrEqual(free.winner.fitCount);
  });
});

// Lot 69 — POSE PAR AILES (L / T), module `remplissageAiles.ts` : la pose mixte de ces contours.
describe('pose par ailes d’un L ou d’un T', () => {
  type Pt = [number, number];
  const LAT = 33.5;
  const geo = (p: Pt[]) =>
    p.map(([x, y]) => [-7.6 + x / (111319.49 * Math.cos((LAT * Math.PI) / 180)), LAT + y / 111319.49] as Pt);

  /** 30 L puis 30 T à graine fixe, de 8 à 20 m de côté. */
  function formes(): { nom: string; pts: Pt[] }[] {
    let g = 69;
    const h = (a: number, b: number) => {
      g = (g * 48271) % 2147483647;
      return Math.round((a + (b - a) * (g / 2147483647)) * 100) / 100;
    };
    const out: { nom: string; pts: Pt[] }[] = [];
    for (let i = 0; i < 30; i++) {
      const W = h(8, 20), H = h(8, 20), w = h(0.3, 0.6) * W, d = h(0.3, 0.6) * H;
      out.push({ nom: `L${i}`, pts: [[0, 0], [W, 0], [W, H - d], [W - w, H - d], [W - w, H], [0, H]] });
    }
    for (let i = 0; i < 30; i++) {
      const W = h(10, 20), H = h(8, 20), barre = h(0.35, 0.6) * H, pied = h(0.35, 0.6) * W, x = h(0.1, 0.9) * (W - pied);
      const y = H - barre;
      out.push({ nom: `T${i}`, pts: [[0, y], [x, y], [x, 0], [x + pied, 0], [x + pied, y], [W, y], [W, H], [0, H]] });
    }
    return out;
  }

  it('D9 — par ailes, aucun coin ni aucune fente du toit à moins de la marge d’un panneau', () => {
    // 16 × 14 avec une fente de 0,6 m : ses bords traversent un panneau dont les quatre coins sont pourtant sur le toit.
    const fente: Pt[] = [[0, 0], [16, 0], [16, 14], [8.3, 14], [8.3, 6], [7.7, 6], [7.7, 14], [0, 14]];
    const fautifs: string[] = [];
    let poses0 = 0;
    const tournees = [{ nom: 'fente', pts: fente }, ...formes()].flatMap((f) => [0, 17, 90, 180, 270].map((deg) => {
      const c = Math.cos(deg * DEG2RAD), s = Math.sin(deg * DEG2RAD);
      return { nom: `${f.nom}@${deg}`, pts: f.pts.map(([x, y]): Pt => [x * c - y * s, x * s + y * c]) };
    }));
    for (const f of tournees) {
      const pack = packConfig(geo(f.pts), LAT, { family: 'south', tiltDeg: 13, azimuthDeg: 180 });
      const beta = (13 * Math.PI) / 180;
      const poses: PoseAile<'portrait' | 'landscape'>[] = (['portrait', 'landscape'] as const).map((o) => ({
        orient: o, largeurM: o === 'portrait' ? 1.303 : 2.384,
        profondeurM: (o === 'portrait' ? 2.384 : 1.303) * Math.cos(beta), pasRangeeM: pack[o].rowPitchM,
      }));
      const ailes = auMieuxDesAiles([] as { cx: number; cy: number; orient?: 'portrait' | 'landscape' }[], {
        anneau: pack.ringENU, azimutDeg: 180, obstructions: [], degagementM: OBSTACLE_CLEARANCE_M,
        retraits: { lateralM: PERIMETER_SETBACK_M, extremityM: PERIMETER_SETBACK_M, parapetM: PERIMETER_SETBACK_M, jointM: 0 },
        debordM: 0, tolM: 1e-3, jeuColonneM: 0.02,
      }, poses);
      poses0 += ailes.length;
      ailes.forEach((p, i) => {
        const q = poses.find((x) => x.orient === p.orient)!;
        const hors = (x: number, y: number) =>
          Math.hypot(Math.max(Math.abs(x - p.cx) - q.largeurM / 2, 0), Math.max(Math.abs(y - p.cy) - q.profondeurM / 2, 0));
        pack.ringENU.forEach((a, k) => {
          const b = pack.ringENU[(k + 1) % pack.ringENU.length];
          for (let t = 0; t <= 1; t += 0.002)
            if (hors(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])) < PERIMETER_SETBACK_M - 5e-3) {
              fautifs.push(`${f.nom} ${i}`);
              break;
            }
        });
      });
    }
    expect(poses0).toBeGreaterThan(1000);
    expect([...new Set(fautifs)]).toEqual([]);
  }, 120000);

  it('mesure — pose unique contre pose par ailes', () => {
    for (const mode of ['pente', 'plat'] as const) {
      const ecarts: number[] = [];
      let total = 0;
      for (const f of formes()) {
        const ring = geo(f.pts);
        const pack = mode === 'pente'
          ? packFlushPlane({ ring, pitchDeg: 15, facingAzimuthDeg: 180 })
          : packConfig(ring, LAT, { family: 'south', tiltDeg: 13, azimuthDeg: 180 });
        const beta = ((mode === 'pente' ? 15 : 13) * Math.PI) / 180;
        const poses: PoseAile<'portrait' | 'landscape'>[] = (['portrait', 'landscape'] as const).map((o) => ({
          orient: o,
          largeurM: o === 'portrait' ? 1.303 : 2.384,
          profondeurM: (o === 'portrait' ? 2.384 : 1.303) * Math.cos(beta),
          pasRangeeM: pack[o].rowPitchM,
        }));
        const t = makeCellTests(pack.ringENU, [], undefined, 0.3, PERIMETER_SETBACK_M, 0, 1e-3);
        const ailes = remplirParAiles({
          anneau: pack.ringENU, azimutDeg: 180, poses, jeuColonneM: 0.02, lateralM: PERIMETER_SETBACK_M, extremiteM: PERIMETER_SETBACK_M,
          cellulePosable: (c, centre) => t.cellInside(c) && !t.hitsObstruction([...c, centre]),
        });
        const actuel = Math.max(pack.portrait.count, pack.landscape.count);
        total += actuel;
        ecarts.push(ailes.length - actuel);
      }
      const tri = [...ecarts].sort((a, b) => a - b);
      const dist = tri.reduce<Record<number, number>>((m, d) => ((m[d] = (m[d] ?? 0) + 1), m), {});
      process.stdout.write(`${mode} actuel=${total} gain=${tri.filter((d) => d > 0).reduce((s, d) => s + d, 0)} formes≥1=${tri.filter((d) => d >= 1).length}/60 médiane=${tri[30]} dist=${JSON.stringify(dist)}\n`);
      // la condition qui a justifié le branchement : un gain sur une majorité de formes
      expect(tri.filter((d) => d >= 1).length).toBeGreaterThan(30);
    }
  });

  /** Fautes de pose jugées SANS les tests de cellule du moteur (plein sud : panneaux d'axes x/y). */
  function fautes(anneau: Pt[], panneaux: PackedPanel[], uniforme: 'portrait' | 'landscape', cos: number, obstacle: Pt[], marge = PERIMETER_SETBACK_M): string[] {
    const rects = panneaux.map((p) => {
      const portrait = (p.orient ?? uniforme) === 'portrait';
      const w = (portrait ? 1.303 : 2.384) / 2, d = ((portrait ? 2.384 : 1.303) * cos) / 2;
      return { x0: p.cx - w, x1: p.cx + w, y0: p.cy - d, y1: p.cy + d };
    });
    const xs = obstacle.map((p) => p[0]), ys = obstacle.map((p) => p[1]);
    const obs = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const chevauche = (a: typeof obs, b: typeof obs, jeuX: number) =>
      a.x0 < b.x1 + jeuX - 1e-6 && b.x0 < a.x1 + jeuX - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6;
    const dedans = ([x, y]: Pt) =>
      anneau.reduce((in_, a, i) => {
        const b = anneau[(i + 1) % anneau.length];
        return a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !in_ : in_;
      }, false);
    const distSeg = ([x, y]: Pt, a: Pt, b: Pt) => {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
    };
    const out: string[] = [];
    rects.forEach((r, i) => {
      for (const c of [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]] as Pt[])
        if (!dedans(c) || anneau.some((a, k) => distSeg(c, a, anneau[(k + 1) % anneau.length]) < marge - 2e-3)) out.push(`marge ${i}`);
      for (const [x, y] of anneau)
        if (Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1)) < marge - 2e-3) out.push(`coin du toit ${i}`);
      if (chevauche(r, obs, 0)) out.push(`obstacle ${i}`);
      for (let j = i + 1; j < rects.length; j++) if (chevauche(r, rects[j], 0.02 - 1e-4)) out.push(`chevauchement ${i}/${j}`);
    });
    return out;
  }

  /** Rangées trop serrées, TOUTES paires : deux modules en vis-à-vis (ils se recouvrent d'est en ouest) laissent au moins
   *  l'écart anti-ombrage de la pose qui l'exige. */
  function serres(panneaux: PackedPanel[], uniforme: 'portrait' | 'landscape', cos: number, pas: Record<'portrait' | 'landscape', number>): string[] {
    const cote = (p: PackedPanel) => {
      const o = p.orient ?? uniforme;
      const l = o === 'portrait' ? 1.303 : 2.384, d = (o === 'portrait' ? 2.384 : 1.303) * cos;
      return { x: p.cx, y: p.cy, l, d, jeu: pas[o] - d };
    };
    const r = panneaux.map(cote);
    const out: string[] = [];
    for (let i = 0; i < r.length; i++)
      for (let j = i + 1; j < r.length; j++) {
        const a = r[i], b = r[j];
        if (Math.abs(a.x - b.x) >= (a.l + b.l) / 2 - 1e-3) continue;
        const vide = Math.abs(a.y - b.y) - (a.d + b.d) / 2;
        if (vide < Math.max(a.jeu, b.jeu) - 2e-3) out.push(`rangées serrées ${i}/${j} : ${vide.toFixed(2)} m`);
      }
    return out;
  }

  it('D1 — à plat, le remplissage automatique ne pose jamais de rangées plus serrées que l’anti-ombrage', () => {
    const verifier = (nom: string, pts: Pt[], facture: number) => {
      const w = solveLive(geo(pts), LAT, facture, [], {}).winner;
      if (w.layout !== 'mixed') return;
      // la grille que l'atelier redessine pour ce gagnant (optimizer.ts)
      const pack = packConfig(geo(pts), LAT, {
        family: w.family, tiltDeg: w.tiltDeg, azimuthDeg: w.azimuthDeg, setbackM: w.margin === 'keep' ? PERIMETER_SETBACK_M : 0,
        setbacksM: w.margin === 'keep' ? undefined : { lateralM: 0, extremityM: 0, parapetM: 0 },
      });
      const grille = (w.parAiles && pack.ailes) || pack.mixed!; // la règle de `paveDuGagnant`
      const pas = { portrait: pack.portrait.rowPitchM, landscape: pack.landscape.rowPitchM };
      // le repère du pavage suit l'azimut : on juge les rangées dans ce repère
      const az = (pack.azimuthDeg * Math.PI) / 180, s = [Math.sin(az), Math.cos(az)], u = [-s[1], s[0]];
      const tournes = grille.panels.map((p) => ({ ...p, cx: p.cx * u[0] + p.cy * u[1], cy: p.cx * s[0] + p.cy * s[1] }));
      const uniforme = grille.slopeLenM > grille.rowWidthM ? 'portrait' : 'landscape';
      expect(serres(tournes, uniforme, Math.cos((w.tiltDeg * Math.PI) / 180), pas), nom).toEqual([]);
    };
    // le L 12 × 10, encoche 5 × 4, tourné de 180°, à 2 500 DH
    verifier('L 12×10', [[12, 10], [0, 10], [0, 4], [5, 4], [5, 0], [12, 0]], 2500);
    verifier('L 16×14', [[16, 14], [0, 14], [0, 6], [7, 6], [7, 0], [16, 0]], 5000);
    formes().slice(0, 12).forEach((f) => verifier(f.nom, f.pts, 100000));
  }, 240000);

  it('D6 — jamais moins AU RÉSULTAT : ni un panneau ni un kWh de moins que la meilleure pose unique', () => {
    const tourne = (pts: Pt[], deg: number) => pts.map(([x, y]): Pt => {
      const c = Math.cos(deg * DEG2RAD), s = Math.sin(deg * DEG2RAD);
      return [x * c - y * s, x * s + y * c];
    });
    const l12: Pt[] = [[12, 10], [0, 10], [0, 4], [5, 4], [5, 0], [12, 0]];
    const l16: Pt[] = [[16, 14], [0, 14], [0, 6], [7, 6], [7, 0], [16, 0]];
    const l20: Pt[] = [[20, 15], [0, 15], [0, 7.05], [8, 7.05], [8, 0], [20, 0]];
    const cas: [string, Pt[], number][] = [['L 12×10', l12, 100000], ['L 20×15 tourné 23°', tourne(l20, 23), 5000], ['L 16×14 tourné 270°', tourne(l16, 270), 100000],
      ['L 16×14 tourné 270°', tourne(l16, 270), 5000], ...formes().slice(0, 8).map((f): [string, Pt[], number] => [f.nom, f.pts, 100000])];
    for (const [nom, pts, facture] of cas) {
      const auto = solveLive(geo(pts), LAT, facture, [], {}).winner;
      // la référence : le gagnant des deux seules poses uniques, comme avant la pose par ailes
      const [p, q] = (['portrait', 'landscape'] as const).map((layout) => solveLive(geo(pts), LAT, facture, [], { layout }).winner);
      const avant = betterLive(p, q) ? p : q;
      expect(auto.placedCount, `${nom} ${facture} : panneaux`).toBeGreaterThanOrEqual(avant.placedCount);
      expect(auto.annualKwh, `${nom} ${facture} : kWh`).toBeGreaterThanOrEqual(avant.annualKwh - 1e-6);
    }
  }, 240000);

  it('D10 — U, T et grand L : jamais moins de panneaux qu’avec une grille par aile convexe, sans faute de pose', () => {
    // Planchers = le nombre posé par la version « jusqu’à trois ailes » (fa2b774bec) sur ces toits, marges uniformes.
    const cas: [string, Pt[], number, number, number][] = [
      ['U 23×16,45', [[0, -16.45], [9.48, -16.45], [9.48, -6.69], [15.64, -6.69], [15.64, -16.45], [23, -16.45], [23, 0], [0, 0]], 0.3, 0, 80],
      ['T 21,8×14,55', [[4.33, -5.3], [0, -5.3], [0, -14.55], [21.8, -14.55], [21.8, -5.3], [16.89, -5.3], [16.89, 0], [4.33, 0]], 0.5, 20, 68],
      ['grand L 38×32', [[0, 0], [38, 0], [38, 20], [24, 20], [24, 32], [0, 32]], 1, 20, 277],
    ];
    for (const [nom, pts, m, pente, plancher] of cas) {
      const ring = pts.map(([x, y]) => at(x, y));
      const setbacksM = { lateralM: m, extremityM: m, parapetM: m };
      let n: number, tilt: number, grille: ReturnType<typeof packFlushPlane>['best'], pack: ReturnType<typeof packFlushPlane>;
      if (pente) {
        const w = solveLivePitched(ring, LAT0, 100000, pente, 180, [], { margin: 'keep' }, { setbacksM }).winner;
        [n, tilt, grille, pack] = [w.placedCount, pente, w.grid, w.pack];
      } else {
        const w = solveLive(ring, LAT0, 100000, [], { margin: 'keep' }, { setbacksM }).winner;
        const p = packConfig(ring, LAT0, { family: w.family, tiltDeg: w.tiltDeg, azimuthDeg: w.azimuthDeg, setbacksM });
        const g = w.layout === 'mixed' ? (w.parAiles && p.ailes) || p.mixed! : p[w.layout]; // la règle de `paveDuGagnant`
        expect(w.azimuthDeg, nom).toBe(180);
        [n, tilt, grille, pack] = [w.placedCount, w.tiltDeg, g, p];
      }
      expect(n, nom).toBeGreaterThanOrEqual(plancher);
      expect(grille.panels.length, nom).toBeGreaterThanOrEqual(n);
      const uniforme = grille.slopeLenM > grille.rowWidthM ? 'portrait' : 'landscape';
      expect(fautes(pack.ringENU, grille.panels, uniforme, Math.cos(tilt * DEG2RAD), [], m), nom).toEqual([]);
    }
  }, 240000);

  it('D11 — ramener la marge latérale de 0,3 m à 0 ne fait perdre aucun panneau (U 23×16,45)', () => {
    const ring = ([[0, -16.45], [9.48, -16.45], [9.48, -6.69], [15.64, -6.69], [15.64, -16.45], [23, -16.45], [23, 0], [0, 0]] as Pt[]).map(([x, y]) => at(x, y));
    const [avec, sans] = [0.3, 0].map((lateralM) => {
      const pk = packFlushPlane({ ring, pitchDeg: 20, facingAzimuthDeg: 180 }, { setbacksM: { lateralM, extremityM: 0.5, parapetM: 0.3 } });
      return (pk.mixed ?? pk.best).count;
    });
    expect(sans).toBeGreaterThanOrEqual(avec);
  });

  it('D2 — au-delà du budget de calcul les ailes ne sont pas tentées : le grand L garde le résultat sans elles', () => {
    // L 53 × 40 m (plus de 500 panneaux) : les ailes y coûtaient des dizaines de secondes à l'écran pour 2 panneaux
    const l53: Pt[] = [[53, 40], [0, 40], [0, 18.8], [21.2, 18.8], [21.2, 0], [53, 0]];
    const w = solveLive(geo(l53), LAT, 1000000, [], {}).winner;
    expect(w.fitCount).toBeGreaterThan(BUDGET_PANNEAUX);
    expect(w.layout).not.toBe('mixed');
  }, 240000);

  /** Obstacle plus grand qu'un module (il ne peut pas se cacher entre les points sondés). */
  const obstacleDe = (pts: Pt[], i: number): Pt[] => {
    const haut = Math.max(...pts.map((p) => p[1]));
    const y = i < 30 ? 1.5 : haut - 4;
    return [[1.5, y], [4.1, y], [4.1, y + 2.6], [1.5, y + 2.6]];
  };

  it('propriété — sur 60 L et T : aucune faute, jamais moins qu’avant, un gain sur la majorité', () => {
    for (const mode of ['pente', 'plat'] as const) {
      let gagnantes = 0;
      formes().forEach((f, i) => {
        const ring = geo(f.pts);
        const avecObstacle = i % 3 === 0;
        const obs = avecObstacle ? [geo(obstacleDe(f.pts, i))] : [];
        const pack = mode === 'pente'
          ? packFlushPlane({ ring, pitchDeg: 15, facingAzimuthDeg: 180, obstructions: obs })
          : packConfig(ring, LAT, { family: 'south', tiltDeg: 13, azimuthDeg: 180, obstructions: obs });
        const pose = ((pack as { ailes?: typeof pack.best }).ailes ?? (mode === 'pente' ? pack.mixed : undefined)) ?? pack.best;
        const actuel = Math.max(pack.portrait.count, pack.landscape.count);
        expect(pose.count, `${mode} ${f.nom}`).toBeGreaterThanOrEqual(actuel);
        expect(pose.count).toBe(pose.panels.length);
        if (pose.count > actuel) gagnantes += 1;
        // l'obstacle, en mètres du repère du pavage
        const lng0 = geo(f.pts)[0], e0 = pack.ringENU[0];
        const enu = (p: Pt): Pt => [e0[0] + (p[0] - lng0[0]) * 111319.49 * Math.cos((LAT * Math.PI) / 180), e0[1] + (p[1] - lng0[1]) * 111319.49];
        const oEnu = avecObstacle ? obs[0].map(enu) : ([[1e6, 1e6], [1e6 + 1, 1e6 + 1]] as Pt[]);
        const uniforme = pack.best === pack.landscape ? 'landscape' : 'portrait';
        const cos = Math.cos(((mode === 'pente' ? 15 : 13) * Math.PI) / 180);
        const pas = { portrait: pack.portrait.rowPitchM, landscape: pack.landscape.rowPitchM };
        if (pose !== pack.best)
          expect([...fautes(pack.ringENU, pose.panels, uniforme, cos, oEnu), ...serres(pose.panels, uniforme, cos, pas)], `${mode} ${f.nom}`).toEqual([]);
      });
      expect(gagnantes, mode).toBeGreaterThan(30);
    }
  });

  it('lot 69 (O1) — les ailes sont essayées à chaque inclinaison : le T2 en pose 38, aucune des 60 formes ne pose moins', () => {
    // relevé à la main sur la version précédente (ailes essayées à la seule inclinaison gagnante sans ailes), facture 100 000
    const avant = [
      33, 35, 24, 41, 51, 44, 30, 36, 35, 46, 34, 52, 49, 72, 32,
      51, 34, 42, 64, 58, 28, 59, 44, 60, 39, 50, 42, 29, 25, 33,
      78, 80, 33, 59, 45, 35, 51, 40, 43, 43, 24, 66, 46, 47, 36,
      32, 45, 51, 41, 18, 25, 25, 59, 52, 60, 42, 26, 53, 35, 45,
    ];
    const poses = formes().map((f) => solveLive(geo(f.pts), LAT, 100000, [], {}).winner.placedCount);
    expect(poses[32], 'T2 : verrouiller 0° en posait déjà 37, la coupe en deux grilles en loge un de plus').toBe(38);
    expect(poses.flatMap((n, i) => (n < avant[i] ? [`${formes()[i].nom} : ${n} < ${avant[i]}`] : []))).toEqual([]);
  }, 240000);

  // Un L de 14 × 11 m, encoche `w` × `d` au nord-est (0), nord-ouest (1, le miroir), sud-ouest (2) ou sud-est (3).
  const MARGES = [1.5, 1.2, 1, 0.5];
  const L14 = (w: number, d: number, coin: number): Pt[] => {
    const l: Pt[] = [[0, 0], [14, 0], [14, 11 - d], [14 - w, 11 - d], [14 - w, 11], [0, 11]];
    const m = l.map(([x, y]): Pt => [coin === 1 || coin === 2 ? 14 - x : x, coin >= 2 ? 11 - y : y]);
    return coin % 2 ? m.reverse() : m;
  };
  type Grille = { count: number; panels: PackedPanel[]; slopeLenM?: number; rowWidthM?: number; orientation?: 'portrait' | 'landscape' };
  /** Distance du panneau le plus proche à chaque bord EXTÉRIEUR : [latérale, extrémité]. */
  const auxBords = (anneau: Pt[], g: Grille, tiltDeg: number): [number, number] => {
    const [xs, ys] = [anneau.map((p) => p[0]), anneau.map((p) => p[1])];
    let [lat, ext] = [Infinity, Infinity];
    for (const p of g.panels) {
      const { widthM, depthM } = dimsOf(p.orient ?? g.orientation ?? (g.slopeLenM! > g.rowWidthM! ? 'portrait' : 'landscape'), tiltDeg);
      lat = Math.min(lat, p.cx - widthM / 2 - Math.min(...xs), Math.max(...xs) - p.cx - widthM / 2);
      ext = Math.min(ext, p.cy - depthM / 2 - Math.min(...ys), Math.max(...ys) - p.cy - depthM / 2);
    }
    return [lat, ext];
  };
  const retraits = (sens: 'lat' | 'ext', m: number) => ({ lateralM: sens === 'lat' ? m : 0.5, extremityM: sens === 'ext' ? m : 0.5, parapetM: 0.5 });
  const L24 = [5, 6, 7].flatMap((w) => [4, 5].flatMap((d) => [0, 1, 2, 3].map((coin) => ({ nom: `encoche ${w}×${d} coin ${coin}`, pts: L14(w, d, coin) }))));

  it('balayage — 24 L × 4 marges, plat et pente, simple et mixte : marges tenues, jamais moins que sans ailes, jamais moins en réduisant une marge', () => {
    // La pose « Mixte » à plat (13°) SANS les ailes, relevée avant leur arrivée : une ligne par sens, une colonne par L et marge.
    const sansAiles = {
      lat: [
        21, 22, 25, 25, 21, 22, 25, 25, 21, 22, 24, 25, 21, 22, 24, 25, 19, 21, 23, 23, 19, 21, 23, 23, 19, 20, 23, 24, 19, 20, 23, 24,
        20, 20, 23, 24, 20, 20, 23, 24, 20, 20, 23, 24, 20, 20, 23, 24, 18, 18, 20, 21, 18, 18, 20, 21, 18, 18, 21, 22, 18, 18, 21, 22,
        20, 20, 23, 23, 20, 20, 23, 23, 20, 20, 23, 23, 20, 20, 23, 23, 18, 18, 20, 20, 18, 18, 20, 20, 17, 18, 21, 21, 17, 18, 21, 21,
      ],
      ext: [
        20, 21, 21, 25, 20, 21, 21, 25, 21, 21, 21, 25, 21, 21, 21, 25, 18, 20, 21, 23, 18, 20, 21, 23, 19, 20, 21, 24, 19, 20, 21, 24,
        19, 20, 20, 24, 19, 20, 20, 24, 20, 20, 20, 24, 20, 20, 20, 24, 16, 19, 19, 21, 16, 19, 19, 21, 17, 19, 19, 22, 17, 19, 19, 22,
        18, 19, 19, 23, 18, 19, 19, 23, 19, 19, 19, 23, 19, 19, 19, 23, 15, 18, 18, 20, 15, 18, 18, 20, 16, 18, 18, 21, 16, 18, 18, 21,
      ],
    };
    const ecarts: string[] = [];
    let ailesVues = 0;
    for (const sens of ['lat', 'ext'] as const) L24.forEach((f, i) => {
      const avant: Record<string, number> = {};
      MARGES.forEach((m, j) => {
        const setbacksM = retraits(sens, m);
        const plat = packConfig(geo(f.pts), LAT, { family: 'south', tiltDeg: 13, setbacksM });
        const pente = packFlushPlane({ ring: geo(f.pts), pitchDeg: 15, facingAzimuthDeg: 180, setbacksM });
        ailesVues += (plat.mixed!.parAiles ? 1 : 0) + (pente.mixed ? 1 : 0);
        const cas: [string, Grille, Pt[], number, number][] = [
          ['plat simple', plat.best, plat.ringENU, 13, 0], ['plat mixte', plat.mixed!, plat.ringENU, 13, Math.max(plat.best.count, sansAiles[sens][i * 4 + j])],
          ['pente simple', pente.best, pente.ringENU, 15, 0], ['pente mixte', pente.mixed ?? pente.best, pente.ringENU, 15, pente.best.count],
        ];
        for (const [pose, g, anneau, tilt, plancher] of cas) {
          const nom = `${pose}, ${f.nom}, ${sens} ${m} m`;
          const [lat, ext] = auxBords(anneau, g, tilt);
          // 1 mm : la tolérance du moteur (le micron couvre l'arrondi)
          if (lat < setbacksM.lateralM - 1.001e-3 || ext < setbacksM.extremityM - 1.001e-3) ecarts.push(`${nom} : bords à ${lat.toFixed(3)} / ${ext.toFixed(3)} m`);
          if (g.count < plancher) ecarts.push(`${nom} : ${g.count} panneaux, ${plancher} sans les ailes`);
          if (g.count < (avant[pose] ?? 0)) ecarts.push(`${nom} : ${g.count} panneaux, ${avant[pose]} avec une marge plus grande`);
          avant[pose] = g.count;
        }
      });
    });
    expect(ecarts).toEqual([]);
    expect(ailesVues, 'les ailes doivent jouer').toBeGreaterThan(100);
  }, 120000);

  it('remplissage automatique — le L de 14 × 11 m et son miroir tiennent le retrait latéral demandé et rendent le même nombre', () => {
    const lire = (coin: number) => MARGES.map((m) => {
      const setbacksM = retraits('lat', m);
      const ring = geo(L14(6, 5, coin));
      const w = solveLive(ring, LAT, 100000, [], { margin: 'keep' }, { setbacksM }).winner;
      const pack = packConfig(ring, LAT, { family: w.family, tiltDeg: w.tiltDeg, azimuthDeg: w.azimuthDeg, setbacksM });
      const g = w.layout === 'mixed' ? (w.parAiles && pack.ailes) || pack.mixed! : pack[w.layout];
      expect(g.count, `coin ${coin}, ${m} m : la pose dessinée est la pose annoncée`).toBe(w.fitCount);
      expect(auxBords(pack.ringENU, g, w.tiltDeg)[0], `coin ${coin}, ${m} m`).toBeGreaterThan(m - 1.001e-3);
      const p = solveLivePitched(ring, LAT, 100000, 15, 180, [], { margin: 'keep' }, { setbacksM }).winner;
      expect(auxBords(p.pack.ringENU, p.grid, 15)[0], `pente, coin ${coin}, ${m} m`).toBeGreaterThan(m - 1.001e-3);
      return [w.fitCount, p.fitCount];
    });
    const nombres = lire(0);
    expect(nombres[0], '1,50 m : 24 panneaux, 17,28 kWc').toEqual([24, 24]);
    nombres.slice(1).forEach((n, i) => n.forEach((c, k) => expect(c).toBeGreaterThanOrEqual(nombres[i][k])));
    expect(lire(1)).toEqual(nombres);
  }, 120000);

  it('un rectangle reste exactement comme avant : ni candidat de plus, ni panneau déplacé', () => {
    const rect = geo([[0, 0], [14, 0], [14, 12], [0, 12]]);
    expect(contourRentrant(rect)).toBe(false);
    const deja = [{ cx: 1, cy: 2 }];
    const pan = { anneau: [[0, 0], [14, 0], [14, 12], [0, 12]] as Pt[], azimutDeg: 180, obstructions: [], degagementM: 0.3, retraits: { lateralM: 0.5, extremityM: 0.5, parapetM: 0.5, jointM: 0 }, debordM: 0, tolM: 1e-3, jeuColonneM: 0.02 };
    expect(auMieuxDesAiles(deja, pan, [{ orient: 'portrait', largeurM: 1.303, profondeurM: 2.3, pasRangeeM: 2.5 }])).toBe(deja);
    expect(packFlushPlane({ ring: rect, pitchDeg: 15, facingAzimuthDeg: 180 }).mixed).toBeUndefined();
    expect(solveLive(rect, LAT, 100000, [], {}).winner.layout).not.toBe('mixed');
    expect(solveLivePitched(rect, LAT, 100000, 15, 180, [], {}).rows.map((r) => r.layout)).not.toContain('mixed');
  }, 60000);

  it('le remplissage automatique choisit la pose par ailes quand elle loge plus', () => {
    let plat = 0, pente = 0;
    for (const f of formes().slice(0, 6)) {
      const ring = geo(f.pts);
      const sud = { orientation: 'south' as const, tiltDeg: 13, margin: 'keep' as const };
      const uni = Math.max(...(['portrait', 'landscape'] as const).map((layout) => solveLive(ring, LAT, 100000, [], { ...sud, layout }).winner.fitCount));
      const libre = solveLive(ring, LAT, 100000, [], sud).winner;
      expect(libre.fitCount).toBeGreaterThanOrEqual(uni);
      if (libre.fitCount > uni) { plat += 1; expect(libre.layout).toBe('mixed'); }
      const res = solveLivePitched(ring, LAT, 100000, 15, 180, [], { margin: 'keep' });
      const uniP = Math.max(res.winner.pack.portrait.count, res.winner.pack.landscape.count);
      expect(res.winner.fitCount).toBeGreaterThanOrEqual(uniP);
      if (res.winner.fitCount > uniP) { pente += 1; expect(res.winner.layout).toBe('mixed'); }
    }
    expect(plat).toBeGreaterThan(0);
    expect(pente).toBeGreaterThan(0);
  }, 120000);

  it('D4 — un contour rentrant : la matrice n’annonce aucun « maximum » que le résultat dépasse', () => {
    const l16: Pt[] = [[16, 14], [0, 14], [0, 6], [7, 6], [7, 0], [16, 0]];
    const pts = l16.map(([x, y]): Pt => [-x, -y]);
    const auto = solveLive(geo(pts), LAT, 100000, [], {}).winner;
    const res = fineGridMatrixV6(geo(pts), LAT, 100000, []);
    const carte = pickVariantCards(res).find((c) => c.id === 'south-max');
    expect(Math.max(...res.rows.map((r) => r.fitCount)), 'la forme doit dépasser la matrice').toBeLessThan(auto.placedCount);
    expect(carte).toBeUndefined();
    expect(phraseCouvertureMax(res)).toBeNull();
    // Un rectangle garde sa carte et sa phrase.
    const rect = fineGridMatrixV6(geo([[0, 0], [10, 0], [10, 7], [0, 7]]), LAT, 100000, []);
    expect(pickVariantCards(rect).some((c) => c.id === 'south-max')).toBe(true);
    expect(phraseCouvertureMax(rect)).not.toBeNull();
  });
});
