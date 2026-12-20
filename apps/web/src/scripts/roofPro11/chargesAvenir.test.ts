// @vitest-environment jsdom
// ACAL780 (REP-780) — l'écran des charges à venir : saisie → document → relecture. Fichier à part
// du test d'aller-retour : il exige jsdom (le reste de ce dossier tourne sans DOM).
import { describe, expect, it } from 'vitest';
import { monterChargesAvenir, poserVisibiliteCharges, releireCharges, type ChargeAvenir } from './chargesAvenir';
import { enregistrerAtelier, exempleRoofLayoutV2, ouvrirAtelier } from './harnaisDocument';
import { type Ctx } from './context';
import { type SerializedLayout } from './prefill';
import { createConsumption, type ConsumptionDom } from './consumption';

const documentRiche = () => JSON.parse(JSON.stringify(exempleRoofLayoutV2())) as SerializedLayout;
const monter = (c: Ctx) => {
  const hote = document.createElement('div');
  document.body.appendChild(hote);
  monterChargesAvenir(hote, {
    lire: () => c.consCharges ?? releireCharges(c.documentRelu?.consumption),
    ecrire: (l) => { c.consCharges = l; },
  });
  return hote;
};
const saisir = (hote: HTMLElement, valeurs: Record<string, string>) => {
  for (const [cle, v] of Object.entries(valeurs)) {
    hote.querySelector<HTMLInputElement>(`[data-cons-charge-champ="${cle}"]`)!.value = v;
  }
  hote.querySelector<HTMLElement>('[data-cons-charge-ajouter]')!.click();
};

describe('ACAL780 — panneau des charges à venir', () => {
  it('Lot 20 — le sous-formulaire porte les classes des autres formulaires de l’atelier', () => {
    const doc = documentRiche() as unknown as { consumption: Record<string, unknown> };
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false }).c;
    const hote = monter(c);
    hote.querySelectorAll('[data-cons-charge-champ], [data-cons-charge-type]').forEach((el) => {
      expect(el.classList.contains('rp9-input')).toBe(true);
    });
    expect(hote.querySelector('[data-cons-charge-ajouter]')!.classList.contains('rp9-btn')).toBe(true);
  });

  it('Lot 64 (ACAL2030 C2) — la liste du type de charge porte un libellé visible, relié à elle', () => {
    const doc = documentRiche() as unknown as { consumption: Record<string, unknown> };
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false }).c;
    const hote = monter(c);
    const liste = hote.querySelector<HTMLSelectElement>('[data-cons-charge-type]')!;
    expect([...liste.labels].map((l) => l.firstChild?.textContent?.trim())).toEqual(['Type de charge']);
  });

  it('une voiture saisie (30 km, 16 kWh/100 km, 22-24) sort dans le document et se relit à l’identique', () => {
    const doc = documentRiche() as unknown as { consumption: Record<string, unknown> };
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false }).c;
    const hote = monter(c);
    saisir(hote, { km_par_jour: '30', kwh_par_100km: '16', fenetre_recharge: '22-24' });
    const voiture: ChargeAvenir = { type: 'vehicule', km_par_jour: 30, kwh_par_100km: 16, fenetre_recharge: [22, 23] };
    const ecrit = enregistrerAtelier(c).consumption as { charges?: ChargeAvenir[] };
    expect(ecrit.charges).toEqual([voiture]);
    // rechargement : le document enregistré rouvre la liste, sans toucher à l'écran
    const rouvert = ouvrirAtelier({
      id: 9, geometrie: { roof_layout: { ...doc, consumption: ecrit } as unknown as SerializedLayout }, cibleVendue: false,
    }).c;
    const hote2 = monter(rouvert);
    expect(hote2.querySelectorAll('[data-cons-charge]')).toHaveLength(1);
    expect(hote2.textContent).toContain('30 km/jour');
    expect((enregistrerAtelier(rouvert).consumption as { charges?: ChargeAvenir[] }).charges).toEqual([voiture]);
  });

  it('ACAL1645 — une climatisation saisie (12 000 BTU, EER 10, 10-15 h) est postée, enregistrée et relue', () => {
    const doc = documentRiche() as unknown as { consumption: Record<string, unknown> };
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false }).c;
    const hote = monter(c);
    const choix = hote.querySelector<HTMLSelectElement>('[data-cons-charge-type]')!;
    expect(Array.from(choix.options).map((o) => o.value)).toContain('clim');
    choix.value = 'clim';
    choix.dispatchEvent(new Event('change', { bubbles: true }));
    saisir(hote, { btu: '12000', eer: '10', heures_fonctionnement: '10-15' });
    // puissance_kw = BTU/h ÷ EER ÷ 1000 (définition de l'EER) : c'est ce que le serveur lit pour `clim`
    const clim: ChargeAvenir = { type: 'clim', btu: 12000, eer: 10, puissance_kw: 1.2, heures_fonctionnement: [10, 11, 12, 13, 14] };
    const ecrit = enregistrerAtelier(c).consumption as { charges?: ChargeAvenir[] };
    expect(ecrit.charges).toEqual([clim]);
    const rouvert = ouvrirAtelier({
      id: 9, geometrie: { roof_layout: { ...doc, consumption: ecrit } as unknown as SerializedLayout }, cibleVendue: false,
    }).c;
    const hote2 = monter(rouvert);
    expect(hote2.textContent).toContain('Climatisation');
    expect((enregistrerAtelier(rouvert).consumption as { charges?: ChargeAvenir[] }).charges).toEqual([clim]);
  });

  it('ACAL1645 — 12 000 BTU, EER 10, 6 h/j : la LIGNE relue au rechargement dit « Climatisation » et ses paramètres', () => {
    const doc = documentRiche() as unknown as { consumption: Record<string, unknown> };
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false }).c;
    const hote = monter(c);
    const choix = hote.querySelector<HTMLSelectElement>('[data-cons-charge-type]')!;
    choix.value = 'clim';
    choix.dispatchEvent(new Event('change', { bubbles: true }));
    saisir(hote, { btu: '12000', eer: '10', heures_fonctionnement: '12-18' });
    const ecrit = enregistrerAtelier(c).consumption as { charges?: ChargeAvenir[] };
    expect(ecrit.charges).toEqual([{ type: 'clim', btu: 12000, eer: 10, puissance_kw: 1.2, heures_fonctionnement: [12, 13, 14, 15, 16, 17] }]);
    const rouvert = ouvrirAtelier({
      id: 9, geometrie: { roof_layout: { ...doc, consumption: ecrit } as unknown as SerializedLayout }, cibleVendue: false,
    }).c;
    // la ligne de la liste, pas le menu : « Climatisation » est aussi le libellé d'une option du <select>
    const ligne = monter(rouvert).querySelector('[data-cons-charge="0"]');
    expect(ligne?.querySelector('span.font-semibold')?.textContent).toBe('Climatisation');
    expect(ligne?.textContent).toContain('12000 BTU/h · EER 10 · de 12 h à 18 h · 6 h par jour');
  });

  it('ACAL1645 — le résumé lit les heures sans ambiguïté : « 6 » = de 6 h à 7 h, 1 h par jour ; le calcul ne change pas', () => {
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: documentRiche() }, cibleVendue: false }).c;
    const hote = monter(c);
    const choix = hote.querySelector<HTMLSelectElement>('[data-cons-charge-type]')!;
    choix.value = 'clim';
    choix.dispatchEvent(new Event('change', { bubbles: true }));
    saisir(hote, { btu: '12000', eer: '10', heures_fonctionnement: '6' });
    expect(c.consCharges?.[0]).toMatchObject({ heures_fonctionnement: [6] });
    expect(hote.textContent).toContain('de 6 h à 7 h · 1 h par jour');
    expect(hote.textContent).not.toContain('EER 10 · 6 h');
  });

  it('un champ vide est refusé sous le champ, rien n’est écrit ; « déjà dans mes factures » se coche et se relit', () => {
    const doc = documentRiche() as unknown as SerializedLayout;
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: doc }, cibleVendue: false }).c;
    const hote = monter(c);
    saisir(hote, { km_par_jour: '30', kwh_par_100km: '', fenetre_recharge: '22-24' });
    expect(hote.querySelector('[data-cons-charge-refus="kwh_par_100km"]')?.textContent).toContain('à saisir');
    expect(c.consCharges).toBeUndefined();
    saisir(hote, { km_par_jour: '30', kwh_par_100km: '16', fenetre_recharge: '22-24' });
    hote.querySelector<HTMLInputElement>('[data-cons-charge-deja="0"]')!.click();
    expect(c.consCharges?.[0].deja_dans_les_factures).toBe(true);
  });

  it('ACAL780 — hors mode Expert le panneau est caché, en mode Expert il est visible', () => {
    const hote = document.createElement('div');
    delete document.body.dataset.modeExpert;
    poserVisibiliteCharges(hote);
    expect(hote.hidden).toBe(true);
    document.body.dataset.modeExpert = '1';
    try {
      poserVisibiliteCharges(hote);
      expect(hote.hidden).toBe(false);
    } finally {
      delete document.body.dataset.modeExpert;
    }
  });
});

// Lot 66 — « Aucun appareil ajouté » s'affichait sous deux charges listées : la phrase tient compte des charges à venir.
describe('Lot 66 — la liste des appareils ne dit pas « aucun » sous des charges listées', () => {
  const rendre = (c: Ctx) => {
    const applListEl = document.createElement('ul');
    createConsumption(c, { applListEl } as unknown as ConsumptionDom, {
      renderActive: () => {}, clampNeeded: (n) => n, monthlyBill: () => 0, fmt1: String,
    }).renderApplianceList();
    return applListEl.textContent ?? '';
  };
  it('deux charges, aucun appareil : la phrase nomme les charges ; sans charge, la phrase d’origine', () => {
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: documentRiche() }, cibleVendue: false }).c;
    c.consAppliances = [];
    c.consCharges = [
      { type: 'vehicule', km_par_jour: 30, kwh_par_100km: 16, fenetre_recharge: [22, 23] },
      { type: 'pac', puissance_kw: 6, cop: 3.5, heures_fonctionnement: [6, 7, 8] },
    ] as ChargeAvenir[];
    expect(rendre(c)).toBe('Aucun appareil ajouté en plus des 2 charges à venir.');
    c.consCharges = c.consCharges.slice(0, 1);
    expect(rendre(c)).toBe('Aucun appareil ajouté en plus de la charge à venir.');
    c.consCharges = [];
    expect(rendre(c)).toBe('Aucun appareil ajouté — votre courbe suit le type calé sur la facture.');
  });
});
