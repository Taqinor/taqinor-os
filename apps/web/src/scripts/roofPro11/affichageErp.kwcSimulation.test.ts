// Lot 25 — le P50 d'une simulation est celui d'une pose d'UNE puissance : l'atelier ne le lit qu'à côté de cette puissance.
// Le cas vu à l'écran : « 19,17 kWc · 17 971 kWh/an · simulation » alors que 17 971 kWh est le P50 d'une pose de 11,36 kWc.
import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { ECONOMIE_A_LA_MISE_A_JOUR_DU_DEVIS, ETAT_DEVIS_A_METTRE_A_JOUR, SOURCE_SIMULATION, peindreBande, texteEconomie, couvertureServie, phraseTiennent, ombreServie, p50ADate, peindreTotalProduction, phraseTaillesDuChiffrage, productionServie, productionSansServie, raisonSansValeur, texteTotalProduction, chiffrageDeLaPose, plansPoses, VALEURS_HORS_LIGNE, VALEURS_RECALCUL_EN_COURS, VALEURS_RELECTURE_IMPOSSIBLE, p50DuPan } from './affichageErp';
import { fmtKwc, fmtKwcCourt, fmtMad } from './dom';
import { rectRing } from './harnaisAtelier';
import { montagePlat } from './montageOptimiseur.testutil';
import type { Ctx } from './context';
import { createOptimizer, economieAffichee } from './optimizer';
import { createConsumption, type ConsumptionDom } from './consumption';
import { CONS_WINDOW_HTML } from './consumptionMarkup';
import { phraseVerdictOmbrage } from './verdictOmbrage';
import { cePanEstLeSite, kwcDuSite } from './tailleConception';
import { noteTailleAuto } from './tailleAuto';
// @ts-ignore — LA fonction de l'ERP (injectée dans l'atelier par la page hôte), module JavaScript sans types
import { productionHorsPose } from '../../../../../frontend/src/features/calepinage/productionDeLaPose';
import { accord, compte } from './accord';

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
    expect(texteTotalProduction(17858, 11.36, true, autre)).toBe(`${fr(17858)} kWh/an · estimation`);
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

// Lot 56 (T2) — « au prochain enregistrement » ne se dit que si enregistrer peut encore servir la valeur : une conception en
// ÉCHEC (pose enregistrée, couple refusé) dit sa cause servie, jamais « au prochain enregistrement ».
describe('lot 56 — la vraie cause d’une production absente', () => {
  const COUPLE_REFUSE = "le panneau « CS 710 W » ne se raccorde pas à l'onduleur « Huawei 5 kW » : courant de court-circuit trop élevé";
  const echec = (motif: string) => ({
    kwc: { valeur: null, etat: 'indisponible' }, production_annuelle_kwh: { valeur: null, etat: 'indisponible' },
    economie_annee1_mad: { valeur: null, etat: 'indisponible' },
    omissions: [{ grandeur: 'kwc', motif }, { grandeur: 'production_annuelle_kwh', motif }, { grandeur: 'economie_annee1_mad', motif }],
  });
  it('pose pas encore enregistrée (rien de servi, ou calcul en file) : « au prochain enregistrement »', () => {
    expect(raisonSansValeur(undefined, 3.55, 'production')).toBe('production au prochain enregistrement');
    const enFile = { production_annuelle_kwh: { valeur: null, etat: 'omis' }, omissions: [{ grandeur: 'production_annuelle_kwh', motif: 'premier calcul de la conception en cours' }] };
    expect(raisonSansValeur(enFile, 3.55, 'production')).toBe('production au prochain enregistrement');
  });
  it('pose enregistrée, conception en échec : la cause servie, jamais « au prochain enregistrement »', () => {
    const texte = texteTotalProduction(5000, 3.55, true, echec(COUPLE_REFUSE));
    expect(texte).toBe(`production non calculée : ${COUPLE_REFUSE}`);
    expect(texte).not.toContain('prochain enregistrement');
    expect(raisonSansValeur(echec(COUPLE_REFUSE), 3.55, 'économie')).toBe(`économie non calculée : ${COUPLE_REFUSE}`);
  });
  it('lot 64 (ACAL547) — sans facture : la case Production de la carte et du Total montre un tiret, la cause en petit dessous', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    const doc = (g.document = new JSDOM('<!doctype html><body><dd id="rp9-reco-kwc"></dd><dd id="rp9-reco-prod"></dd><dd id="tot"></dd><p id="rp9-need-note"></p></body>').window.document);
    const SANS_FACTURE = 'Données insuffisantes pour dimensionner le devis : renseignez la facture du lead.';
    // rejeu b — le tiret est un TEXTE du DOM (une classe utilitaire écrite ici n'est pas générée par le build de l'ERP)
    const tiretEtNote = (el: HTMLElement | null) => [el?.children[0]?.textContent, el?.children.length, el?.children[1]?.className, el?.textContent, el?.className.includes('content-[')];
    const attendu = ['—', 2, expect.stringContaining('text-xs'), `—production non calculée : ${SANS_FACTURE}`, false];
    try {
      const { ctx, deps } = montagePlat(rectRing(10, 7), { chiffrage: echec(SANS_FACTURE), rendementPvgis: null }, 8);
      createOptimizer(ctx, deps as never).liveResolveFlat();
      expect(tiretEtNote(doc.getElementById('rp9-reco-prod'))).toEqual(attendu); // la carte (capture ACAL547-sansfacture-1)
      // Lot 93 (ACAL853) — deux pans : la carte du pan ouvert dit SA part servie par la simulation, jamais « — » quand elle existe.
      const kwcCarte = Number(doc.getElementById('rp9-reco-kwc')?.textContent?.replace(',', '.').replace(/[^\d.]/g, ''));
      const deuxPans = montagePlat(rectRing(10, 7), { chiffrage: { ...echec(SANS_FACTURE), simulation: { a_jour: true, p50_kwh: 12100, kwc: kwcCarte + 3, pans: [{ cle: ctx.activeAreaId, kwc: kwcCarte, p50_kwh: 8300 }] } }, rendementPvgis: null }, 8);
      (deuxPans.ctx.areas as unknown[]).push({ ...(deuxPans.ctx.areas as object[])[0], id: 'autre' });
      createOptimizer(deuxPans.ctx, deuxPans.deps as never).liveResolveFlat();
      expect(doc.getElementById('rp9-reco-prod')?.textContent).toBe(`${fr(8300)} kWh/an · simulation`);
      // E1 — la conception du site est d'une autre taille que la zone. La somme des zones vaut le Total au kWh près ; un pan sans P50
      // servi, ou une simulation périmée, se dit : ni « — » muet, ni chiffre d'un autre calcul. Sans réponse du serveur : « — ».
      const carteDe = (simulation: object | null, seul = false) => {
        const m = montagePlat(rectRing(10, 7), { chiffrage: { kwc: { valeur: kwcCarte + 3, etat: 'servi' }, ...(simulation ? { simulation } : {}) }, rendementPvgis: null }, 8);
        if (!seul) m.ctx.areas.push({ ...m.ctx.areas[0], id: 'autre' } as never);
        createOptimizer(m.ctx, m.deps as never).liveResolveFlat();
        return doc.getElementById('rp9-reco-prod')?.textContent;
      };
      const site = { a_jour: true, p50_kwh: 12100.4, kwc: kwcCarte + 3 };
      const pans = [{ cle: ctx.activeAreaId, kwc: kwcCarte, p50_kwh: 8300.3 }, { cle: 'autre', kwc: 3, p50_kwh: 3800.1 }];
      expect(carteDe({ ...site, pans })).toBe(`${fr(8300)} kWh/an · simulation`);
      const total = texteTotalProduction(1, kwcCarte + 3, true, { simulation: site } as never);
      expect(total).toBe(`${fr(12100)} kWh/an · simulation`);
      expect(Math.abs(pans.reduce((n, p) => n + Math.round(p50DuPan({ simulation: { ...site, pans } } as never, p.cle, p.kwc) ?? NaN), 0) - 12100)).toBeLessThanOrEqual(1);
      for (const sim of [{ a_jour: false }, { ...site, pans: [pans[1]] }]) expect(carteDe(sim)).toBe('—simulation à refaire');
      expect(carteDe(null)).toBe('—');
      // F2 — retouche non enregistrée : la carte le dit, avec un pan comme avec plusieurs, jamais « — » muet.
      for (const seul of [false, true]) expect(carteDe({ a_jour: false, a_enregistrer: true }, seul)).toBe('—enregistrez pour recalculer');
      expect(carteDe({ a_jour: false }, true)).toBe('—');
      peindreTotalProduction(doc.getElementById('tot') as HTMLElement, texteTotalProduction(5000, 5.68, true, echec(SANS_FACTURE)));
      expect(tiretEtNote(doc.getElementById('tot'))).toEqual(attendu); // le Total
      peindreTotalProduction(doc.getElementById('tot') as HTMLElement, `${(5000).toLocaleString('fr-FR')} kWh/an`);
      expect(doc.getElementById('tot')?.textContent).toBe(`${(5000).toLocaleString('fr-FR')} kWh/an`); // un chiffre : plus de tiret
    } finally { g.document = avant; }
  });
});

// ACAL2082 — la pose a changé depuis la dernière simulation : le total « Toutes les zones » (kWc de TOUS les posés) ne lit
// ni le P50, ni la production, ni la couverture d'une pose plus ancienne ; à la puissance affichée, les trois sont servies.
describe('ACAL2082 — total « Toutes les zones » après un changement de pose', () => {
  // Lot 69 (D-ACAL-310) — la part est celle de la SIMULATION à jour (`taux_couverture`, 0,92), pas les 100 % de la conception.
  const ANCIENNE = { ...CONCEPTION_11_36, couverture_pct: { valeur: 100, etat: 'servi' },
    simulation: { ...(SIM_11_36 as { simulation: object }).simulation, taux_couverture: 0.92 } } as never;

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
    expect(couvertureServie(ANCIENNE, 11.36)).toBeCloseTo(92, 9);
    expect(texteTotalProduction(17858, 11.36, true, ANCIENNE)).toContain(`simulation : ${fr(17971)} kWh/an`);
  });
});

// ACAL2029 (Expert, rejeu 22) — pose changée (kWc ≠ celui du dernier calcul), puis relecture en échec ou réseau coupé : l'écran
// disait « — » sous « au dernier enregistrement ». Attendu : les valeurs du dernier calcul restent, dites ; le recalcul les remplace.
describe('ACAL2029 — hors ligne après un changement de pose : les valeurs du dernier calcul, dites', () => {
  // Lot 60 — la part (`couverture_pct`) n'est jamais gardée : « ≈ 46 % » (11 panneaux) à côté d'une pose de 8 n'est pas sa part.
  // Lot 69 — la page hôte dit la part de la conception (`conception_dite` : `resultat/` a répondu sans simulation à jour, devis sans batterie).
  const calcul = (kwc: number, eco: number, kwh: number, part = 46) => ({ kwc: { valeur: kwc, etat: 'servi' }, production_annuelle_kwh: { valeur: kwh, etat: 'servi' },
    economie_annee1_mad: { valeur: eco, etat: 'servi', option: 'sans_batterie' }, couverture_pct: { valeur: part, etat: 'servi' },
    simulation: { a_jour: false, conception_dite: true } });
  // Point 3 — relecture seule en échec, réseau présent : « hors ligne » serait faux ; la phrase dit « relecture impossible ».
  it.each([['relecture en échec', false, VALEURS_RELECTURE_IMPOSSIBLE], ['réseau coupé', true, VALEURS_HORS_LIGNE]])('ACAL2029 — pose changée puis %s : valeurs du dernier calcul, dites, jamais « — »', (_cas, coupe, phrase) => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    const reseau = { onLine: true }, fenetre = new EventTarget();
    vi.stubGlobal('window', fenetre);
    vi.stubGlobal('navigator', reseau);
    const doc = (g.document = new JSDOM('<!doctype html><body><dd id="rp9-reco-kwc"></dd><dd id="rp9-reco-prod"></dd><dd id="rp9-reco-cover"></dd><dl><div><dd id="rp9-reco-savings"></dd></div></dl><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document);
    const texte = (id: string) => doc.getElementById(id)?.textContent ?? '';
    const vu = () => [texte('rp9-reco-prod'), texte('rp9-reco-savings'), doc.querySelector('[data-economie-etat]')?.textContent, texte('rp9-reco-cover')];
    try {
      const { ctx, deps } = montagePlat(rectRing(10, 7), { chiffrage: calcul(2, 8123, 9100), rendementPvgis: null }, 8);
      const opt = createOptimizer(ctx, { ...deps, monthlyBill: () => 800 } as never);
      opt.liveResolveFlat(); // la pose (8 panneaux) n'a plus la taille du dernier calcul (2 kWc)
      expect(vu()).toEqual(['—', '—', 'au dernier enregistrement · sans batterie', '—']); // l'écran du rejeu 22, avant la coupure
      if (coupe) {
        reseau.onLine = false;
        fenetre.dispatchEvent(new Event('offline'));
        opt.majChiffrage(calcul(2, 8123, 9100) as never); // la page hôte repasse le bloc qu'elle avait : ce n'est pas un recalcul
      } else opt.majChiffrage(null);
      expect(vu()).toEqual([`${fr(9100)} kWh/an · estimation`, `${fmtMad(8123)}/an`, phrase, '—']); // jamais la part de l'autre taille
      reseau.onLine = true;
      opt.majChiffrage({ ...calcul(2, 8123, 9100), relecture: 'en_cours' } as never); // point 2 — réseau revenu, la page hôte relit encore : le bloc relu n'a pas la taille de la pose
      expect(vu()).toEqual([`${fr(9100)} kWh/an · estimation`, `${fmtMad(8123)}/an`, VALEURS_RECALCUL_EN_COURS, '—']); // jamais « — »
      opt.majChiffrage(calcul(2, 8123, 9100) as never); // lot 55 — reprises épuisées (plus de `relecture` en cours) : jamais « recalcul en cours » sans rien en cours
      expect(vu()).toEqual([`${fr(9100)} kWh/an · estimation`, `${fmtMad(8123)}/an`, VALEURS_RELECTURE_IMPOSSIBLE, '—']);
      const kwcPose = Number(texte('rp9-reco-kwc').replace(' kWc', '').replace(',', '.'));
      opt.majChiffrage(calcul(kwcPose, 9000, 9900, 44) as never); // le recalcul revient, à la taille de la pose
      expect(vu()).toEqual([`${fr(9900)} kWh/an · estimation`, `${fmtMad(9000)}/an`, 'au dernier enregistrement · sans batterie', '44 %']);
    } finally {
      g.document = avant;
      vi.unstubAllGlobals();
    }
  });
  // MAJEUR1d — la batterie que le vendeur a choisie reste nommée, avec son verdict et sa raison à côté.
  it('batterie choisie mais non livrable : la carte dit l’option ET pourquoi elle n’est pas livrable', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    const doc = (g.document = new JSDOM('<!doctype html><body><dd id="rp9-reco-kwc"></dd><dl><div><dd id="rp9-reco-savings"></dd></div></dl><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document);
    try {
      const bloc = (kwc: number, livrable: boolean) => ({ ...calcul(kwc, 7300, 9900), livrabilite: { option: 'sans', avec: { livrable } },
        economie_annee1_mad: { valeur: 7300, etat: 'servi', option: 'avec_batterie' } });
      const { ctx, deps } = montagePlat(rectRing(10, 7), { chiffrage: bloc(2, true), rendementPvgis: null,
        phraseNonLivrable: (c: { livrabilite?: { avec?: { livrable?: boolean } } }) => (c.livrabilite?.avec?.livrable ? null : 'batterie non livrable : raison du calcul') }, 8);
      const opt = createOptimizer(ctx, { ...deps, monthlyBill: () => 800 } as never);
      opt.liveResolveFlat();
      const kwcPose = Number((doc.getElementById('rp9-reco-kwc')?.textContent ?? '').replace(' kWc', '').replace(',', '.'));
      const dit = () => doc.querySelector('[data-economie-etat]')?.textContent;
      opt.majChiffrage(bloc(kwcPose, false) as never);
      expect(dit()).toBe('au dernier enregistrement · avec batterie · batterie non livrable : raison du calcul');
      opt.majChiffrage(bloc(kwcPose, true) as never);
      expect(dit()).toBe('au dernier enregistrement · avec batterie');
    } finally { g.document = avant; }
  });
  it('aucune valeur jamais calculée : hors ligne, la phrase d’avant, jamais « valeurs du dernier calcul »', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    const doc = (g.document = new JSDOM('<!doctype html><body><dd id="rp9-reco-prod"></dd><dl><div><dd id="rp9-reco-savings"></dd></div></dl><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document);
    try {
      const nonServi = { kwc: { valeur: null, etat: 'non_servi' }, economie_annee1_mad: { valeur: null, etat: 'non_servi' } };
      const { ctx, deps } = montagePlat(rectRing(10, 7), { chiffrage: nonServi, rendementPvgis: null }, 8);
      const opt = createOptimizer(ctx, { ...deps, monthlyBill: () => 800 } as never);
      opt.liveResolveFlat();
      opt.majChiffrage(null);
      expect(doc.querySelector('[data-economie-etat]')?.textContent).toBe('économie au prochain enregistrement');
      expect(doc.getElementById('rp9-reco-savings')?.textContent).toBe('économie au prochain enregistrement');
    } finally { g.document = avant; }
  });
});

// R26-5 — un site à deux parts : un pan de toiture (7 panneaux, 4,97 kWc) et un champ au sol (18 × 710 W), 25 panneaux, 17,75 kWc.
// La comparaison à la conception se fait TOTAL contre TOTAL ; un pan ne se compare jamais à la conception du site.
describe('R26-5 — site à plusieurs pans : jamais un pan opposé à la conception du site', () => {
  const conception = (kwc: number) => ({ kwc: { valeur: kwc, etat: 'servi' }, production_annuelle_kwh: { valeur: 25000, etat: 'servi' },
    economie_annee1_mad: { valeur: null, etat: 'omis' } }) as never;
  const SOL = [{ kind: 'sol', id: 'sol-1', engine: { modules: 18 }, moduleWc: 710 }];
  it('le Total : total du site égal à la conception, aucune phrase ; différent, l’écart dit avec le TOTAL du site', () => {
    expect(kwcDuSite(4.97, SOL)).toBeCloseTo(17.75, 6);
    expect(phraseTaillesDuChiffrage(conception(17.75), kwcDuSite(4.97, SOL))).toBe('');
    expect(phraseTaillesDuChiffrage(conception(20), kwcDuSite(4.97, SOL)))
      .toBe('Production et économie calculées pour la conception du lead : 20,00 kWc — votre pose en compte 17,75 kWc.');
    expect(kwcDuSite(4.97, [{ engine: { modules: 18 }, moduleWc: null }])).toBeNull(); // module du champ inconnu : aucune phrase, jamais un faux écart
    expect([cePanEstLeSite(1, []), cePanEstLeSite(1, SOL), cePanEstLeSite(2, [])]).toEqual([true, false, false]);
  });
  it('L94 (V6, ACAL853) — 39 × 715 W additionnés un par un : « 27,89 » comme la conception, et aucune phrase d’écart', () => {
    const pose = Array.from({ length: 39 }).reduce<number>((t) => t + 0.715, 0);
    expect(pose).toBeLessThan(27.885); // le résidu du calcul, celui qui faisait lire 27,88
    expect([fmtKwc(pose), fmtKwcCourt(pose), phraseTaillesDuChiffrage(conception(27.89), pose), phraseTaillesDuChiffrage(conception(27.89), 27.885)])
      .toEqual(['27,89', '27,89', '', '']);
    expect(phraseTaillesDuChiffrage(conception(27.88), 27.89)).not.toBe(''); // un vrai centième d'écart reste dit
  });
  it('la carte d’UN pan : jamais « votre pose en compte » quand le site compte un champ au sol ou un autre pan', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    const carte = (over: Record<string, unknown>) => {
      const doc = (g.document = new JSDOM('<!doctype html><body><dd id="rp9-reco-kwc"></dd><dd id="rp9-reco-prod"></dd><dd id="rp9-reco-cover"></dd><dl><div><dd id="rp9-reco-savings"></dd></div></dl><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document);
      const { ctx, deps } = montagePlat(rectRing(10, 7), { chiffrage: conception(17.75), rendementPvgis: null }, 7);
      Object.assign(ctx, over);
      createOptimizer(ctx, { ...deps, monthlyBill: () => 800 } as never).liveResolveFlat();
      return { kwc: doc.getElementById('rp9-reco-kwc')?.textContent ?? '', phrase: doc.getElementById('rp9-reco-tailles')?.textContent ?? null };
    };
    try {
      const seul = carte({}); // le pan EST le site : sa pose (≠ 17,75 kWc) se compare, la phrase reste
      expect(seul.kwc).not.toBe('17,75 kWc');
      expect(seul.phrase).toContain('votre pose en compte');
      expect(carte({ surfacesPose: SOL }).phrase).toBeNull();
      expect(carte({ areas: [...(montagePlat(rectRing(10, 7), {}, 7).ctx.areas), { id: 'z2', label: 'Zone 2', vertices: [], obstacles: [] }] }).phrase).toBeNull();
    } finally { g.document = avant; }
  });
});

// ACAL1407 / ACAL2034 (rejeu 24) — cheminée au centre : Résultats « Ombres proches : 4,7 % », Avancé et Panneaux « ≈ 6 % ».
// Une simulation À JOUR de la pose du pan ⇒ le taux SERVI (celui de Résultats) ; sinon l'estimation de l'atelier, dite.
describe('ACAL2034 — un seul chiffre pour la même ombre', () => {
  const SIM = (kwc: number | null, pct: unknown) => ({ simulation: { p50_kwh: 4200, a_jour: true, kwc, ombres_proches_pct: pct } }) as never;
  it.each([
    ['simulation à jour, même pose', SIM(2.5, 4.7), 2.5, 4.7],
    ['pose changée depuis la simulation (autre puissance)', SIM(2.5, 4.7), 3, null],
    ['jamais simulé (aucun bloc simulation)', { kwc: { valeur: 2.5, etat: 'servi' } } as never, 2.5, null],
    ['simulation sans taux d’ombres compté', SIM(2.5, null), 2.5, null],
    ['puissance simulée inconnue : jamais à côté d’une pose qu’on ne peut comparer', SIM(null, 4.7), 2.5, null],
  ])('%s', (_cas, chiffrage, kwc, attendu) => {
    expect(ombreServie(chiffrage, kwc)).toBe(attendu);
    const phrase = phraseVerdictOmbrage(0.94, null, null, ombreServie(chiffrage, kwc));
    expect(phrase).toBe(attendu == null
      ? 'Ombrage du pan, perte : 6 % de la production annuelle (estimation de l’atelier).'
      : 'Ombrage du pan, perte : 4,7 % de la production annuelle (simulation).');
  });
});

describe('accord au singulier à la source', () => {
  it('un seul panneau tient : « seul 1 tient », jamais « seuls 1 tiennent »', () => {
    expect(phraseTiennent(1, null)).toBe('seul 1 tient');
    expect(phraseTiennent(4, null)).toBe('seuls 4 tiennent');
  });
  it('la note de taille auto à 1 panneau dit « 1 panneau … seul 1 tient »', () => {
    const ctx = { neededPanels: 8, opts: { chiffrage: {}, hydrate: { devis: { origineCible: 'factures', cible: { panneaux: 8 } } } } } as never;
    const note = noteTailleAuto(ctx, 1, null, 'X — seul 1 tient (toit).', 'X');
    expect(note).toBe('Posé d’après la facture : 1 panneau sur 8 — seul 1 tient (toit) ; ajustez si besoin.');
  });
});

// Lot 69 (ACAL853, fondateur : un seul chiffre par valeur, celui du rapport) — la page hôte pose le P50 de la simulation complète
// à la place de la production de la conception (`source: 'simulation'`) et retire l'économie servie, calculée sur l'autre
// production. La case, le Total et la bande « Année 1 » disent la source ; aucune économie n'est calculée ici.
describe('ACAL853 — la production du rapport : un mot de source, jamais l’économie de l’autre production', () => {
  const fr = (n: number) => n.toLocaleString('fr-FR');
  const carte = { annualKwh: 4362, kwc: 3.6, count: 5, savingsLow: 5000, savingsHigh: 6000, target: 4000 } as never;
  const DU_RAPPORT = { kwc: { valeur: 3.6, etat: 'servi' }, production_annuelle_kwh: { valeur: 5131, etat: 'servi', source: SOURCE_SIMULATION },
    economie_annee1_mad: { valeur: null, etat: ETAT_DEVIS_A_METTRE_A_JOUR }, simulation: { p50_kwh: 5131, a_jour: true, kwc: 3.6 } } as never;
  const CONCEPTION = { kwc: { valeur: 3.6, etat: 'servi' }, production_annuelle_kwh: { valeur: 5000, etat: 'servi' },
    economie_annee1_mad: { valeur: 8123, etat: 'servi' } } as never;
  const bande = (chiffrage: never) => {
    const el = new JSDOM('<!doctype html><p></p>').window.document.querySelector('p') as HTMLElement;
    peindreBande(el, carte, 4000, true, chiffrage, false);
    return el.textContent ?? '';
  };
  it('P50 du rapport : « simulation », sans « écart + 0 % », économie « à la mise à jour du devis », bande sans montant', () => {
    expect(texteTotalProduction(4362, 3.6, true, DU_RAPPORT)).toBe(`${fr(5131)} kWh/an · simulation`);
    expect(texteEconomie(DU_RAPPORT, 3.6, '1 MAD/an')).toBe(ECONOMIE_A_LA_MISE_A_JOUR_DU_DEVIS);
    expect(bande(DU_RAPPORT)).toContain(`Année 1 ~${fr(5131)} kWh/an (simulation).`);
    expect(bande(DU_RAPPORT)).not.toContain('MAD');
  });
  it('G2 (ACAL1612) — plusieurs pans : l’Année 1 de CE pan et la raison SERVIE sur la durée, comme avec un pan', () => {
    const site = (duree: object) => ({ kwc: { valeur: 7.2, etat: 'servi' }, production_annuelle_kwh: { valeur: 12288, etat: 'servi' },
      simulation: { p50_kwh: 12288, a_jour: true, kwc: 7.2, duree, pans: [{ cle: 'a', kwc: 3.6, p50_kwh: 5109 }, { cle: 'b', kwc: 3.6, p50_kwh: 7179 }] } }) as never;
    const duPan = (chiffrage: never, pan: string) => {
      const el = new JSDOM('<!doctype html><p></p>').window.document.querySelector('p') as HTMLElement;
      peindreBande(el, carte, 4000, true, chiffrage, false, 3.6, null, pan);
      return el.textContent ?? '';
    };
    const sans = site({ projection: [{ annee: 1, p50_kwh: 12288 }], motif_omission: 'La fiche du module ne porte pas sa dégradation : tableau omis.' });
    expect(duPan(sans, 'a')).toBe(`Année 1 ~${fr(5109)} kWh/an (simulation). Production sur la durée : la fiche du module ne porte pas sa dégradation.`);
    expect(duPan(sans, 'inconnu')).toBe('Année 1 : —. Production sur la durée : la fiche du module ne porte pas sa dégradation.');
    // Une projection servie est celle du site : elle le dit, à côté de l'année 1 du pan.
    const avec = site({ motif_omission: '', projection: [{ annee: 1, p50_kwh: 12288 }, { annee: 25, p50_kwh: 10300 }] });
    expect(duPan(avec, 'b')).toContain(`Année 1 ~${fr(7179)} kWh/an (simulation). Dans la durée, tous les pans : Année 25 ~${fr(10300)} kWh/an`);
  });
  it('production de la conception : « estimation », avec SON économie (la même base)', () => {
    expect(texteTotalProduction(4362, 3.6, true, CONCEPTION)).toBe(`${fr(5000)} kWh/an · estimation`);
    expect(texteEconomie(CONCEPTION, 3.6, '1 MAD/an')).toBe(`${fmtMad(8123)}/an`);
    expect(bande(CONCEPTION)).toContain(`Année 1 ~${fr(5000)} kWh/an (${fmtMad(8123)}/an).`);
  });
});

describe('ACAL2150 — l’écart arrondi à 0 % ne porte aucune mention', () => {
  const SERVI = { kwc: { valeur: 3.6, etat: 'servi' }, production_annuelle_kwh: { valeur: 5000, etat: 'servi' } } as object;
  const avec = (p50: number) => texteTotalProduction(4362, 3.6, true, { ...SERVI, simulation: { p50_kwh: p50, a_jour: true } } as never);
  it('écart nul : ni parenthèse, ni « + 0 % », ni « − 0 % »', () => {
    expect(avec(5000)).toBe(`${fr(5000)} kWh/an · estimation · simulation : ${fr(5000)} kWh/an`);
    expect(avec(5010)).toBe(`${fr(5000)} kWh/an · estimation · simulation : ${fr(5010)} kWh/an`);
    expect(avec(5010)).not.toMatch(/écart/);
  });
  it('+1 % et −1 % gardent leur mention', () => {
    expect(avec(4950)).toBe(`${fr(5000)} kWh/an · estimation · simulation : ${fr(4950)} kWh/an (écart + 1 %)`);
    expect(avec(5050)).toBe(`${fr(5000)} kWh/an · estimation · simulation : ${fr(5050)} kWh/an (écart − 1 %)`);
  });
});

// Lot 69 (P08-1) — la conception servie (source « standard_ville ») est estimée plein sud : une pose Est-Ouest à la même
// puissance ne reprend ni sa production ni ses économies ; l'écran dit que la pose n'est pas simulée.
describe('P08-1 — la production d’une conception plein sud n’est pas celle d’une pose Est-Ouest', () => {
  const conception = (source: string) => ({ kwc: { valeur: 5.76, etat: 'servi' }, production_annuelle_kwh: { valeur: 8919, etat: 'servi', source },
    economie_annee1_mad: { valeur: 12599, etat: 'servi', option: 'sans_batterie' }, plan_conception: { inclinaison_deg: 20, azimut_deg: 180 } });
  const ecran = (famille: 'south' | 'eastwest', source = 'standard_ville') => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    vi.useFakeTimers(); // inclinaison verrouillée : l’affinage PVGIS débattu ne part jamais
    const doc = (g.document = new JSDOM('<!doctype html><body><dd id="rp9-reco-kwc"></dd><dd id="rp9-reco-prod"></dd><dl><div><dd id="rp9-reco-savings"></dd></div></dl><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document);
    try {
      const { ctx, deps } = montagePlat(rectRing(12, 9), { chiffrage: conception(source), jugerLaPose: productionHorsPose, rendementPvgis: null }, 8);
      Object.assign(ctx.sel, { family: famille, tilt: famille === 'eastwest' ? 10 : 20 }); // 20° plein sud : le plan servi de la conception
      ['family', 'tilt'].forEach((k) => ctx.pinned.add(k as never));
      createOptimizer(ctx, { ...deps, monthlyBill: () => 800 } as never).liveResolveFlat();
      const texte = (id: string) => doc.getElementById(id)?.textContent ?? '';
      return { kwc: texte('rp9-reco-kwc'), prod: texte('rp9-reco-prod'), eco: texte('rp9-reco-savings') };
    } finally { vi.useRealTimers(); g.document = avant; }
  };

  it('plein sud : les chiffres servis, comme avant', () => {
    expect(ecran('south')).toEqual({ kwc: '5,76 kWc', prod: `${fr(8919)} kWh/an · estimation`, eco: `${fmtMad(12599)}/an` });
  });
  it('Est-Ouest à la même puissance : ni la production ni les MAD de la conception, la raison et le geste dits', () => {
    const vu = ecran('eastwest');
    expect(vu.kwc).toBe('5,76 kWc');
    expect(vu.prod).not.toContain(fr(8919));
    expect(vu.prod).toContain('plein sud');
    expect(vu.prod).toContain('votre pose Est-Ouest 10°');
    expect(vu.prod).toContain('lancez la simulation');
    expect(vu.eco).toBe('économie non calculée pour votre pose Est-Ouest 10°');
  });
  it('conception calculée sur la pose enregistrée : ses chiffres restent, Est-Ouest compris', () => {
    expect(ecran('eastwest', 'calepinage_enregistre').prod).toBe(`${fr(8919)} kWh/an · estimation`);
  });
});

describe('P08-1 — les autres écarts de pose : inclinaison seule, pan de toit à l’est, une zone parmi plusieurs', () => {
  const conception = (inclinaison: number) => ({ kwc: { valeur: 5.76, etat: 'servi' }, production_annuelle_kwh: { valeur: 8919, etat: 'servi', source: 'standard_ville' },
    economie_annee1_mad: { valeur: 12599, etat: 'servi', option: 'sans_batterie' }, plan_conception: { inclinaison_deg: inclinaison, azimut_deg: 180 } });
  const jouer = (inclinaison: number, preparer: (ctx: Ctx, o: ReturnType<typeof createOptimizer>) => void) => {
    const g = globalThis as { document?: unknown };
    const avant = g.document;
    vi.useFakeTimers();
    const doc = (g.document = new JSDOM('<!doctype html><body><dd id="rp9-reco-kwc"></dd><dd id="rp9-reco-prod"></dd><dl><div><dd id="rp9-reco-savings"></dd></div></dl><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document);
    try {
      const { ctx, deps } = montagePlat(rectRing(12, 9), { chiffrage: conception(inclinaison), jugerLaPose: productionHorsPose, rendementPvgis: null }, 8);
      Object.assign(ctx.sel, { family: 'south', tilt: 10 });
      ['family', 'tilt'].forEach((k) => ctx.pinned.add(k as never));
      preparer(ctx, createOptimizer(ctx, { ...deps, monthlyBill: () => 800 } as never));
      const texte = (id: string) => doc.getElementById(id)?.textContent ?? '';
      const relu = ctx.opts.chiffrage;
      return { prod: texte('rp9-reco-prod'), eco: texte('rp9-reco-savings'), total: texteTotalProduction(30000, 5.76, true, relu), servie: productionServie(relu, 5.76) };
    } finally { vi.useRealTimers(); g.document = avant; }
  };

  it('même pose que la conception (10° plein sud) : le même chiffre qu’avant, sans phrase', () => {
    const vu = jouer(10, (_ctx, o) => o.liveResolveFlat());
    expect(vu).toEqual({ prod: `${fr(8919)} kWh/an · estimation`, eco: `${fmtMad(12599)}/an`, total: `${fr(8919)} kWh/an · estimation`, servie: 8919 });
  });
  it('inclinaison seule (10° posés, conception à 30°) : ni kWh ni MAD', () => {
    const vu = jouer(30, (_ctx, o) => o.liveResolveFlat());
    expect(vu.servie).toBeNull();
    expect(vu.prod).toContain('plein sud (inclinaison 30°) ; votre pose plein sud 10° n’est pas encore simulée');
    expect(vu.total).not.toContain(fr(8919));
    expect(vu.eco).toBe('économie non calculée pour votre pose plein sud 10°');
  });
  it('toit en pente, pan orienté est à 25° : le chiffre plein sud n’est pas le sien', () => {
    const vu = jouer(30, (ctx, o) => {
      Object.assign(ctx, { roofType: 'pitched', pitchDeg: 25, facingAzimuthDeg: 90 });
      (o as unknown as { majChiffrage: (bloc: unknown) => void }).majChiffrage(conception(30)); // le type Optimizer ne la déclare pas
    });
    expect(vu.servie).toBeNull();
    expect(vu.total).toContain('votre pose orientée est 25°');
  });
  it('plusieurs zones dont une Est-Ouest : le Total n’additionne pas un chiffre plein sud pour elle', () => {
    const vu = jouer(10, (ctx, o) => {
      ctx.areas.push({ id: 'z2', geometrieEnregistree: { family: 'eastwest', tiltDeg: 10, azimuthDeg: 90, flush: false, count: 6 } } as never);
      o.liveResolveFlat();
    });
    expect(vu.servie).toBeNull();
    expect(vu.total).not.toContain(fr(8919));
    expect(vu.total).toContain('votre pose Est-Ouest 10°');
  });
});

describe('P08-1 — « Affiner ma consommation » : ni kWh, ni MAD, ni taux pour une pose qui n’est pas celle de la conception', () => {
  const conception = { kwc: { valeur: 5.76, etat: 'servi' }, production_annuelle_kwh: { valeur: 8919, etat: 'servi', source: 'standard_ville' },
    economie_annee1_mad: { valeur: 12599, etat: 'servi', option: 'sans_batterie' }, plan_conception: { inclinaison_deg: 20, azimut_deg: 180 } };
  const jour = Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 18 ? 2.4 : 0));
  const rendre = (pose: Record<string, unknown>) => {
    const g = globalThis as { document?: unknown };
    const avant = g.document;
    const doc = (g.document = new JSDOM(`<!doctype html><body>${CONS_WINDOW_HTML}</body>`).window.document);
    try {
      const ctx = { opts: {}, consMode: true, consCurve: new Array(24).fill(0), consAppliances: [], consCharges: [], consSeasonal: false,
        prodPanels: 8, prodMonth: 5, prodSpecificDate: null, shadeAnnualFactor: 1, horizonAnnualFactor: 1, neededAuto: false, neededPanels: 8,
        centroidLat: 33.5, areas: [{ id: 'A' }], activeAreaId: 'A', closed: true, roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, ...pose,
        prodScaled: { annualKwh: 8919, monthlyKwh: new Array(12).fill(743), dailyKwhByMonth: new Array(12).fill(24), typicalDayByMonth: new Array(12).fill(jour) },
      } as unknown as Ctx;
      ctx.opts.chiffrage = chiffrageDeLaPose({ brut: conception, horsLigne: '' }, null, true, (c) => productionHorsPose({ chiffrage: c, plans: plansPoses(ctx) }));
      economieAffichee(ctx, 'total', '', 5.76); // MAJEUR1b — dans l'ERP la synthèse lit l'économie SERVIE, au kWc du Total
      const $ = (id: string) => doc.getElementById(id) as never;
      createConsumption(ctx, { consWindowEl: $('rp9-cons-window'), consSelfEl: $('rp9-cons-self'), consSavingsEl: $('rp9-cons-savings'),
        consBattEl: $('rp9-cons-batt'), consPaybackEl: $('rp9-cons-payback'), consMonthlyChartEl: $('rp9-cons-month-chart'), consGraphEl: $('rp9-cons-graph') } as unknown as ConsumptionDom,
      { renderActive: () => {}, clampNeeded: (n) => n, monthlyBill: () => 1500, fmt1: (n) => n.toFixed(1) }).renderConsumption();
      const el = (id: string) => doc.getElementById(id)!;
      return { self: el('rp9-cons-self').textContent, eco: el('rp9-cons-savings').textContent, batt: el('rp9-cons-batt').textContent,
        ligne: el('rp9-cons-payback').hidden ? '' : el('rp9-cons-payback').textContent, mois: el('rp9-cons-month-chart').innerHTML,
        aire: el('rp9-cons-graph').querySelectorAll('path').length };
    } finally { g.document = avant; }
  };
  const plat = (family: string, tiltDeg: number) => ({ liveResult: { winner: { family, tiltDeg, placedCount: 8, orientation: 'portrait' } } });
  const attendreRien = (vu: ReturnType<typeof rendre>, pose: string) => {
    expect(vu).toMatchObject({ self: '—', eco: '—', batt: '—', mois: '', aire: 0 });
    expect(vu.ligne).toContain(`votre pose ${pose} n’est pas encore simulée, lancez la simulation`);
    expect(vu.ligne).not.toMatch(/kWh|MAD|%/);
  };

  it('plein sud à l’inclinaison de la conception : autoconsommation, économies et production dessinée, comme avant', () => {
    const vu = rendre(plat('south', 20));
    expect(vu.self).toMatch(/\d.*kWh\/j/);
    expect(vu.eco).toMatch(/\d.*MAD/);
    expect(vu.mois).toContain('kWh autoconsommés');
    expect(vu.aire).toBeGreaterThan(0);
  });
  it('Est-Ouest 10° : rien de la production de la conception, la raison et le geste dits', () => {
    attendreRien(rendre(plat('eastwest', 10)), 'Est-Ouest 10°');
  });
  it('pan de toit à 25°, azimut 240° : pareil', () => {
    const vu = rendre({ roofType: 'pitched', pitchDeg: 25, facingAzimuthDeg: 240 });
    attendreRien(vu, vu.ligne!.split('votre pose ')[1]?.split(' n’est')[0] ?? '?');
    expect(vu.ligne).toContain('25°');
  });
});

describe('lot 90 (B9) — l’aide de pluriel unique du calepinage', () => {
  it('singulier en dessous de 2, chaque mot accordé, forme irrégulière donnée, nombre à la française', () => {
    expect([compte(0, 'module'), compte(1, 'module'), compte(24, 'module sélectionné')])
      .toEqual(['0 module', '1 module', '24 modules sélectionnés']);
    expect([compte(1, 'panneau retiré'), compte(3, 'panneau retiré')]).toEqual(['1 panneau retiré', '3 panneaux retirés']);
    expect([accord(1, 'obstacle repose', 'obstacles reposent'), accord(2, 'obstacle repose', 'obstacles reposent')])
      .toEqual(['obstacle repose', 'obstacles reposent']);
    expect(accord(1.4, 'heure')).toBe('heure');
    expect(compte(1200, 'panneau').replace(/\s/g, ' ')).toBe('1 200 panneaux');
  });
});
