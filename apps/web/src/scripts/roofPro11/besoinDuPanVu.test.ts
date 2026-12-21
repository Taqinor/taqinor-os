import { describe, expect, it } from 'vitest';
import { modeDuBesoinApresChargement } from './besoinDuPanVu';

describe('« Voir » un pan — le mode du besoin ne bascule jamais en silence', () => {
  it('un besoin automatique gelé par le calcul de chargement redevient automatique', () => {
    expect(modeDuBesoinApresChargement(true, false)).toBe(true);
  });
  it('un besoin automatique intact reste automatique', () => {
    expect(modeDuBesoinApresChargement(true, true)).toBe(true);
  });
  it('un besoin fixé à la main reste à la main : regarder le pan ne le rend pas automatique', () => {
    expect(modeDuBesoinApresChargement(false, false)).toBe(false);
  });
});
