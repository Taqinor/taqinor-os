// @vitest-environment jsdom
// ACAL780 (REP-780) — l'écran des charges à venir : saisie → document → relecture. Fichier à part
// du test d'aller-retour : il exige jsdom (le reste de ce dossier tourne sans DOM).
import { describe, expect, it } from 'vitest';
import { monterChargesAvenir, poserVisibiliteCharges, releireCharges, type ChargeAvenir } from './chargesAvenir';
import { enregistrerAtelier, exempleRoofLayoutV2, ouvrirAtelier } from './harnaisDocument';
import { type Ctx } from './context';
import { type SerializedLayout } from './prefill';
import { type ChiffrageAtelier } from './types';
import { createConsumption, peindreSyntheseServie, type ConsumptionDom } from './consumption';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONS_WINDOW_HTML } from './consumptionMarkup';
import { fmtMad } from './dom';
import { racineDepot } from './harnaisAtelier';
import { economieAffichee, etatEco } from './optimizer';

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

// MAJEUR1b — la synthèse d'« Affiner ma consommation » refaisait son économie et sa batterie dans le navigateur
// (« 10 550 à 14 067 MAD », « 1 × 6 kWh ») à côté d'une conception servie : dans l'ERP elle lit le bloc servi, comme le Total.
describe('MAJEUR1b — la synthèse de la consommation lit l’économie servie', () => {
  const servi = (valeur: number, option: string) => ({
    kwc: { valeur: 5.72, etat: 'servi' }, economie_annee1_mad: { valeur, etat: 'servi', option },
  });
  const ouvrir = (chiffrage: unknown, kwcPose: number | null) => {
    document.body.innerHTML = `<div id="w">${CONS_WINDOW_HTML}</div>`;
    const c = ouvrirAtelier({ id: 9, geometrie: { roof_layout: documentRiche() }, cibleVendue: false }).c;
    // la page hôte donne LA phrase du verdict (`etudeHorairePreviewPur.js::phraseNonLivrable`) : ici sa forme réduite
    const phraseNonLivrable = (b: ChiffrageAtelier | null) => (b?.livrabilite?.avec?.livrable === false
      ? `Option batterie non livrable pour cette taille : ${b.livrabilite.avec.verdicts_bloquants_avec?.join(' ')}` : null);
    (c as { opts: Ctx['opts'] }).opts = { ...c.opts, chiffrage, phraseNonLivrable } as Ctx['opts'];
    const jour = Array.from({ length: 24 }, (_, h) => (h > 6 && h < 19 ? 3 : 0));
    c.prodScaled = { typicalDayByMonth: Array.from({ length: 12 }, () => jour) } as unknown as Ctx['prodScaled'];
    c.prodPanels = 8;
    c.consMode = true;
    c.consCurve = new Array(24).fill(1.2);
    if (kwcPose != null) economieAffichee(c, 'total', '9 999 MAD/an', kwcPose); // ce que fait le Total (zones.ts)
    const $ = (id: string) => document.getElementById(id)!;
    const cons = createConsumption(c, {
      consTotalEl: $('rp9-cons-total'), consSelfEl: $('rp9-cons-self'), consSavingsEl: $('rp9-cons-savings'),
      consBattEl: $('rp9-cons-batt'), consPaybackEl: $('rp9-cons-payback'),
    } as unknown as ConsumptionDom, { renderActive: () => {}, clampNeeded: (n) => n, monthlyBill: () => 1500, fmt1: String });
    cons.renderConsumptionSummaryOnly();
    return { c, lire: () => [$('rp9-cons-savings').textContent, $('rp9-cons-batt').textContent, $('rp9-cons-payback').hidden] };
  };
  it('même taille : le montant servi et l’option servie, aucun « 6 kWh » ni retour refait ici', () => {
    expect(ouvrir(servi(13715, 'avec_batterie'), 5.72).lire()).toEqual([`${fmtMad(13715)}/an`, 'prévue', true]);
    expect(ouvrir(servi(9120, 'sans_batterie'), 5.72).lire()).toEqual([`${fmtMad(9120)}/an`, 'aucune', true]);
  });
  it('autre taille, ou rien de servi : « — », jamais l’estimation du navigateur', () => {
    expect(ouvrir(servi(13715, 'avec_batterie'), 4.4).lire()).toEqual(['—', '—', true]);
    expect(ouvrir(null, 5.72).lire()).toEqual(['—', '—', true]);
  });
  // MAJEUR1b — « prévue » à côté d'une batterie que la fiche du lead dit non livrable : le panneau lit le même verdict.
  it('batterie non livrable : dite avec sa raison, à côté de l’option servie ; autre taille : rien', () => {
    const phrase = 'Option batterie non livrable pour cette taille : chargée qu’à 28,6 %';
    const livrabilite = { option: 'sans', avec: { livrable: false, verdicts_bloquants_avec: ['chargée qu’à 28,6 %'] } };
    const lire = (option: string | null, kwc: number) => {
      ouvrir({ ...servi(9120, option as string), livrabilite }, kwc);
      const p = document.getElementById('rp9-cons-payback')!;
      return [document.getElementById('rp9-cons-batt')!.textContent, p.hidden, p.textContent];
    };
    expect(lire('sans_batterie', 5.72)).toEqual(['aucune', false, phrase]);
    expect(lire('avec_batterie', 5.72)).toEqual(['prévue', false, phrase]); // choisie par le vendeur : gardée, verdict à côté
    expect(lire(null, 5.72)).toEqual(['—', false, phrase]);
    expect(lire('sans_batterie', 4.4)).toEqual(['—', true, '']);
    ouvrir({ ...servi(9120, 'avec_batterie'), livrabilite: { option: 'avec', avec: { livrable: true } } }, 5.72);
    expect(document.getElementById('rp9-cons-payback')!.hidden).toBe(true);
  });
  it('le Total repeint après « Enregistrer » repeint aussi la synthèse', () => {
    const { c, lire } = ouvrir(null, 5.72);
    etatEco(c).chiffrage = servi(13715, 'avec_batterie') as never; // ce que fait majChiffrage (optimizer.ts)
    peindreSyntheseServie(c);
    expect(lire()).toEqual([`${fmtMad(13715)}/an`, 'prévue', true]);
    expect(readFileSync(join(racineDepot(), 'apps/web/src/scripts/roofPro11/zones.ts'), 'utf8')).toMatch(/areasTotalSavingsEl\.textContent = [^\n]*\n\s*peindreSyntheseServie\(ctx\);/);
  });
  it('site public (aucun bloc servi) : estimation et nombre de batteries inchangés', () => {
    const [eco, batt] = ouvrir(undefined, null).lire();
    expect(eco).toMatch(/MAD$/);
    expect(batt).toMatch(/^\d+ × 6 kWh$/);
  });
});
