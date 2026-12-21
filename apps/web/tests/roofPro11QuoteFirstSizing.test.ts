// @vitest-environment jsdom
// ORDRE FONDATEUR (2026-08-18) — « la logique du calepinage 3D ne part JAMAIS du prix,
// toujours du nombre de panneaux du DEVIS, et n'utilise QUE les composants du devis ». Ce
// test couvre le correctif de `consumption.ts` (`applyConsumptionToSizing`) : une CIBLE déjà
// FIGÉE en amont (devis vendu / verrou manuel — `ctx.neededAuto === false` sans que ce
// module l'ait posé lui-même) ne doit JAMAIS être écrasée par un besoin recalculé depuis la
// facture ou les appareils du panneau « Affiner ma consommation ». Le tunnel public SANS
// devis (mode auto) reste, lui, RÉVERSIBLE (W83) : ajouter/retirer un appareil doit toujours
// faire grandir/rétrécir le besoin.
import { describe, expect, it, vi } from 'vitest';
import { createConsumption, type ConsumptionDom, type ConsumptionDeps } from '../src/scripts/roofPro11/consumption';
import { type Ctx } from '../src/scripts/roofPro11/context';
import { emptyCurve } from '../src/lib/applianceConsumption';
import { billToAnnualKwh } from '../src/lib/estimatorBrainV2';
// ACAL311 — la consommation PROPOSÉE par le serveur (voir le bloc en fin de fichier).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach } from 'vitest';
vi.mock('../src/scripts/roofPro11/hydratation', async (importOriginal) => {
  const reel = await importOriginal<typeof import('../src/scripts/roofPro11/hydratation')>();
  // Espion qui DÉLÈGUE à la vraie fonction : aucune application simulée.
  return { ...reel, appliquerHydratationAuCtx: vi.fn(reel.appliquerHydratationAuCtx) };
});
import { type PropositionConsommation } from '../src/scripts/roofPro11/consumption';
import { appliquerHydratationAuCtx } from '../src/scripts/roofPro11/hydratation';
import { lireCouchesDocument, deserializeConsumptionFromLayout } from '../src/scripts/roofPro11/prefill';
import { ctxAtelierNeuf, enregistrerAtelier } from '../src/scripts/roofPro11/harnaisDocument';
import { racineDepot } from '../src/scripts/roofPro11/harnaisAtelier';
import { CONS_WINDOW_HTML } from '../src/scripts/roofPro11/consumptionMarkup'; // ERR-ACAL311-PANNEAU-ABSENT-ERP
import { createLayoutEditor } from '../src/scripts/roofPro11/layoutEditor'; // Lot 69 (R3)
import { carteEditeurFactice, depsEditeur } from '../src/scripts/roofPro11/harnaisAtelier'; // Lot 69 (R3)
import { createLayoutState } from '../src/lib/layoutVariability'; // Lot 69 (R3)

/** DOM minimal : consumption.ts garde chaque accès DOM derrière `if (el)` / `?.`, donc
 *  `null` partout est un état légitime (panneau jamais ouvert dans ces tests). */
function emptyDom(): ConsumptionDom {
  return {
    consWindowEl: null,
    consToggleEl: null,
    consPanelEl: null,
    consTotalEl: null,
    consSelfEl: null,
    consSavingsEl: null,
    consBattEl: null,
    consGraphEl: null,
    consInputsEl: null,
    consRecalEl: null,
    consResetEl: null,
    consPaybackEl: null,
    consSeasonalToggleEl: null,
    consSeasonalControlsEl: null,
    consSummerFactorEl: null,
    consWinterFactorEl: null,
    consMonthlyChartEl: null,
    applKindEl: null,
    applAddEl: null,
    applAcEl: null,
    acBtuEl: null,
    acEerEl: null,
    acHoursEl: null,
    acWattsEl: null,
    applEvEl: null,
    evKwEl: null,
    evHoursEl: null,
    evKmEl: null,
    applNoteEl: null,
    applListEl: null,
  };
}

/** Plafond « panneaux nécessaires » identique à celui de l'optimiseur (1..400, arrondi) —
 *  dupliqué ici pour ne dépendre que de la surface publique de `consumption.ts`. */
const clampNeeded = (n: number): number => Math.max(1, Math.min(400, Math.round(n)));

function makeCtx(overrides: Partial<Ctx> = {}): Ctx {
  return {
    centroidLat: 33.57,
    neededPanels: 0,
    neededAuto: true,
    consMode: false,
    consCurve: emptyCurve(),
    consHandEdited: false,
    consAppliances: [],
    consDailyTarget: 0,
    consApplCounter: 0,
    consSeasonal: false,
    consSummerFactor: 1,
    consWinterFactor: 1,
    prodMonth: 0,
    prodPanels: 0,
    prodScaled: null,
    prodSpecificDate: null,
    ...overrides,
  } as unknown as Ctx;
}

function makeDeps(monthlyBillMad: number, renderActive = vi.fn()): ConsumptionDeps {
  return {
    renderActive,
    clampNeeded,
    monthlyBill: () => monthlyBillMad,
    fmt1: (n: number) => n.toFixed(1),
  };
}

describe('Ordre fondateur — le calepinage part du devis, jamais de la facture', () => {
  it('une cible VENDUE (devis, neededAuto=false) survit à un besoin conso/facture plus grand', () => {
    // Devis vendu : 8 panneaux imposés (PV19 hydrateFromDevis aurait déjà posé ceci).
    const ctx = makeCtx({ neededPanels: 8, neededAuto: false });
    const renderActive = vi.fn();
    // Facture/appareils qui, seuls, dimensionneraient largement AU-DESSUS de 8 panneaux.
    const deps = makeDeps(3000, renderActive);
    const cons = createConsumption(ctx, emptyDom(), deps);

    cons.applyConsumptionToSizing(15000); // conso annuelle énorme → consNeeded ≫ 8

    expect(ctx.neededPanels).toBe(8); // la cible du devis n'a PAS bougé
    expect(ctx.neededAuto).toBe(false); // toujours figée par le devis
    expect(renderActive).not.toHaveBeenCalled(); // aucun re-rendu déclenché par la conso
  });

  it('un verrou manuel (neededAuto=false posé par l\'utilisateur) est protégé de la même façon', () => {
    const ctx = makeCtx({ neededPanels: 12, neededAuto: false });
    const renderActive = vi.fn();
    const cons = createConsumption(ctx, emptyDom(), makeDeps(5000, renderActive));

    cons.applyConsumptionToSizing(20000);

    expect(ctx.neededPanels).toBe(12);
    expect(renderActive).not.toHaveBeenCalled();
  });

  it('sans devis (tunnel public, neededAuto=true) le dimensionnement reste RÉVERSIBLE (W83)', () => {
    const ctx = makeCtx({ neededPanels: 0, neededAuto: true });
    const renderActive = vi.fn();
    const deps = makeDeps(600, renderActive);
    const cons = createConsumption(ctx, emptyDom(), deps);

    // Un appareil « en plus » fait grandir le besoin.
    // PERTES 20 % (18/08) : le besoin est `max(besoin facture, besoin conso)`.
    // Avec le productible ramené à la base 20 % (≈ 1 488 au lieu de 1 600
    // kWh/kWc/an), il faut ~7 % de panneaux EN PLUS pour la même énergie : le
    // socle dicté par la facture (600 MAD/mois ≈ 5 200 kWh/an) rejoignait
    // l'ancien couple 6 000/3 000 kWh, qui retombait alors sur le même nombre
    // de panneaux des deux côtés — le test ne testait plus rien. On écarte donc
    // les deux consommations BIEN au-dessus de ce socle : l'intention (retirer
    // un appareil RÉTRÉCIT le système) redevient la seule chose mesurée.
    cons.applyConsumptionToSizing(12000);
    const withAppliance = ctx.neededPanels;
    expect(withAppliance).toBeGreaterThan(0);
    expect(ctx.neededAuto).toBe(false); // NOUS avons posé le latch (consOwnsLock)
    expect(renderActive).toHaveBeenCalledTimes(1);

    // Le retirer fait RÉTRÉCIR le besoin — la réversibilité W83 doit survivre au correctif.
    cons.applyConsumptionToSizing(7000);
    expect(ctx.neededPanels).toBeLessThan(withAppliance);
    expect(renderActive).toHaveBeenCalledTimes(2);
  });

  it('après un devis, une facture plus GRANDE ne fait pas non plus déborder la cible', () => {
    const ctx = makeCtx({ neededPanels: 5, neededAuto: false });
    const renderActive = vi.fn();
    const cons = createConsumption(ctx, emptyDom(), makeDeps(9000, renderActive));

    // annualConsKwh omis → passe par annualSummary() (courbe vide ici, donc 0) : la garde
    // doit de toute façon couper AVANT tout calcul dès que neededAuto est false et pas nôtre.
    cons.applyConsumptionToSizing();

    expect(ctx.neededPanels).toBe(5);
    expect(renderActive).not.toHaveBeenCalled();
  });
});

// ACAL1913 — en mode calepinage le champ facture n'existe pas (monthlyBill() = 0) : la courbe du
// panneau « Affiner ma consommation » part de la facture mensuelle du LEAD servie à l'atelier,
// jamais de « 0,0 kWh » ; le dimensionnement, lui, ne change pas.
describe('ACAL1913 — la consommation du jour part de la facture du lead', () => {
  const FACTURE_LEAD_MAD = 900;
  const jourAttendu = billToAnnualKwh(FACTURE_LEAD_MAD) / 365;
  const total = (c: number[]) => c.reduce((a, b) => a + b, 0);

  it('sans facture saisie, la courbe porte la facture du lead ; une charge ajoutée s’y ajoute', () => {
    const ctx = makeCtx({ opts: { factureMensuelleMad: FACTURE_LEAD_MAD } as never });
    const cons = createConsumption(ctx, emptyDom(), makeDeps(0));
    cons.rebuildConsCurve();
    expect(total(ctx.consCurve)).toBeCloseTo(jourAttendu, 3);
    expect(jourAttendu).toBeGreaterThan(5);
    ctx.consAppliances = [{ kind: 'ev', label: 'Voiture', dailyKwh: 6, startHour: 22, endHour: 6, billing: 'onTop' }] as never;
    cons.rebuildConsCurve();
    expect(total(ctx.consCurve)).toBeCloseTo(jourAttendu + 6, 3);
  });

  it('sans facture du lead ni saisie, rien n’est inventé (0) ; la facture saisie PRIME', () => {
    const vide = makeCtx({ opts: {} as never });
    createConsumption(vide, emptyDom(), makeDeps(0)).rebuildConsCurve();
    expect(total(vide.consCurve)).toBe(0);
    const saisie = makeCtx({ opts: { factureMensuelleMad: FACTURE_LEAD_MAD } as never });
    createConsumption(saisie, emptyDom(), makeDeps(1800)).rebuildConsCurve();
    expect(total(saisie.consCurve)).toBeCloseTo(billToAnnualKwh(1800) / 365, 3);
  });

  it('le repli d’affichage ne dimensionne rien : la facture du lead seule ne change pas le besoin', () => {
    const ctx = makeCtx({ opts: { factureMensuelleMad: FACTURE_LEAD_MAD } as never, neededPanels: 0 });
    const renderActive = vi.fn();
    const cons = createConsumption(ctx, emptyDom(), makeDeps(0, renderActive));
    cons.rebuildConsCurve();
    cons.applyConsumptionToSizing(total(ctx.consCurve) * 365);
    expect(ctx.neededPanels).toBe(0);
    expect(renderActive).not.toHaveBeenCalled();
  });
});

/* ============================================================================
   ACAL311 — « Affiner ma consommation » : les kWh viennent du SERVEUR (barème société).
   ----------------------------------------------------------------------------
   La facture, « Reprendre du lead », le CSV et le Ramadan appellent l'option injectée
   `proposerConsommation(corps)` (patron de `rendementPvgis`). La réponse — l'`exemple` du
   contrat `calepinage_consommation_proposee.json`, lu dans le dépôt — est posée dans le ctx
   par `appliquerHydratationAuCtx` (la MÊME fonction qu'à l'hydratation, jamais une seconde
   écriture) et le sérialiseur câblé réémet `consumption` tel quel (source.bareme='societe',
   saisi_le relu). Sans serveur (`null`) : « estimation (barème indicatif) », aucun bareme.
   ========================================================================== */
type Contrat = Record<string, unknown>;
const CONTRAT = JSON.parse(readFileSync(join(
  racineDepot(), 'backend', 'django_core', 'apps', 'calepinage', 'contract_samples',
  'calepinage_consommation_proposee.json',
), 'utf8')) as Contrat;
const reponse = (cle: string) => JSON.parse(JSON.stringify(CONTRAT[cle])) as PropositionConsommation;

function monter(proposer: unknown) {
  document.body.innerHTML = `<input id="bill" /><span id="kwh"></span><div id="panel"></div>`;
  const billEl = document.getElementById('bill') as HTMLInputElement;
  const dom = new Proxy({
    consPanelEl: document.getElementById('panel'), billEl, billKwhEl: document.getElementById('kwh'),
  } as Partial<ConsumptionDom>, { get: (t, k) => (t as Record<string | symbol, unknown>)[k] ?? null }) as ConsumptionDom;
  const ctx = { ...ctxAtelierNeuf(), opts: { proposerConsommation: proposer } } as unknown as Ctx;
  const conso = createConsumption(ctx, dom, {
    renderActive: () => undefined, clampNeeded: (n) => n,
    monthlyBill: () => Number(billEl.value) || 0, fmt1: (n) => String(n),
  });
  conso.wire();
  return { ctx, conso, billEl, panel: dom.consPanelEl as HTMLElement };
}

const attendre = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => { vi.mocked(appliquerHydratationAuCtx).mockClear(); });
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('ACAL311 — la consommation proposée par le serveur', () => {
  it('la facture appelle proposerConsommation et applique consumption au ctx par appliquerHydratationAuCtx', async () => {
    vi.useFakeTimers();
    const servie = reponse('exemple_factures');
    const proposer = vi.fn(async () => servie);
    const { ctx, conso, billEl, panel } = monter(proposer);
    (panel.querySelector('[data-cons-classe]') as HTMLSelectElement).value = 'residentiel';
    billEl.value = '850';
    billEl.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(700);

    expect(proposer).toHaveBeenCalledWith({ source: 'factures', factures: { hiver_mad: 850, classe: 'residentiel' } });
    // UNE écriture du ctx : celle de l'hydratation, avec la provenance servie.
    expect(appliquerHydratationAuCtx).toHaveBeenCalledTimes(1);
    const [cible, h] = vi.mocked(appliquerHydratationAuCtx).mock.calls[0];
    expect(cible).toBe(ctx);
    expect(h.consSource).toEqual((servie.consumption as { source: unknown }).source);
    expect(ctx.consCurve).toEqual((servie.consumption as { courbe24: number[] }).courbe24);
    // Les kWh affichés et sérialisés sont ceux du serveur, jamais billToAnnualKwh.
    expect(conso.kwhServi()).toBe(servie.kwh_annuel);
    expect(panel.querySelector('[data-cons-bareme]')?.getAttribute('data-bareme')).toBe('societe');

    // Le document enregistré porte la consumption servie telle quelle…
    const doc1 = enregistrerAtelier(ctx);
    const servi = servie.consumption as Record<string, unknown>;
    expect(doc1.consumption?.source).toEqual(servi.source);
    expect(doc1.consumption?.courbe24).toEqual(servi.courbe24);
    expect(doc1.consumption?.saisons).toEqual(servi.saisons);
    expect(doc1.consumption?.methode).toBe(servi.methode);
    // … et rouvrir puis enregistrer sans geste la réémet octet pour octet (critère A).
    const ctx2 = { ...ctxAtelierNeuf() } as unknown as Ctx;
    const relu = JSON.parse(JSON.stringify(doc1));
    appliquerHydratationAuCtx(ctx2, { ...deserializeConsumptionFromLayout(relu), ...lireCouchesDocument(relu) });
    expect(JSON.stringify(enregistrerAtelier(ctx2).consumption)).toBe(JSON.stringify(doc1.consumption));
  });

  it('ACAL837 — Mes factures : 3 mois saisis postent le corps du contrat et dessinent 12 barres dont 9 estimées', async () => {
    vi.useFakeTimers();
    const proposer = vi.fn(async () => reponse('exemple_factures_mois'));
    const { panel } = monter(proposer);
    const saisir = (mois: number, valeur: string) => {
      const champ = panel.querySelector(`[data-cons-mois-ligne="${mois}"] [data-cons-mois-valeur]`) as HTMLInputElement;
      champ.value = valeur;
      champ.dispatchEvent(new Event('input', { bubbles: true }));
    };
    saisir(1, '300'); saisir(7, '500'); saisir(10, '400');
    await vi.advanceTimersByTimeAsync(700);
    expect(proposer).toHaveBeenCalledTimes(1);
    expect(proposer).toHaveBeenLastCalledWith(CONTRAT.corps_factures_mois);
    expect(panel.querySelectorAll('[data-cons-mois-barre]')).toHaveLength(12);
    expect(panel.querySelectorAll('[data-source="estime"]')).toHaveLength(9);
  });

  it('« Reprendre du lead », le CSV et le Ramadan postent les corps du contrat', async () => {
    const proposer = vi.fn(async (corps: { source: string; ramadan?: unknown }) =>
      reponse(corps.ramadan ? 'exemple_ramadan' : corps.source === 'csv' ? 'exemple_csv_15_min' : 'exemple'));
    const { ctx, panel } = monter(proposer);
    (panel.querySelector('[data-cons-action="lead"]') as HTMLButtonElement).click();
    await attendre();
    expect(proposer).toHaveBeenLastCalledWith(CONTRAT.corps_lead);
    expect(ctx.consSource?.bareme).toBe('societe');

    const jour = panel.querySelector('[data-cons-ramadan-jour]') as HTMLInputElement;
    jour.value = '2027-02-20';
    const ramadan = panel.querySelector('[data-cons-ramadan]') as HTMLInputElement;
    ramadan.checked = true;
    ramadan.dispatchEvent(new Event('change'));
    await attendre();
    expect(proposer).toHaveBeenLastCalledWith({ source: 'lead', ramadan: { actif: true, jour: '2027-02-20' } });
    expect(ctx.consHandEdited).toBe(true); // methode « courbe » servie

    ramadan.checked = false;
    const csv = panel.querySelector('[data-cons-csv]') as HTMLInputElement;
    const contenu = 'horodatage;kwh\n2026-01-01T00:00:00+01:00;0.12\n';
    Object.defineProperty(csv, 'files', { value: [new File([contenu], 'releve.csv')] });
    csv.dispatchEvent(new Event('change'));
    await attendre(); await attendre();
    expect(proposer).toHaveBeenLastCalledWith({ source: 'csv', csv: { contenu } });
    expect(enregistrerAtelier(ctx).consumption?.source.origine).toBe('csv');
  });

  it('un refus est affiché SOUS le champ qu’il nomme (refus décodé par la page hôte)', async () => {
    const motif = (CONTRAT.refus_400_csv as Record<string, string>)['csv.colonne'];
    const proposer = vi.fn(async () => { throw { message: motif, champs: CONTRAT.refus_400_csv }; });
    const { ctx, panel } = monter(proposer);
    const csv = panel.querySelector('[data-cons-csv]') as HTMLInputElement;
    Object.defineProperty(csv, 'files', { value: [new File(['x'], 'r.csv')] });
    csv.dispatchEvent(new Event('change'));
    await attendre(); await attendre();
    const sous = panel.querySelector('[data-refus-champ="csv"]') as HTMLElement;
    expect(sous.hidden).toBe(false);
    expect(sous.textContent).toBe(motif);
    expect(appliquerHydratationAuCtx).not.toHaveBeenCalled();
    expect(ctx.consSource ?? null).toBeNull();
  });

  it('sans option, repli estimation sans source.bareme', async () => {
    vi.useFakeTimers();
    const { ctx, conso, billEl, panel } = monter(null);
    expect(panel.querySelector('[data-cons-proposer]')).toBeNull(); // aucune commande serveur
    expect(panel.querySelector('[data-cons-bareme]')?.textContent).toBe('estimation (barème indicatif)');
    billEl.value = '850';
    billEl.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(700);
    expect(appliquerHydratationAuCtx).not.toHaveBeenCalled();
    expect(conso.kwhServi()).toBeNull();
    ctx.consDailyTarget = 10; // une facture saisie : le bloc est émis, signé par l'atelier
    const source = enregistrerAtelier(ctx).consumption?.source as Record<string, unknown>;
    expect(source.origine).toBe('atelier');
    expect('bareme' in source).toBe(false);
  });

  it('pages publiques (option absente) : le panneau ne change pas', () => {
    const { panel } = monter(undefined);
    expect(panel.innerHTML).toBe('');
  });
});

/* ERR-ACAL311-PANNEAU-ABSENT-ERP — le balisage PARTAGÉ (`consumptionMarkup.ts`, rendu par la
   preview publique ET par l'atelier ERP) porte bien `#rp9-cons-panel` : `monterProposition`
   y monte « Reprendre du lead » et le clic appelle l'option injectée. */
describe('ERR-ACAL311-PANNEAU-ABSENT-ERP — balisage partagé du panneau', () => {
  function monterPartage(proposer: unknown) {
    document.body.innerHTML = `<input id="rp9-bill" /><span id="rp9-bill-kwh"></span>${CONS_WINDOW_HTML}`;
    const $ = (id: string) => document.getElementById(id);
    const dom = new Proxy({
      consWindowEl: $('rp9-cons-window'), consPanelEl: $('rp9-cons-panel'), consToggleEl: $('rp9-cons-toggle'),
      billEl: $('rp9-bill'), billKwhEl: $('rp9-bill-kwh'),
    } as Partial<ConsumptionDom>, { get: (t, k) => (t as Record<string | symbol, unknown>)[k] ?? null }) as ConsumptionDom;
    const ctx = { ...ctxAtelierNeuf(), opts: { proposerConsommation: proposer } } as unknown as Ctx;
    createConsumption(ctx, dom, {
      renderActive: () => undefined, clampNeeded: (n) => n, monthlyBill: () => 0, fmt1: (n) => String(n),
    }).wire();
    return { ctx, panel: dom.consPanelEl as HTMLElement };
  }

  it('« Affiner ma consommation » + « Reprendre du lead » montés ; le clic appelle proposerConsommation', async () => {
    const proposer = vi.fn(async () => reponse('exemple'));
    const { ctx, panel } = monterPartage(proposer);
    expect(panel).not.toBeNull();
    expect(document.getElementById('rp9-cons-window')?.textContent).toContain('Affiner ma consommation');
    const bouton = panel.querySelector('[data-cons-action="lead"]') as HTMLButtonElement;
    expect(bouton.textContent).toBe('Reprendre du lead');
    bouton.click();
    await attendre();
    expect(proposer).toHaveBeenCalledWith(CONTRAT.corps_lead);
    expect(ctx.consSource?.bareme).toBe('societe');
  });

  it('mode lead (`proposerConsommation: null`) : « estimation (barème indicatif) », aucune commande', () => {
    const { panel } = monterPartage(null);
    expect(panel.querySelector('[data-cons-bareme]')?.textContent).toBe('estimation (barème indicatif)');
    expect(panel.querySelector('[data-cons-proposer]')).toBeNull();
  });
});

/* ============================================================================
   R56 n° 3 — UN MOIS de factures ne redimensionne JAMAIS en silence une pose déjà faite.
   ----------------------------------------------------------------------------
   Constat (rejeu R56) : une pose de 30 panneaux ENREGISTRÉE, rouverte en besoin AUTO
   (`neededAuto === true` ne veut dire que « aucune cible tapée »), était ramenée à 5 par la
   seule saisie d'un mois de facture, et un brouillon partait. Règle : tant que la pose est
   celle que l'atelier a proposée (rien d'enregistré), le besoin se recalcule (W83) ; dès que
   le document porte la pose du pan actif, la consommation PROPOSE (« … — Ajuster la pose ») et ne
   change rien tant que l'utilisateur ne clique pas.
   ========================================================================== */
describe('R56 n° 3 — la pose déjà faite est proposée, jamais écrasée', () => {
  const posee = (n: number) => ({ zones: [{ id: 'area-1', neededPanels: n, geometry: { count: n, panels: [] } }] });
  function panneau(ctxSurcharge: Partial<Ctx>) {
    document.body.innerHTML = '<div id="panel"></div>';
    const ctx = makeCtx({ activeAreaId: 'area-1', ...ctxSurcharge } as Partial<Ctx>);
    const renderActive = vi.fn();
    const dom = new Proxy({ consPanelEl: document.getElementById('panel') } as Partial<ConsumptionDom>,
      { get: (t, k) => (t as Record<string | symbol, unknown>)[k] ?? null }) as ConsumptionDom;
    const cons = createConsumption(ctx, dom, makeDeps(0, renderActive));
    return { ctx, cons, renderActive, panel: dom.consPanelEl as HTMLElement };
  }

  it('pose enregistrée à 30 (besoin auto relu) : un mois saisi ne change rien et PROPOSE', () => {
    const { ctx, cons, renderActive, panel } = panneau({ neededPanels: 30, prodPanels: 30, neededAuto: true, documentRelu: posee(30) });
    cons.applyConsumptionToSizing(4944); // un seul mois de facture recopié sur 12 : ~5 panneaux
    expect(ctx.neededPanels).toBe(30);
    expect(ctx.neededAuto).toBe(true);
    expect(renderActive).not.toHaveBeenCalled(); // aucun re-rendu, donc aucun brouillon
    const proposition = panel.querySelector('[data-cons-pose-proposee]') as HTMLElement;
    expect(proposition.hidden).toBe(false);
    expect(proposition.textContent).toMatch(/Vos factures correspondent à environ \d+ panneaux ; votre pose de 30 panneaux est conservée/);
    expect(panel.querySelector('[data-cons-pose-appliquer]')!.textContent).toMatch(/^Ajuster la pose à \d+ panneaux$/);
  });

  it('« Ajuster la pose » applique la proposition (un seul rendu) ; avant le clic, rien', () => {
    const { ctx, cons, renderActive, panel } = panneau({ neededPanels: 30, neededAuto: true, documentRelu: posee(30) });
    cons.applyConsumptionToSizing(4944);
    const attendu = Number(/environ (\d+) panneaux/.exec(panel.querySelector('[data-cons-pose-proposee]')!.textContent!)![1]);
    expect(attendu).toBeLessThan(30);
    (panel.querySelector('[data-cons-pose-appliquer]') as HTMLButtonElement).click();
    expect(ctx.neededPanels).toBe(attendu);
    expect(ctx.neededAuto).toBe(false);
    expect(renderActive).toHaveBeenCalledTimes(1);
    expect((panel.querySelector('[data-cons-pose-proposee]') as HTMLElement).hidden).toBe(true);
  });

  it('la phrase cite le nombre POSÉ (prodPanels), pas la cible : toit qui limite la pose, cible 30, posés 24', () => {
    const { cons, panel } = panneau({ neededPanels: 30, prodPanels: 24, neededAuto: true, documentRelu: posee(24) } as Partial<Ctx>);
    cons.applyConsumptionToSizing(4944);
    const phrase = (panel.querySelector('[data-cons-pose-proposee]') as HTMLElement).textContent!;
    expect(phrase).toContain('votre pose de 24 panneaux est conservée');
    expect(phrase).not.toContain('30');
  });

  it('nombre posé inconnu : la phrase ne cite aucun nombre de pose', () => {
    const { cons, panel } = panneau({ neededPanels: 30, prodPanels: 0, neededAuto: true, documentRelu: posee(30) } as Partial<Ctx>);
    cons.applyConsumptionToSizing(4944);
    expect((panel.querySelector('[data-cons-pose-proposee]') as HTMLElement).textContent).toMatch(/; votre pose est conservée\./);
  });

  it('champ facture (garderLaPose) : pose enregistrée gardée, besoin figé, la facture PROPOSE avec la même phrase et le même bouton', () => {
    const { ctx, cons, renderActive, panel } = panneau({ neededPanels: 30, prodPanels: 30, neededAuto: true, documentRelu: posee(30) } as Partial<Ctx>);
    expect(cons.garderLaPose()).toBe(true);
    expect(ctx.neededAuto).toBe(false); // plus rien ne réécrit neededPanels depuis la facture (liveResolveFlat)
    cons.applyConsumptionToSizing(4944);
    expect(ctx.neededPanels).toBe(30);
    expect(renderActive).not.toHaveBeenCalled();
    expect((panel.querySelector('[data-cons-pose-proposee]') as HTMLElement).textContent).toContain('votre pose de 30 panneaux est conservée');
    (panel.querySelector('[data-cons-pose-appliquer]') as HTMLButtonElement).click();
    expect(ctx.neededPanels).toBeLessThan(30);
    expect(cons.garderLaPose()).toBe(false); // « Ajuster » a rendu la main aux factures (W83)
  });

  it('première visite (aucune pose faite) : le champ facture et la grille suivent toujours les factures', () => {
    const { ctx, cons, renderActive, panel } = panneau({ neededPanels: 30, prodPanels: 30, neededAuto: true, documentRelu: { zones: [] } } as Partial<Ctx>);
    expect(cons.garderLaPose()).toBe(false);
    expect(ctx.neededAuto).toBe(true);
    cons.applyConsumptionToSizing(4944);
    expect(ctx.neededPanels).toBeLessThan(30);
    expect(renderActive).toHaveBeenCalledTimes(1);
    expect(panel.querySelector('[data-cons-pose-proposee]')).toBeNull();
  });

  it('multi-pans : un pan quitté dont la pose n’était que PROPOSÉE (géométrie capturée en session) suit les factures, jamais « votre pose »', () => {
    const { ctx, cons, renderActive, panel } = panneau({
      neededPanels: 30, prodPanels: 30, neededAuto: true, documentRelu: null,
      areas: [{ id: 'area-1', geometrieEnregistree: { count: 30, panels: [{}] } }],
    } as unknown as Partial<Ctx>);
    expect(cons.garderLaPose()).toBe(false);
    cons.applyConsumptionToSizing(4944);
    expect(ctx.neededPanels).toBeLessThan(30);
    expect(renderActive).toHaveBeenCalledTimes(1);
    expect(panel.querySelector('[data-cons-pose-proposee]')).toBeNull();
  });

  it('pose tenue dans la session (posée à la main, rien d’enregistré) : proposée, jamais écrasée', () => {
    const { ctx, cons, renderActive, panel } = panneau({
      neededPanels: 30, neededAuto: true, documentRelu: { zones: [] },
      opts: { chiffrage: null }, layoutState: { cells: [], occupied: new Set() },
    } as unknown as Partial<Ctx>);
    cons.applyConsumptionToSizing(4944);
    expect(ctx.neededPanels).toBe(30);
    expect(renderActive).not.toHaveBeenCalled();
    expect((panel.querySelector('[data-cons-pose-proposee]') as HTMLElement).hidden).toBe(false);
  });

  it('une consommation qui redonne la pose retire la proposition', () => {
    const { cons, panel } = panneau({ neededPanels: 30, neededAuto: true, documentRelu: posee(30) });
    cons.applyConsumptionToSizing(4944);
    cons.applyConsumptionToSizing(0);
    expect((panel.querySelector('[data-cons-pose-proposee]') as HTMLElement).hidden).toBe(true);
  });

  it('pose seulement PROPOSÉE par l’atelier (rien d’enregistré) : le besoin se recalcule comme avant (W83)', () => {
    const { ctx, cons, renderActive, panel } = panneau({ neededPanels: 30, neededAuto: true, documentRelu: { zones: [{ id: 'area-1', neededPanels: 0 }] } });
    cons.applyConsumptionToSizing(4944);
    expect(ctx.neededPanels).toBeLessThan(30);
    expect(renderActive).toHaveBeenCalledTimes(1);
    expect(panel.querySelector('[data-cons-pose-proposee]')).toBeNull();
  });

  it('reprise lot 22 — pose gardée sur un pan, puis un second pan SANS pose à cible tapée ou vendue : la cible n’est jamais écrasée', () => {
    const { ctx, cons, renderActive, panel } = panneau({ neededPanels: 30, prodPanels: 30, neededAuto: true, documentRelu: posee(30) } as Partial<Ctx>);
    expect(cons.garderLaPose()).toBe(true); // pan 1 : pose enregistrée, gardée
    // Second pan : aucune pose, une cible imposée (tapée ou vendue) — la garde « cible imposée » doit la protéger.
    Object.assign(ctx, { activeAreaId: 'area-2', neededPanels: 8, neededAuto: false, prodPanels: 0 });
    cons.applyConsumptionToSizing(4944);
    expect(ctx.neededPanels).toBe(8);
    expect(ctx.neededAuto).toBe(false);
    expect(renderActive).not.toHaveBeenCalled();
    // Retour au pan 1 : sa pose reste gardée, la facture ne fait que proposer.
    Object.assign(ctx, { activeAreaId: 'area-1', neededPanels: 30, neededAuto: false, prodPanels: 30 });
    cons.applyConsumptionToSizing(4944);
    expect(ctx.neededPanels).toBe(30);
    expect(renderActive).not.toHaveBeenCalled();
    expect((panel.querySelector('[data-cons-pose-proposee]') as HTMLElement).textContent).toContain('votre pose de 30 panneaux est conservée');
  });

  // Lot 69 (contre-vérification, R3) — le champ facture en mode ERP : sans pose, la facture pilote le besoin ; pose
  // faite, le besoin reste figé ET le recalcul qui suit la saisie (`recalc(false)` : pavage refait, pose re-entrée avec
  // le plan d'avant) ne déplace aucune rangée, même quand le pas du pavage refait a bougé (0 / 1,12 m → pas de 1,0 m).
  it('Lot 69 (R3) : sans pose la facture pilote le besoin ; pose faite, besoin figé et aucune rangée ne bouge', () => {
    const sansPose = panneau({ neededPanels: 30, prodPanels: 30, neededAuto: true, documentRelu: { zones: [] } } as Partial<Ctx>);
    expect(sansPose.cons.garderLaPose()).toBe(false);
    sansPose.cons.applyConsumptionToSizing(4944);
    expect(sansPose.ctx.neededPanels).toBeLessThan(30);
    expect(sansPose.renderActive).toHaveBeenCalledTimes(1);

    const lattice = (pas: number) => Array.from({ length: 12 }, (_, i) => ({ cx: (i % 4) * 1.2, cy: Math.floor(i / 4) * pas }));
    const plan = (pas: number) => ({
      pack: { origin: [-7.6, 33.5] as [number, number], ringENU: [[-40, -40], [40, -40], [40, 40], [-40, 40]], azimuthDeg: 0 },
      grid: { rowWidthM: 1.1, footprintPerPanelM2: 1.1, slopeLenM: 1, panels: lattice(pas) },
      tiltDeg: 0, family: 'S', flush: false,
    });
    const { ctx, cons, renderActive } = panneau({
      neededPanels: 8, prodPanels: 8, neededAuto: true, documentRelu: posee(8),
      layoutMode: true, freeMode: false, freeState: null, closed: true, vertices: [], obstacles: [], areas: [], layoutSel: null,
      layoutPlan: plan(1.12), layoutOptimalCount: 8,
    } as unknown as Partial<Ctx>);
    const st = createLayoutState(plan(1.12).grid.panels, 0);
    st.cells.forEach((c, i) => { if (c.cy < 2) st.occupied.add(i); }); // la pose enregistrée : rangées 0 et 1,12
    ctx.layoutState = st;
    const conteneur = document.body.appendChild(document.createElement('div'));
    const editeur = createLayoutEditor(ctx, depsEditeur(carteEditeurFactice(conteneur, { disable: vi.fn(), enable: vi.fn() })));
    const rangees = () => [...new Set(editeur.occupiedCenters().map((c) => Math.round(c.cy * 100) / 100))].sort((x, y) => x - y);
    expect(rangees()).toEqual([0, 1.12]);

    expect(cons.garderLaPose()).toBe(true); // la saisie de la facture
    cons.applyConsumptionToSizing(4944);
    expect(ctx.neededPanels).toBe(8);
    expect(renderActive).not.toHaveBeenCalled();
    // `recalc(false)` : centres capturés, pavage refait (pas de 1,0 m), pose re-entrée avec le plan d'avant.
    const centres = editeur.occupiedCenters(), planAvant = ctx.layoutPlan!;
    Object.assign(ctx, { layoutPlan: plan(1.0), layoutState: null });
    editeur.reenterCustomLayout(centres, planAvant.pack.origin, planAvant);
    expect(editeur.occupiedCenters()).toHaveLength(8);
    expect(rangees()).toEqual([0, 1.12]);
    expect(ctx.neededPanels).toBe(8);
  });
});

describe('R56 n° 3 — la grille dit que l’année est estimée à partir des mois saisis', () => {
  it('3 mois saisis sur 12 : « Année estimée à partir de 3 mois saisis », sans chiffre inventé', async () => {
    vi.useFakeTimers();
    const { panel } = monter(vi.fn(async () => reponse('exemple_factures_mois')));
    const champ = panel.querySelector('[data-cons-mois-ligne="1"] [data-cons-mois-valeur]') as HTMLInputElement;
    champ.value = '300';
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(700);
    const avis = panel.querySelector('[data-cons-avertissements]')!.textContent!;
    expect(avis).toContain('Année estimée à partir de 3 mois saisis');
    expect(avis).toContain('9 mois estimés par interpolation'); // l'avertissement du serveur reste dit
  });
});

describe('R56 n° 3 — scénario exact : pose de 30, UN mois de facture saisi dans la grille', () => {
  it('la pose reste à 30, aucun re-rendu (donc aucun brouillon), et l’écran dit « 1 mois saisi »', async () => {
    vi.useFakeTimers();
    const unMois = reponse('exemple_factures_mois') as PropositionConsommation;
    unMois.kwh_annuel = 4944; // un seul mois (412 kWh) recopié sur douze : le serveur l'estime
    unMois.mois = Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, facture_mad: null, kwh: 412, source: i === 2 ? 'facture' : 'estime' }));
    document.body.innerHTML = '<input id="bill" /><span id="kwh"></span><div id="fenetre"></div><div id="panel"></div>';
    const billEl = document.getElementById('bill') as HTMLInputElement;
    const dom = new Proxy({ consWindowEl: document.getElementById('fenetre'), consPanelEl: document.getElementById('panel'), billEl, billKwhEl: document.getElementById('kwh') } as Partial<ConsumptionDom>,
      { get: (t, k) => (t as Record<string | symbol, unknown>)[k] ?? null }) as ConsumptionDom;
    const ctx = {
      ...ctxAtelierNeuf(), neededPanels: 30, neededAuto: true, activeAreaId: 'area-1', centroidLat: 33.57, consMode: true, prodPanels: 30,
      prodScaled: { typicalDayByMonth: Array.from({ length: 12 }, () => new Array(24).fill(0)), monthlyKwh: new Array(12).fill(0) },
      documentRelu: { zones: [{ id: 'area-1', neededPanels: 30, geometry: { count: 30, panels: [] } }] },
      opts: { proposerConsommation: vi.fn(async () => unMois) },
    } as unknown as Ctx;
    const renderActive = vi.fn();
    const conso = createConsumption(ctx, dom, { renderActive, clampNeeded, monthlyBill: () => 0, fmt1: (n) => String(n) });
    conso.wire();
    const panel = dom.consPanelEl as HTMLElement;
    const champ = panel.querySelector('[data-cons-mois-ligne="3"] [data-cons-mois-valeur]') as HTMLInputElement;
    champ.value = '412';
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(700);
    expect(ctx.neededPanels).toBe(30);
    expect(ctx.neededAuto).toBe(true);
    expect(renderActive).not.toHaveBeenCalled();
    const phrase = (panel.querySelector('[data-cons-pose-proposee]') as HTMLElement).textContent!;
    expect(phrase).toContain('votre pose de 30 panneaux est conservée');
    expect(phrase).toContain('repose sur 1 mois saisi : les autres mois sont estimés');
  });
});
