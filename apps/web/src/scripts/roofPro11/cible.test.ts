// ACAL99 — la cible VENDUE à la réouverture : jamais au-dessus de la conception enregistrée,
// jamais le total du site au seul pan actif. PURE (aucun DOM, aucune carte).
import { describe, expect, it } from 'vitest';
import { billToAnnualKwh, neededPanelsForTarget } from '../../lib/estimatorBrainV2';
import { besoinAutoRelu, repartirCibleVendue, appliquerObjectifsConserves, type PanCible } from './cible';
import { hydrateFromDevis } from './prefill';
import { cibleDepuisCarte, phraseCible } from './cibleProduction';

const pan = (id: string, neededPanels: number, neededAuto: boolean, count?: number): PanCible => ({
  id,
  neededPanels,
  neededAuto,
  ...(count != null ? { geometrieEnregistree: { count } } : {}),
});

describe('ACAL99 — repartirCibleVendue', () => {
  it('document posé à 8 + cible devis 12 → objectif 8', () => {
    // Le chemin réel : la cible vient de `hydrateFromDevis` (prefill.ts, cible.panneaux).
    const h = hydrateFromDevis({ id: 5, cible: { panneaux: 12 } });
    const r = repartirCibleVendue({ cibleVendue: h.neededPanels!, zones: [pan('area-1', 8, false, 8)], activeAreaId: 'area-1' });
    expect(r).toEqual({ mode: 'conserver', objectifs: { 'area-1': 8 } });
  });

  it('deux zones 20/20 + cible 40 → 20/20', () => {
    const r = repartirCibleVendue({
      cibleVendue: 40,
      zones: [pan('area-1', 20, false), pan('area-2', 20, false)],
      activeAreaId: 'area-1',
    });
    expect(r).toEqual({ mode: 'conserver', objectifs: { 'area-1': 20, 'area-2': 20 } });
  });

  it('zone unique sans compte → cible imposée', () => {
    expect(repartirCibleVendue({ cibleVendue: 12, zones: [pan('area-1', 0, true)], activeAreaId: 'area-1' }))
      .toEqual({ mode: 'imposer', cible: 12 });
  });

  it('plusieurs pans sans aucun compte : le total n’est jamais imposé au pan actif', () => {
    expect(repartirCibleVendue({ cibleVendue: 40, zones: [pan('a', 0, true), pan('b', 0, true)], activeAreaId: 'a' }))
      .toEqual({ mode: 'conserver', objectifs: {} });
  });
});

describe('ERR-ACAL351 — neededAuto intact sans geste', () => {
  it('le mode du pan ne change jamais à la réouverture : automatique reste automatique, choisi à la main reste à la main', () => {
    const zones = [{ id: 'a', neededPanels: 0, neededAuto: true }, { id: 'b', neededPanels: 8, neededAuto: false }, { id: 'c', neededPanels: 0, neededAuto: true }];
    appliquerObjectifsConserves(zones, { a: 6, b: 8 });
    expect(zones).toEqual([{ id: 'a', neededPanels: 6, neededAuto: true }, { id: 'b', neededPanels: 8, neededAuto: false }, { id: 'c', neededPanels: 0, neededAuto: true }]);
  });
});

describe('ACAL367 — besoinAutoRelu', () => {
  const doc = { zones: [{ id: 'z1', neededPanels: 17, geometry: { count: 23 } }, { id: 'z2', neededPanels: 17 }] };
  it('sans facture saisie : le nombre dessiné de la pose enregistrée, jamais le nombre mémorisé (ACAL2167)', () => {
    expect(besoinAutoRelu(doc, 'z1', 0)).toBe(23);
  });
  it('facture saisie, aucun document, pan inconnu ou sans pose : aucun besoin à tenir', () => {
    expect(besoinAutoRelu(doc, 'z1', 3000)).toBe(0);
    expect(besoinAutoRelu(null, 'z1', 0)).toBe(0);
    expect(besoinAutoRelu(doc, 'absent', 0)).toBe(0);
    expect(besoinAutoRelu(doc, 'z2', 0)).toBe(0);
  });
  it('pan automatique enregistré sans pose : recalculé depuis la consommation du document, jamais le nombre mémorisé', () => {
    const vertices = [[-7.6, 33.59], [-7.59, 33.59], [-7.59, 33.6]];
    const sansPose = { billKwh: billToAnnualKwh(1500), zones: [{ id: 'z1', neededAuto: true, neededPanels: 17, vertices }] };
    expect(besoinAutoRelu(sansPose, 'z1', 0)).toBe(neededPanelsForTarget(billToAnnualKwh(1500), (33.59 + 33.59 + 33.6) / 3)); // comme la facture retapée
    expect(besoinAutoRelu(sansPose, 'z1', 3000)).toBe(0); // une facture saisie reprend la main
    expect(besoinAutoRelu({ ...sansPose, billKwh: null }, 'z1', 0)).toBe(0);
  });
});

describe('ACAL1618 — la phrase dit le sens de la pose', () => {
  it('ACAL1618 — objectif au-delà du toit : borné au maximum des deux sens, et la phrase dit « en paysage »', () => {
    const r = cibleDepuisCarte(1e6, { kwhParPanneau: 1000, tiennent: 7, maxSens: { n: 10, sens: 'landscape', kwhAn: 10766 } }, (n) => n);
    expect(r).toMatchObject({ panneaux: 10, plafonne: true, sens: 'landscape', maxKwhAn: 10766 });
    expect(phraseCible(r!)).toContain('avec 10 panneaux en paysage');
    expect(phraseCible({ panneaux: 10, plafonne: true, maxKwhAn: 10766, sens: 'portrait' })).toContain('avec 10 panneaux en portrait');
  });
  it('lot 51 (dossier 1986) — objectif atteignable : le sens de la pose dessinée est dit ; pose mixte ou sens inconnu : rien d’inventé', () => {
    const r = { panneaux: 14, plafonne: false, maxKwhAn: 12715, estimation: true }, kwh = (12715).toLocaleString('fr-FR');
    expect(phraseCible(r, 'landscape')).toBe(`14 panneaux en paysage donnent ${kwh} kWh/an (estimation).`);
    expect(phraseCible(r, 'portrait')).toBe(`14 panneaux en portrait donnent ${kwh} kWh/an (estimation).`);
    for (const s of ['mixed', undefined]) expect(phraseCible(r, s)).toBe(`14 panneaux donnent ${kwh} kWh/an (estimation).`);
  });
});
