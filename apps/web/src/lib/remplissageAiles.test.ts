// Nouveau fichier car : la pose par ailes (L / T) a son propre module, remplissageAiles.ts ; ses mesures et propriétés vont avec lui.
import { expect, it } from 'vitest';
import { packConfig, type PackedPanel } from './estimatorBrainV2';
import { packFlushPlane } from './estimatorBrainV3';
import { solveLive } from './estimatorBrainV7';
import { solveLivePitched } from './estimatorBrainV8';
import { makeCellTests } from './estimatorBrainGeom';
import { auMieuxDesAiles, contourRentrant, remplirParAiles, type PoseAile } from './remplissageAiles';
import { PERIMETER_SETBACK_M } from './roofPro2';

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
function fautes(anneau: Pt[], panneaux: PackedPanel[], uniforme: 'portrait' | 'landscape', cos: number, obstacle: Pt[]): string[] {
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
      if (!dedans(c) || anneau.some((a, k) => distSeg(c, a, anneau[(k + 1) % anneau.length]) < PERIMETER_SETBACK_M - 2e-3)) out.push(`marge ${i}`);
    for (const [x, y] of anneau)
      if (Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1)) < PERIMETER_SETBACK_M - 2e-3) out.push(`coin du toit ${i}`);
    if (chevauche(r, obs, 0)) out.push(`obstacle ${i}`);
    for (let j = i + 1; j < rects.length; j++) if (chevauche(r, rects[j], 0.02 - 1e-4)) out.push(`chevauchement ${i}/${j}`);
  });
  return out;
}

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
      const pose = pack.mixed ?? pack.best;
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
      if (pose !== pack.best) expect(fautes(pack.ringENU, pose.panels, uniforme, cos, oEnu), `${mode} ${f.nom}`).toEqual([]);
    });
    expect(gagnantes, mode).toBeGreaterThan(30);
  }
});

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
