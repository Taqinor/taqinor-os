import { describe, expect, it } from 'vitest';
import { generateRoofShapePans } from './scene3d';
import { decouperContour, formeDuToit } from './formesToit';
import { rectRing } from './harnaisAtelier';

describe('E110-6 — « 4 pans » : faîtage sur un rectangle, pyramide sur un carré', () => {
  it('14 × 9 m : un faîtage de 5 m, la même profondeur (4,5 m) et une face sortante par pan', () => {
    const lat0 = 33.5;
    const k = 111320 * Math.cos((lat0 * Math.PI) / 180);
    const pans = generateRoofShapePans(rectRing(14, 9), 'hip');
    const enM = pans.map((p) => p.vertices.map(([lng, lat]): [number, number] => [(lng + 7.6) * k, (lat - lat0) * 111320]));
    const longs = enM.filter((v) => v.length === 4);
    const faitage = longs[0].filter(([x, y]) => longs[1].some(([u, w]) => Math.hypot(x - u, y - w) < 0.01));
    expect(faitage).toHaveLength(2);
    expect(Math.hypot(faitage[0][0] - faitage[1][0], faitage[0][1] - faitage[1][1])).toBeCloseTo(5, 1);
    for (const [i, v] of enM.entries()) {
      // La profondeur de chaque pan, mesurée dans le sens de sa face : la même pente donne la même hauteur.
      const az = (pans[i].facingAzimuthDeg * Math.PI) / 180;
      const s = v.map(([x, y]) => x * Math.sin(az) + y * Math.cos(az));
      expect(Math.max(...s) - Math.min(...s)).toBeCloseTo(4.5, 1);
    }
    expect(pans.map((p) => Math.round(p.facingAzimuthDeg) % 360).sort((a, b) => a - b)).toEqual([0, 90, 180, 270]);
    const v = decouperContour(rectRing(14, 9), 'hip', 22, []);
    expect(v.ok && formeDuToit(v.pans)).toBe('hip'); // la tuile « 4 pans » d'un toit rouvert
  });

  it('carré : quatre triangles, sans faîtage', () => {
    expect(generateRoofShapePans(rectRing(6, 6), 'hip').map((p) => p.vertices.length)).toEqual([3, 3, 3, 3]);
  });
});
