import { describe, expect, it } from 'vitest';
import { packConfig } from './estimatorBrainV2';
import { packFlushPlane } from './estimatorBrainV3';
import { makeCellTests } from './estimatorBrainGeom';
import { remplirParAiles, type PoseAile } from './remplissageAiles';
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
