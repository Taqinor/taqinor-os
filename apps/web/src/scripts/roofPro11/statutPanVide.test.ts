// ACAL1966 — pan 3 × 1,5 m, retraits 0,8 m : la pastille cite la cause mesurée, pas seulement « trop petite ».
import { describe, expect, it } from 'vitest';
import type { LngLat } from '../../lib/roof';
import { STATUT_PAN_TROP_PETIT, statutSurfaceTropPetite } from './statutPanVide';

const LAT = 33.57;
const C = Math.cos((LAT * Math.PI) / 180);
const pt = (dx: number, dy: number): LngLat => [-7.6 + dx / (111320 * C), LAT + dy / 111320];

describe('ACAL1966 — statutSurfaceTropPetite', () => {
  it('pan 3 × 1,5 m, retrait 0,8 m : la pastille dit « aucun anneau posable » et la largeur', () => {
    const s = statutSurfaceTropPetite('p1', [pt(0, 0), pt(3, 0), pt(3, 1.5), pt(0, 1.5)], LAT, 0.8);
    expect(s).toContain('aucun anneau posable');
    expect(s).toContain('1,50 m de large');
    expect(s).not.toBe(STATUT_PAN_TROP_PETIT);
  });
  it('contour dégénéré : la phrase générique, aucune cause inventée', () => {
    expect(statutSurfaceTropPetite('p1', [pt(0, 0), pt(1, 0)], LAT, 0.8)).toBe(STATUT_PAN_TROP_PETIT);
  });
});
