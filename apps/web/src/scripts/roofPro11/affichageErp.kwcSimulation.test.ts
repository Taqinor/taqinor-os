// Lot 25 — le P50 d'une simulation est celui d'une pose d'UNE puissance : l'atelier ne le lit qu'à côté de cette puissance.
// Le cas vu à l'écran : « 19,17 kWc · 17 971 kWh/an · simulation » alors que 17 971 kWh est le P50 d'une pose de 11,36 kWc.
import { describe, expect, it } from 'vitest';
import { couvertureServie, p50ADate, productionServie, productionSansServie, texteTotalProduction } from './affichageErp';

const fr = (n: number) => n.toLocaleString('fr-FR');
const SIM_11_36 = { simulation: { p50_kwh: 17971, a_jour: true, kwc: 11.36 } } as never;
const CONCEPTION_11_36 = { kwc: { valeur: 11.36, etat: 'servi' }, production_annuelle_kwh: { valeur: 17858, etat: 'servi' } };

describe('lot 25 — le P50 de la simulation ne se lit qu’à la puissance simulée', () => {
  it('deux puissances : le Total à 19,17 kWc ne montre PAS le P50 d’une pose de 11,36 kWc', () => {
    expect(texteTotalProduction(30000, 19.17, true, SIM_11_36)).toBe('production au prochain enregistrement');
    expect(texteTotalProduction(30000, 19.17, true, SIM_11_36)).not.toContain(fr(17971));
    expect(productionSansServie(SIM_11_36, 19.17)).not.toContain(fr(17971));
    expect(p50ADate(SIM_11_36, 19.17)).toBeNull();
  });
  it('même puissance (à l’arrondi d’affichage) : le P50 est gardé', () => {
    expect(texteTotalProduction(30000, 11.36, true, SIM_11_36)).toBe(`${fr(17971)} kWh/an · simulation`);
    expect(texteTotalProduction(30000, 11.362, true, SIM_11_36)).toBe(`${fr(17971)} kWh/an · simulation`);
    expect(p50ADate(SIM_11_36, 11.36)).toBe(17971);
  });
  it('avec une conception servie à une autre taille que la pose : jamais le P50 d’une troisième puissance', () => {
    const chiffrage = { ...CONCEPTION_11_36, ...(SIM_11_36 as object) } as never;
    expect(texteTotalProduction(30000, 19.17, true, chiffrage)).not.toContain(fr(17971));
    // pose = conception = simulation : la conception, puis l’écart avec la simulation
    expect(texteTotalProduction(17858, 11.36, true, chiffrage)).toContain(`simulation : ${fr(17971)} kWh/an`);
    // pose = conception, mais la simulation est d’une autre puissance : pas d’écart dit avec un P50 qui n’est pas le sien
    const autre = { ...CONCEPTION_11_36, simulation: { p50_kwh: 17971, a_jour: true, kwc: 19.17 } } as never;
    expect(texteTotalProduction(17858, 11.36, true, autre)).toBe(`${fr(17858)} kWh/an`);
  });
  it('puissance de la simulation inconnue (page publique, ancien relais) ou de l’appelant inconnue : comportement d’avant', () => {
    const sansKwc = { simulation: { p50_kwh: 5131, a_jour: true } } as never;
    expect(texteTotalProduction(4362, 3.6, true, sansKwc)).toBe(`${fr(5131)} kWh/an · simulation`);
    expect(p50ADate(sansKwc, 19.17)).toBe(5131);
    expect(p50ADate(SIM_11_36)).toBe(17971);
    expect(p50ADate(SIM_11_36, null)).toBe(17971);
    expect(texteTotalProduction(4362, 3.6, false, SIM_11_36)).toBe(`${fr(4362)} kWh/an`); // site public : le texte d'avant
  });
});

// ACAL2082 — la pose a changé depuis la dernière simulation : le total « Toutes les zones » (kWc de TOUS les posés) ne lit
// ni le P50, ni la production, ni la couverture d'une pose plus ancienne ; à la puissance affichée, les trois sont servies.
describe('ACAL2082 — total « Toutes les zones » après un changement de pose', () => {
  const ANCIENNE = { ...CONCEPTION_11_36, couverture_pct: { valeur: 92, etat: 'servi' }, ...(SIM_11_36 as object) } as never;

  it('pose agrandie à 13,49 kWc, simulation et conception à 11,36 kWc : aucune valeur de l’ancienne pose', () => {
    expect(p50ADate(ANCIENNE, 13.49)).toBeNull();
    expect(productionServie(ANCIENNE, 13.49)).toBeNull();
    expect(couvertureServie(ANCIENNE, 13.49)).toBeNull();
    const total = texteTotalProduction(21000, 13.49, true, ANCIENNE);
    expect(total).toBe('—');
    expect(total).not.toContain(fr(17971));
    expect(total).not.toContain(fr(17858));
  });

  it('pose affichée = pose simulée : le P50 est celui de la pose affichée', () => {
    expect(p50ADate(ANCIENNE, 11.36)).toBe(17971);
    expect(productionServie(ANCIENNE, 11.36)).toBe(17858);
    expect(couvertureServie(ANCIENNE, 11.36)).toBe(92);
    expect(texteTotalProduction(17858, 11.36, true, ANCIENNE)).toContain(`simulation : ${fr(17971)} kWh/an`);
  });
});
