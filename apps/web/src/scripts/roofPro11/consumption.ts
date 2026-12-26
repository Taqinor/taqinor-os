/**
 * W68 — « Affiner ma consommation » : courbe horaire éditable + calculateur
 * d'appareils + impact dimensionnement/batterie. Extrait de roof-tool-pro11.ts
 * (split modulaire 2026-06-20) — comportement INCHANGÉ.
 *
 * La logique PURE reste dans ../../lib/applianceConsumption (jamais dupliquée) ;
 * ce module ne fait que la brancher au DOM et à l'état du builder via le Ctx.
 * Les dépendances vers l'optimiseur (`renderActive`, `clampNeeded`) et la facture
 * (`monthlyBill`) sont injectées — ce module ne les ré-implémente pas.
 */
import {
  HOURS_PER_DAY,
  MONTHS_PER_YEAR,
  DAYS_IN_MONTH,
  emptyCurve,
  curveTotal,
  baselineCurve,
  composeConsumption,
  rescaleToDaily,
  annualConsumptionFromDaily,
  annualSelfConsumptionKwh,
  annualSavingsFromMonthly,
  annualBatterySizing,
  seasonalConsumptionByMonth,
  annualSelfConsumptionSeasonalKwh,
  batteryPaybackYears,
  acWattsFromBtu,
  kwhFromWattsHours,
  evKwhFromDistance,
  slotEndHour,
  applianceFromTypical,
  APPLIANCE_TYPICALS,
  AC_BTU_PRESETS,
  AC_EER_DEFAULT_NON_INVERTER,
  EV_CHARGER_KW_PRESETS,
  EV_KWH_PER_100KM_DEFAULT,
  type Appliance,
  type HourlyCurve,
} from '../../lib/applianceConsumption';
import { factureCarteDe } from './factureCarte'; // ACAL1913
import { annualSavingsMad, billToAnnualKwh, neededPanelsForTarget, tariffForCity } from '../../lib/estimatorBrainV2';
import { fmtSavings } from '../../lib/productionWindow';
import { $, fmt as fmtInt, esc } from './dom';
import { economieServie, kwcAffiche, phraseBatterieNonLivrable, texteEconomie } from './affichageErp'; // MAJEUR1b
import { etatEco } from './optimizer'; // MAJEUR1b — le bloc servi et le kWc que lit le Total
import { type Ctx } from './context';
import { poseTenue } from './panExistant'; // R56 n° 3 — une pose éditée dans la session est elle aussi « déjà faite »
import { productionDeLaPage } from './prodWindow'; // revue 18 — la production de la fenêtre, dérate compris
import { poseNonSimuleeDe } from './affichageErp'; // P08-1
import { appliquerHydratationAuCtx, type HydratationAtelier } from './hydratation'; // ACAL311
import { deserializeConsumptionFromLayout, lireCouchesDocument } from './prefill'; // ACAL311
import { monterChargesAvenir, poserVisibiliteCharges, releireCharges } from './chargesAvenir'; // ACAL780
import { liaisonFactures, monterGrilleFactures, type DepsGrille, type MoisPropose } from './consommationMois'; // ACAL837, ACAL1610

/** ACAL311 — corps de `POST calepinages/<pk>/consommation/proposer/` (contrat
 *  `calepinage_consommation_proposee.json` : `corps_lead`/`corps_factures`/`corps_csv`/
 *  `corps_ramadan`). L'atelier n'envoie que ce que l'utilisateur a SAISI. */
export interface CorpsPropositionConsommation {
  source: 'lead' | 'factures' | 'appareils' | 'csv';
  classe?: string;
  factures?: { hiver_mad: number; ete_mad?: number; ete_differente?: boolean; classe?: string };
  csv?: { contenu: string; colonne?: string; unite?: string };
  /** `jour` = une DATE ISO (AAAA-MM-JJ) — le service refuse un rang (409 `ramadan.jour`). */
  ramadan?: { actif: boolean; jour: string };
}

/** ACAL311 — la réponse 200 (contrat, clé `exemple`). */
export interface PropositionConsommation {
  consumption: Record<string, unknown> | null;
  kwh_annuel: number | null;
  courbe24: number[] | null;
  saisons: { ete?: number; hiver?: number };
  avertissements: string[];
  /** ACAL836/837 — les 12 mois (factures saisies ou estimés), quand la source est `factures.mois`. */
  mois?: MoisPropose[];
}

/** ACAL311 — le refus DÉCODÉ par la page hôte (`refusServeur` de l'ERP). */
export interface RefusPropositionConsommation {
  message?: string;
  champs?: Record<string, string>;
}

/** ACAL311 — les classes tarifaires SAISISSABLES (`serializers_conso.classes_tarifaires`,
 *  `apps/parametres/tariff.py::CLASSES_INVERSION`) : jamais supposée, l'option vide reste
 *  le défaut et le serveur nomme le champ quand elle manque. */
const CLASSES_TARIFAIRES: ReadonlyArray<[string, string]> = [
  ['residentiel', 'Résidentiel'], ['force_motrice', 'Force motrice'], ['agricole', 'Agricole'],
];

/** Les économies de la synthèse : `fmtSavings` porte déjà « MAD » (jamais « MAD MAD ») ; « — » sans conso. */
export const texteEconomies = (annualConsKwh: number, s: { low: number; high: number }): string =>
  (annualConsKwh > 0 ? fmtSavings(s.low, s.high) : '—');

/** MAJEUR1b — dans l'ERP, la synthèse LIT l'économie et l'option servies (`opts.chiffrage`, le bloc et le kWc du Total) :
 *  plus de seconde économie estimée ici, plus de « N × 6 kWh » (une batterie supposée, qui n'est pas celle du devis), plus de
 *  retour refait. Batterie non livrable : la phrase de la fiche du lead, avec sa raison. Rien de servi à la taille posée : « — ». Rend `false` sur le site public (aucun bloc) : son estimation reste. */
export function peindreSyntheseServie(c: Pick<Ctx, 'opts'>): boolean {
  if (c.opts?.chiffrage === undefined) return false;
  const { chiffrage, kwcs, horsLigne } = etatEco(c);
  const kwc = kwcAffiche(chiffrage, 'total' in kwcs ? kwcs.total : kwcs.carte, horsLigne);
  const option = economieServie(chiffrage, kwc) == null ? null : chiffrage?.economie_annee1_mad?.option;
  const savingsEl = $('rp9-cons-savings');
  const battEl = $('rp9-cons-batt');
  const paybackEl = $('rp9-cons-payback');
  if (savingsEl) savingsEl.textContent = texteEconomie(chiffrage, kwc, '—');
  if (battEl) battEl.textContent = option === 'avec_batterie' ? 'prévue' : option === 'sans_batterie' ? 'aucune' : '—';
  if (paybackEl) paybackEl.textContent = phraseBatterieNonLivrable(c.opts, chiffrage, kwc);
  if (paybackEl) paybackEl.hidden = !paybackEl.textContent;
  return true;
}

/** ACAL311 — traduit la réponse servie en hydratation, par les MÊMES lecteurs que le boot
 *  (`deserializeConsumptionFromLayout` + la provenance de `lireCouchesDocument`). `null`
 *  quand le serveur n'a rien pu convertir (`consumption: null`). PURE. */
export function hydratationDeProposition(rep: PropositionConsommation | null | undefined): HydratationAtelier | null {
  if (!rep || !rep.consumption || typeof rep.consumption !== 'object') return null;
  const bloc = { consumption: rep.consumption };
  return { ...deserializeConsumptionFromLayout(bloc), consSource: lireCouchesDocument(bloc).consSource };
}

/** Références DOM du panneau « Affiner ma consommation ». */
export interface ConsumptionDom {
  consWindowEl: HTMLElement | null;
  consToggleEl: HTMLButtonElement | null;
  consPanelEl: HTMLElement | null;
  consTotalEl: HTMLElement | null;
  consSelfEl: HTMLElement | null;
  consSavingsEl: HTMLElement | null;
  consBattEl: HTMLElement | null;
  consGraphEl: HTMLElement | null;
  consInputsEl: HTMLElement | null;
  consRecalEl: HTMLButtonElement | null;
  /** W83 — « Réinitialiser la courbe » (efface l'override, rebâtit socle + appareils). */
  consResetEl: HTMLButtonElement | null;
  /** W96 — fourchette de retour sur investissement batterie (rendu conditionnel). */
  consPaybackEl: HTMLElement | null;
  /** W95 — bascule du profil saisonnier (été ≠ hiver). */
  consSeasonalToggleEl: HTMLButtonElement | null;
  /** W95 — bloc des facteurs été/hiver (visible quand le profil saisonnier est actif). */
  consSeasonalControlsEl: HTMLElement | null;
  /** W95 — saisie du facteur d'été. */
  consSummerFactorEl: HTMLInputElement | null;
  /** W95 — saisie du facteur d'hiver. */
  consWinterFactorEl: HTMLInputElement | null;
  /** W95 — mini-graphe SVG de l'autoconsommation mensuelle (12 barres). */
  consMonthlyChartEl: HTMLElement | null;
  applKindEl: HTMLSelectElement | null;
  applAddEl: HTMLButtonElement | null;
  applAcEl: HTMLElement | null;
  acBtuEl: HTMLSelectElement | null;
  acEerEl: HTMLInputElement | null;
  acHoursEl: HTMLInputElement | null;
  acWattsEl: HTMLElement | null;
  applEvEl: HTMLElement | null;
  evKwEl: HTMLSelectElement | null;
  evHoursEl: HTMLInputElement | null;
  evKmEl: HTMLInputElement | null;
  applNoteEl: HTMLElement | null;
  applListEl: HTMLElement | null;
  /** ACAL311 — la facture saisie (`rp9-bill`) et son équivalent annuel (`rp9-bill-kwh`). */
  billEl?: HTMLInputElement | null;
  billKwhEl?: HTMLElement | null;
}

/** Dépendances injectées (optimiseur + facture + formatage). */
export interface ConsumptionDeps {
  /** Re-résout l'optimiseur actif (plat ou pente) — chemin existant. */
  renderActive: () => void;
  /** Borne le besoin « panneaux nécessaires » (1..400). */
  clampNeeded: (n: number) => number;
  /** Facture mensuelle saisie (MAD). */
  monthlyBill: () => number;
  /** Entier formaté à une décimale (séparateur fr-FR). */
  fmt1: (n: number) => string;
}

export interface Consumption {
  billDailyKwh: () => number;
  productionHourly: () => HourlyCurve;
  rebuildConsCurve: () => void;
  applyConsumptionToSizing: () => void;
  /** R56 n° 3 — voir `garderLaPose` : le champ facture ne retaille jamais une pose déjà faite. */
  garderLaPose: () => boolean;
  renderConsGraph: () => void;
  renderConsInputs: () => void;
  renderConsumption: () => void;
  renderApplianceList: () => void;
  renderConsumptionSummaryOnly: () => void;
  /** ACAL780 (lot 62) — relit les charges à venir du document rouvert dans leur liste (panneau replié compris). */
  rafraichirCharges: () => void;
  /** Attache tous les écouteurs d'événements du panneau de consommation. */
  wire: () => void;
  /** ACAL311 — kWh/an SERVIS (barème société) : ceux de la dernière proposition de la
   *  session, sinon ceux du document relu quand il porte `source.bareme` ; `null` sinon
   *  (l'appelant retombe sur `billToAnnualKwh`, l'estimation indicative). */
  kwhServi: () => number | null;
  /** ACAL311 — demande une proposition au serveur (sans option : `false`, rien n'est fait). */
  proposer: (corps: CorpsPropositionConsommation) => Promise<boolean>;
}

export function createConsumption(ctx: Ctx, dom: ConsumptionDom, deps: ConsumptionDeps): Consumption {
  const { renderActive, clampNeeded, monthlyBill, fmt1 } = deps;

  // ACAL311 — kWh/an de la dernière proposition SERVIE dans la session (barème société).
  let kwhPropose: number | null = null;
  function kwhServi(): number | null {
    if (kwhPropose != null) return kwhPropose;
    const relu = ctx.documentRelu?.billKwh;
    return ctx.consSource?.bareme === 'societe' && !ctx.consGesteSession && typeof relu === 'number' ? relu : null;
  }

  /** kWh/jour du socle : les kWh SERVIS (barème société, ACAL311), sinon l'estimation
   *  indicative de la facture (billToAnnualKwh ÷ 365). */
  function billDailyKwh(): number {
    const annual = kwhServi() ?? billToAnnualKwh(monthlyBill());
    return annual > 0 ? annual / 365 : 0;
  }

  /** ACAL1913 — kWh/jour du REPLI D'AFFICHAGE : sans facture saisie ni kWh servis (le champ
   *  `rp9-bill` n'existe pas en mode calepinage), la facture mensuelle du lead servie à
   *  l'atelier. 0 quand `billDailyKwh()` a déjà une source (elle prime) ou quand aucune
   *  facture n'est connue — rien n'est inventé. */
  function repliLeadDailyKwh(): number {
    if (billDailyKwh() > 0) return 0;
    const facture = factureCarteDe(0, ctx.opts?.factureMensuelleMad);
    return facture > 0 ? billToAnnualKwh(facture) / 365 : 0;
  }

  /** P08-1 — la production de la conception n'est pas celle de la pose : rien ici n'en est dérivé. */
  const nonSimulee = () => poseNonSimuleeDe(ctx.opts?.chiffrage);
  const productionDeLaPose = () => (nonSimulee() ? { prod: null, date: null } : productionDeLaPage(ctx));

  /** Profil horaire de PUISSANCE (kW) du jour-type courant (production), aligné 24 h.
   *  Source = la même production PVGIS que la fenêtre (jour-type du mois sélectionné,
   *  ou la date précise). Vide si aucun plan n'est calculé. */
  function productionHourly(): HourlyCurve {
    const { prod: prodScaled, date: prodSpecificDate } = productionDeLaPose(); // revue 18 — celle de la fenêtre
    if (!prodScaled) return emptyCurve();
    if (prodSpecificDate && Array.isArray(prodSpecificDate.hourlyKw) && prodSpecificDate.hourlyKw.length === HOURS_PER_DAY) {
      return prodSpecificDate.hourlyKw.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
    }
    const prof = prodScaled.typicalDayByMonth[ctx.prodMonth];
    if (Array.isArray(prof) && prof.length === HOURS_PER_DAY) return prof.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
    return emptyCurve();
  }

  /** Les 12 jours-types de PRODUCTION (kW = kWh au pas 1 h), alignés sur 24 h chacun —
   *  source de l'INTÉGRALE ANNUELLE (W82) : économies/autoconso/batterie qui ne dépendent
   *  PAS du mois affiché. Vide (12 × 0) tant qu'aucun plan de production n'existe. */
  function typicalDayByMonth(): HourlyCurve[] {
    const prodScaled = productionDeLaPose().prod; // revue 18 — celle de la fenêtre
    if (!prodScaled || !Array.isArray(prodScaled.typicalDayByMonth)) {
      return Array.from({ length: MONTHS_PER_YEAR }, () => emptyCurve());
    }
    return Array.from({ length: MONTHS_PER_YEAR }, (_, m) => {
      const prof = prodScaled.typicalDayByMonth[m];
      return Array.isArray(prof) && prof.length === HOURS_PER_DAY
        ? prof.map((v) => (Number.isFinite(v) && v > 0 ? v : 0))
        : emptyCurve();
    });
  }

  /** Σ de l'énergie journalière des appareils « en plus » (onTop) — l'énergie qui s'AJOUTE
   *  au-dessus du socle facture (W83). Sert à recaler la courbe en PRÉSERVANT cette énergie. */
  function onTopDailyKwh(): number {
    let sum = 0;
    for (const a of ctx.consAppliances) {
      if (a.billing === 'onTop' && Number.isFinite(a.dailyKwh) && a.dailyKwh > 0) sum += a.dailyKwh;
    }
    return sum;
  }

  /** Construit les 12 courbes de conso MENSUELLES (W95). En mode saisonnier (toggle
   *  `consSeasonal`) on applique le facteur été/hiver à la courbe de référence ; sinon les
   *  12 mois partagent la même courbe (intégrale 12 mois « à plat »). */
  function consumptionByMonth(): HourlyCurve[] {
    if (ctx.consSeasonal) {
      return seasonalConsumptionByMonth(ctx.consCurve, ctx.consSummerFactor, ctx.consWinterFactor);
    }
    return Array.from({ length: MONTHS_PER_YEAR }, () => ctx.consCurve.slice());
  }

  /** Synthèse ANNUELLE honnête (W82/W84/W95) : autoconsommation + économies + batterie
   *  intégrées sur les 12 mois réels, donc INVARIANTES au mois affiché. En mode saisonnier
   *  la conso varie par mois (W95). Renvoie le détail mensuel d'autoconso pour le mini-graphe. */
  function annualSummary(): {
    selfAnnualKwh: number;
    selfDailyAvgKwh: number;
    annualConsKwh: number;
    savings: { low: number; high: number };
    batteries: number;
    perMonthSelfKwh: number[];
  } {
    const months = typicalDayByMonth();
    const dailyTotal = curveTotal(ctx.consCurve);
    if (ctx.consSeasonal) {
      const byMonth = consumptionByMonth();
      // Conso annuelle réelle = Σ (total journalier du mois × jours du mois).
      let annualCons = 0;
      for (let m = 0; m < MONTHS_PER_YEAR; m++) {
        annualCons += curveTotal(byMonth[m]) * (DAYS_IN_MONTH[m] ?? 0);
      }
      const self = annualSelfConsumptionSeasonalKwh(byMonth, months);
      // Économies : autoconso 12 mois saisonnière plafonnée par le modèle billMAD existant
      // (JAMAIS production × tarif). Batterie : intégrée 12 mois sur la courbe d'ÉTÉ (la plus
      // consommatrice) → stable au mois affiché.
      const savings = annualSavingsMad(self.annualKwh, Math.max(0, annualCons), tariffForCity(undefined));
      const batt = annualBatterySizing(byMonth[6] ?? ctx.consCurve, months);
      return {
        selfAnnualKwh: self.annualKwh,
        selfDailyAvgKwh: self.annualKwh / 365,
        annualConsKwh: annualCons,
        savings: { low: savings.low, high: savings.high },
        batteries: batt.batteries,
        perMonthSelfKwh: self.perMonthKwh,
      };
    }
    const annualCons = annualConsumptionFromDaily(dailyTotal);
    const self = annualSelfConsumptionKwh(ctx.consCurve, months);
    const savings = annualSavingsFromMonthly(ctx.consCurve, months, annualCons, tariffForCity(undefined));
    const batt = annualBatterySizing(ctx.consCurve, months);
    return {
      selfAnnualKwh: self.annualKwh,
      selfDailyAvgKwh: self.annualKwh / 365,
      annualConsKwh: annualCons,
      savings: { low: savings.low, high: savings.high },
      batteries: batt.batteries,
      perMonthSelfKwh: self.perMonthKwh,
    };
  }

  /** Recompose la courbe de conso depuis le socle (facture) + appareils, SAUF si
   *  l'utilisateur l'a éditée à la main (auquel cas on garde son override). */
  /** ACAL31 — un GESTE sur la consommation du site : il signe la saisie (`source.saisi_le`)
   *  et met fin à la courbe relue du document. Jamais appelé par une sérialisation. */
  function horodaterGeste() {
    ctx.consSource = { origine: 'atelier', saisi_le: new Date().toISOString() };
    ctx.consGesteSession = true;
  }
  /** ACAL31 — la cible journalière vue au premier rendu après la relecture du document. */
  let cibleRelue: number | undefined;

  function rebuildConsCurve() {
    const repli = repliLeadDailyKwh(); // ACAL1913 — la facture du lead, jamais « 0,0 kWh »
    const cible = billDailyKwh() || repli;
    // R100 F3 — un socle venu du SEUL repli d'affichage n'est pas une saisie : la sérialisation
    // ne l'écrit pas (la simulation lit la facture du lead elle-même, ACAL1608).
    ctx.consCibleRepli = repli > 0 && cible === repli;
    // ACAL31 — une courbe RELUE du document (aucun geste depuis l'ouverture) n'est pas
    // recomposée : rouvrir puis enregistrer la réémet telle quelle. Une facture modifiée
    // dans la session est un geste — la courbe se recompose et la saisie est signée.
    if (ctx.consSource && !ctx.consGesteSession) {
      if (cibleRelue === undefined) cibleRelue = cible;
      if (cible === cibleRelue) {
        ctx.consDailyTarget = cible;
        return;
      }
      horodaterGeste();
    }
    ctx.consDailyTarget = cible;
    if (ctx.consHandEdited) return; // override manuel respecté
    const base = baselineCurve(ctx.consDailyTarget);
    ctx.consCurve = composeConsumption(base, ctx.consAppliances);
  }

  /** Met à jour le besoin « panneaux nécessaires » quand des appareils « en plus »
   *  augmentent la conso (taille-au-besoin via le chemin existant). N'agit qu'en mode
   *  auto (l'utilisateur n'a pas figé le besoin).
   *
   *  GARDE DE RÉ-ENTRANCE (correctif du FIGEAGE) : ce chemin boucle —
   *  applyConsumptionToSizing → renderActive → liveResolveFlat (qui réécrit `neededPanels`
   *  depuis la FACTURE, ≠ besoin issu de la conso) → syncProductionWindow → renderProdWindow
   *  → renderConsumption → applyConsumptionToSizing → … Comme les deux besoins divergent, la
   *  page bouclait à l'infini dès qu'on ouvrait « Affiner ma consommation ». On garde donc la
   *  ré-entrance ET on FIGE le besoin issu de la conso (`neededAuto = false`) pour que
   *  liveResolveFlat ne le rebascule pas — la boucle se termine en un seul cycle. */
  let inConsSizing = false;
  // ORDRE FONDATEUR (2026-08-18) — « la logique du calepinage 3D ne part jamais du prix,
  // toujours du nombre de panneaux du DEVIS ». Un besoin FIGÉ (`neededAuto === false`) SANS
  // que ce soit NOUS qui l'ayons figé est une CIBLE VENDUE (devis `cible.panneaux`, PV19) ou
  // un verrou posé À LA MAIN sur le champ « panneaux nécessaires » — dans les deux cas, une
  // cible IMPOSÉE en amont, jamais dérivée de la facture. Ce module ne doit alors JAMAIS
  // l'écraser avec un besoin recalculé depuis la facture/les appareils. On ne distingue ce cas
  // du LATCH que NOUS posons ci-dessous (réversibilité W83, tunnel public SANS devis) qu'avec
  // ce drapeau local : vrai seulement après que CE module a lui-même figé le besoin.
  let consOwnsLock = false;
  function applyConsumptionToSizing(annualConsKwh?: number) {
    if (inConsSizing) return;
    // Cible IMPOSÉE par un tiers (devis vendu / verrou manuel) et jamais par nous : on ne la
    // touche pas — c'est elle qui pilote le calepinage, jamais la facture ni les appareils.
    const poseGardee = poseGardeeIci(); // reprise lot 22 — la garde du pan ACTIF, jamais celle d'un autre pan
    if (!ctx.neededAuto && !consOwnsLock && !poseGardee) return;
    // W83 — RÉVERSIBLE (correctif du cliquet à sens unique, tunnel public SANS devis).
    // L'ancienne garde `if (!ctx.neededAuto) return` rendait le besoin IRRÉVERSIBLE : le
    // premier appareil « en plus » latchait `neededAuto = false`, et le besoin n'était plus
    // jamais RECALCULÉ — supprimer l'appareil ne rétrécissait donc jamais les panneaux/la
    // batterie. On REDÉRIVE le besoin à CHAQUE rendu = max(besoin facture, besoin dicté par la
    // conso). Retirer un appareil « en plus » fait baisser le besoin conso → le système
    // RÉTRÉCIT ; sans appareil en plus le besoin conso ≈ le besoin facture → rien ne change.
    // Ce recalcul ne s'exécute QUE si le besoin est encore en mode auto, ou déjà sous NOTRE
    // propre latch (`consOwnsLock`) — jamais sous une cible devis/manuelle (garde ci-dessus).
    // ACAL1913 — le repli d'affichage (facture du lead) n'entre jamais dans le dimensionnement :
    // le besoin reste celui d'avant (facture saisie/servie + appareils « en plus »).
    const sansRepli = (annualConsKwh ?? annualSummary().annualConsKwh) - repliLeadDailyKwh() * 365;
    const annualCons = sansRepli > 1e-6 ? sansRepli : 0; // le résidu d'arrondi n'est pas un besoin
    // Besoin DICTÉ PAR LA FACTURE seule (le socle, sans les « en plus »).
    const annualBill = annualConsumptionFromDaily(billDailyKwh());
    const billNeeded = annualBill > 0 ? clampNeeded(neededPanelsForTarget(annualBill, ctx.centroidLat)) : 0;
    // Besoin DICTÉ PAR LA CONSO (socle facture + Σ « en plus » composés dans consCurve).
    const consNeeded = annualCons > 0 ? clampNeeded(neededPanelsForTarget(annualCons, ctx.centroidLat)) : 0;
    const target = Math.max(billNeeded, consNeeded);
    if (target <= 0 || target === ctx.neededPanels || (poseGardee && !consOwnsLock && target === ctx.prodPanels)) { proposerPose(null); return; }
    // R56 n° 3 — une pose DÉJÀ FAITE (enregistrée au document) n'est jamais remplacée en silence :
    // `neededAuto` ne dit que « aucune cible tapée », pas « la pose n'a pas été faite ». On
    // PROPOSE (« … — Ajuster la pose ») ; rien ne change et aucun brouillon ne part avant le clic.
    if (!consOwnsLock && poseDejaFaite()) { proposerPose(target); return; }
    proposerPose(null);
    appliquerBesoin(target);
  }

  /** Pose le besoin dicté par la consommation (figé : liveResolveFlat ne le réécrit pas ; la
   *  réversibilité vient du recalcul à chaque rendu) et re-résout l'optimiseur (chemin existant). */
  function appliquerBesoin(target: number) {
    inConsSizing = true;
    ctx.neededPanels = target;
    ctx.neededAuto = false;
    consOwnsLock = true; // CE module possède désormais le latch — recalculs futurs autorisés.
    renderActive();
    inConsSizing = false;
  }

  /** R56 n° 3 — le document porte DÉJÀ la pose du pan actif (géométrie enregistrée) ou la personne l'a posée / déplacée
   *  dans la session : ce n'est plus la pose que l'atelier a proposée seul, c'est la sienne. */
  function poseDejaFaite(): boolean {
    if (poseTenue(ctx)) return true; // posée / déplacée / remplie dans cette session (atelier ERP)
    const compte = (g: { count?: unknown; panels?: unknown } | null | undefined): boolean =>
      (typeof g?.count === 'number' && g.count > 0) || (Array.isArray(g?.panels) && g.panels.length > 0);
    // Pas `areas[].geometrieEnregistree` : `capturerGeometrieActive` la pose aussi en QUITTANT un pan dont la pose
    // n'était que proposée par l'atelier ; seule la pose du DOCUMENT relu est une pose enregistrée par la personne.
    const zones = ctx.documentRelu?.zones;
    if (!Array.isArray(zones)) return false;
    const zone = zones.find((z) => (z as { id?: unknown } | null)?.id === ctx.activeAreaId) as { geometry?: { count?: unknown; panels?: unknown } } | undefined;
    return compte(zone?.geometry);
  }

  /** R56 n° 3 — la proposition « Vos factures correspondent à environ N panneaux ; votre pose de M est conservée » + « Ajuster la pose »,
   *  en tête du panneau ; `null` la retire. Le clic est le seul geste qui change la pose. */
  /** Nombre de mois SAISIS (`source: 'facture'`) de la dernière proposition servie ; 0 hors grille de factures. */
  let moisSaisis = 0;
  let proposePose: number | null = null;
  let proposePoseEl: HTMLElement | null = null;
  /** Les factures saisies proposent sans retailler : posé par `garderLaPose()`, lu par `applyConsumptionToSizing`.
   *  Reprise lot 22 — PAR PAN, jamais pour la séance : les pans dont la pose a été gardée ; la garde ne vaut que sur
   *  le pan actif et tant que sa pose est faite. Sur un autre pan (sans pose), une cible tapée ou vendue reste protégée. */
  const pansPoseGardee = new Set<string>();
  const poseGardeeIci = (): boolean => pansPoseGardee.has(String(ctx.activeAreaId)) && poseDejaFaite();
  /** Le champ facture (hôte) et la grille des mois n'ont qu'UN chemin : si la pose est déjà faite (et que CE module n'a pas
   *  repris la main par « Ajuster la pose »), le besoin est FIGÉ à la pose en cours et la facture ne fait que proposer.
   *  Renvoie vrai quand la pose est gardée ; faux : la facture dimensionne comme avant (première visite, W83). */
  function garderLaPose(): boolean {
    if (consOwnsLock || !poseDejaFaite()) return false;
    pansPoseGardee.add(String(ctx.activeAreaId));
    ctx.neededAuto = false;
    return true;
  }
  function proposerPose(n: number | null) {
    proposePose = n;
    if (!proposePoseEl) {
      if (n == null || !dom.consPanelEl) return;
      proposePoseEl = document.createElement('p');
      proposePoseEl.setAttribute('data-cons-pose-proposee', '');
      proposePoseEl.setAttribute('role', 'status');
      proposePoseEl.className = 'text-xs';
      proposePoseEl.innerHTML = '<span data-cons-pose-texte></span> <button type="button" data-cons-pose-appliquer class="btn-ghost text-xs" style="min-height:44px">Ajuster la pose</button>';
      proposePoseEl.querySelector('[data-cons-pose-appliquer]')?.addEventListener('click', () => {
        const cible = proposePose;
        if (cible == null || inConsSizing) return;
        proposerPose(null);
        appliquerBesoin(cible);
      });
      dom.consPanelEl.prepend(proposePoseEl);
    }
    proposePoseEl.hidden = n == null;
    const texte = proposePoseEl.querySelector('[data-cons-pose-texte]');
    const bouton = proposePoseEl.querySelector('[data-cons-pose-appliquer]');
    if (texte && n != null) {
      // Le nombre réellement POSÉ (`prodPanels`, celui de la fenêtre de production et de l'en-tête), jamais la cible
      // `neededPanels` : sur un toit qui limite la pose, les deux diffèrent. Inconnu : la phrase ne cite aucun nombre.
      const posee = ctx.prodPanels > 0 ? ctx.prodPanels : 0;
      const votrePose = posee > 0 ? `votre pose de ${posee} ${posee > 1 ? 'panneaux' : 'panneau'}` : 'votre pose';
      const mois = moisSaisis > 0 && moisSaisis < 12
        ? ` Cette estimation repose sur ${moisSaisis} mois saisi${moisSaisis > 1 ? 's' : ''} : les autres mois sont estimés.`
        : '';
      texte.textContent = `Vos factures correspondent à environ ${n} ${n > 1 ? 'panneaux' : 'panneau'} ; ${votrePose} est conservée.${mois}`;
    }
    if (bouton && n != null) bouton.textContent = `Ajuster la pose à ${n} ${n > 1 ? 'panneaux' : 'panneau'}`;
  }

  /** Rendu du graphe de conso (barres glissables) + superposition production (or pâle). */
  function renderConsGraph() {
    const { consGraphEl } = dom;
    if (!consGraphEl) return;
    const W = 480;
    const H = 160;
    const padBottom = 16;
    const padTop = 8;
    const plotH = H - padTop - padBottom;
    const consCurve = ctx.consCurve;
    const prod = productionHourly();
    const maxC = consCurve.reduce((m, v) => Math.max(m, v), 0);
    const maxP = prod.reduce((m, v) => Math.max(m, v), 0);
    const max = Math.max(maxC, maxP, 1e-6);
    const slot = W / HOURS_PER_DAY;
    const barW = slot * 0.74;
    const yFor = (v: number) => padTop + (plotH - (v / max) * plotH);
    // Aire de production (or pâle) en arrière-plan.
    let prodPath = '';
    prod.forEach((v, h) => {
      const x = h * slot + slot / 2;
      prodPath += `${h === 0 ? 'M' : 'L'}${x.toFixed(1)} ${yFor(v).toFixed(1)} `;
    });
    const baseY = (H - padBottom).toFixed(1);
    const prodArea = maxP > 0
      ? `<path d="${prodPath}L${(W).toFixed(1)} ${baseY} L0 ${baseY} Z" fill="var(--color-brass-400,#e8b54a)" fill-opacity="0.10"/><path d="${prodPath}" fill="none" stroke="var(--color-brass-400,#e8b54a)" stroke-opacity="0.4" stroke-width="1.5"/>`
      : '';
    // Barres de conso (glissables) — chacune porte data-hour.
    const bars = consCurve
      .map((v, h) => {
        const x = h * slot + (slot - barW) / 2;
        const y = yFor(v);
        const barH = Math.max(0, H - padBottom - y);
        return `<rect class="rp9-cons-bar" data-hour="${h}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="1" fill="var(--color-azur-300,#7fb4e8)" fill-opacity="0.85" tabindex="0" role="slider" aria-label="Consommation à ${h} h" aria-valuenow="${v.toFixed(2)}"><title>${h} h : ${v.toFixed(2)} kWh</title></rect>`;
      })
      .join('');
    const ticks = [0, 6, 12, 18, 23]
      .map((h) => `<text x="${(h * slot + slot / 2).toFixed(1)}" y="${(H - 4).toFixed(1)}" text-anchor="middle" font-size="8" fill="var(--color-lune-faint,#6f7791)">${h}h</text>`)
      .join('');
    consGraphEl.innerHTML = `<line x1="0" y1="${baseY}" x2="${W}" y2="${baseY}" stroke="var(--color-white,#fff)" stroke-opacity="0.12" stroke-width="1"/>${prodArea}${bars}${ticks}`;
  }

  /** Saisie numérique des 24 heures (obligatoire mobile + mouvement réduit). */
  function renderConsInputs() {
    const { consInputsEl } = dom;
    if (!consInputsEl) return;
    consInputsEl.innerHTML = ctx.consCurve
      .map(
        (v, h) =>
          `<label class="rp9-cons-hour">${h}h<input type="text" inputmode="decimal" data-hour="${h}" value="${v.toFixed(2)}" aria-label="Consommation à ${h} h en kWh" /></label>`,
      )
      .join('');
  }

  /** Initiales des mois (mini-graphe W95) — jan→déc. */
  const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const MONTH_NAMES = [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
  ];

  /** W96 — RETOUR SUR INVESTISSEMENT INDICATIF de la batterie. Affiche une fourchette
   *  d'années à côté du nombre de batteries recommandé, plafonnée à l'économie SUPPLÉMENTAIRE
   *  honnête (la part de l'économie annuelle qu'un report soir/nuit fait gagner). Quand il n'y
   *  a ni batterie ni économie honnête, `batteryPaybackYears` renvoie `years: null` → on
   *  N'AFFICHE RIEN (on n'invente jamais un retour). Toujours étiqueté « pas un devis ». */
  function renderBatteryPayback(batteries: number, savings: { low: number; high: number }) {
    const { consPaybackEl } = dom;
    if (!consPaybackEl) return;
    if (batteries <= 0) {
      consPaybackEl.hidden = true;
      consPaybackEl.textContent = '';
      return;
    }
    // L'économie ATTRIBUABLE à la batterie est, prudemment, l'économie annuelle d'autoconso :
    // sans report soir/nuit cette part serait perdue (surplus à zéro). On prend la borne BASSE
    // de la fourchette d'économies comme gain annuel additionnel honnête (jamais surévalué).
    const annualBattSaving = Math.max(0, savings.low);
    const payback = batteryPaybackYears(batteries, annualBattSaving);
    if (!payback.years) {
      consPaybackEl.hidden = true; // pas d'économie honnête → on n'invente pas de retour
      consPaybackEl.textContent = '';
      return;
    }
    const lo = Math.max(0, Math.round(payback.years.low));
    const hi = Math.max(lo, Math.round(payback.years.high));
    const range = lo === hi ? `≈ ${lo} ans` : `≈ ${lo} – ${hi} ans`;
    consPaybackEl.hidden = false;
    consPaybackEl.textContent = `Retour batterie ${range} · estimation indicative, pas un devis`;
  }

  /** Économie, batterie et retour de la synthèse : servis dans l'ERP (MAJEUR1b), estimés sur le site public. */
  function peindreEconomieEtBatterie(summary: ReturnType<typeof annualSummary>) {
    if (peindreSyntheseServie(ctx)) return;
    const { consSavingsEl, consBattEl } = dom;
    if (consSavingsEl) consSavingsEl.textContent = texteEconomies(summary.annualConsKwh, summary.savings);
    if (consBattEl) consBattEl.textContent = summary.batteries > 0 ? `${summary.batteries} × 6 kWh` : 'aucune';
    renderBatteryPayback(summary.batteries, summary.savings);
  }

  /** W95 — MINI-GRAPHE SVG de l'autoconsommation MENSUELLE (12 barres). Hauteur RÉSERVÉE
   *  côté page (zéro CLS), sans transition (mouvement réduit). Une barre par mois, étiquetée
   *  par initiale, avec `<title>` détaillé pour le survol/lecteur d'écran. */
  function renderMonthlyChart(perMonthSelfKwh: number[]) {
    const { consMonthlyChartEl } = dom;
    if (!consMonthlyChartEl) return;
    const months = Array.isArray(perMonthSelfKwh) && perMonthSelfKwh.length === 12
      ? perMonthSelfKwh.map((v) => (Number.isFinite(v) && v > 0 ? v : 0))
      : new Array<number>(12).fill(0);
    const W = 360;
    const H = 120;
    const padBottom = 14;
    const padTop = 6;
    const plotH = H - padTop - padBottom;
    const max = months.reduce((m, v) => Math.max(m, v), 1e-6);
    const slot = W / 12;
    const barW = slot * 0.62;
    const baseY = (H - padBottom).toFixed(1);
    const bars = months
      .map((v, m) => {
        const x = m * slot + (slot - barW) / 2;
        const h = (v / max) * plotH;
        const y = H - padBottom - h;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="1" fill="var(--color-brass-400,#e8b54a)" fill-opacity="0.7"><title>${MONTH_NAMES[m]} : ${fmt1(v)} kWh autoconsommés</title></rect>`;
      })
      .join('');
    const labels = MONTH_INITIALS
      .map((l, m) => `<text x="${(m * slot + slot / 2).toFixed(1)}" y="${(H - 3).toFixed(1)}" text-anchor="middle" font-size="7" fill="var(--color-lune-faint,#6f7791)">${l}</text>`)
      .join('');
    consMonthlyChartEl.innerHTML = `<line x1="0" y1="${baseY}" x2="${W}" y2="${baseY}" stroke="var(--color-white,#fff)" stroke-opacity="0.12" stroke-width="1"/>${bars}${labels}`;
  }

  /** W95 — état visuel des contrôles saisonniers (bascule + bloc des facteurs). */
  function renderSeasonalControls() {
    const { consSeasonalToggleEl, consSeasonalControlsEl, consSummerFactorEl, consWinterFactorEl } = dom;
    if (consSeasonalToggleEl) {
      consSeasonalToggleEl.setAttribute('aria-pressed', String(ctx.consSeasonal));
      consSeasonalToggleEl.textContent = ctx.consSeasonal ? 'Profil saisonnier : activé' : 'Profil saisonnier : désactivé';
    }
    if (consSeasonalControlsEl) consSeasonalControlsEl.hidden = !ctx.consSeasonal;
    // On NE réécrit la valeur des champs que s'ils ne sont pas en cours de saisie (focus).
    if (consSummerFactorEl && document.activeElement !== consSummerFactorEl) {
      consSummerFactorEl.value = String(ctx.consSummerFactor);
    }
    if (consWinterFactorEl && document.activeElement !== consWinterFactorEl) {
      consWinterFactorEl.value = String(ctx.consWinterFactor);
    }
  }

  /** Recompute complet de la conso (synthèse + graphe + saisie) + impact sizing/batterie. */
  function renderConsumption() {
    const { consWindowEl, consTotalEl, consSelfEl } = dom;
    if (!consWindowEl) return;
    // La fenêtre n'apparaît que lorsqu'un plan de production existe.
    const ready = !!ctx.prodScaled && ctx.prodPanels > 0;
    consWindowEl.hidden = !ready;
    if (!ready) return;
    rebuildConsCurve();
    if (!ctx.consMode) return; // panneau replié : rien à dessiner
    rafraichirCharges?.(); // ACAL780

    const dailyTotal = curveTotal(ctx.consCurve);
    // W82 — la synthèse de TÊTE (autoconso/économies/batterie) est l'INTÉGRALE ANNUELLE
    // 12 mois, donc INVARIANTE au mois de production affiché (le graphe reste mois-aware).
    const summary = annualSummary();

    peindreSynthese(dailyTotal, summary);
    renderSeasonalControls();
    renderConsGraph();
    renderConsInputs();
    renderApplianceList();
    applyConsumptionToSizing(summary.annualConsKwh);
  }

  /** Liste des appareils ajoutés : créneau + bascule « en plus » / « déjà compris » + suppr. */
  function renderApplianceList() {
    const { applListEl } = dom;
    if (!applListEl) return;
    const consAppliances = ctx.consAppliances;
    if (consAppliances.length === 0) {
      const n = (ctx.consCharges ?? releireCharges(ctx.documentRelu?.consumption)).length; // Lot 66 : jamais « aucun » sous des charges listées
      applListEl.innerHTML = `<li class="text-xs text-lune-faint">${n ? `Aucun appareil ajouté en plus ${n > 1 ? `des ${n} charges` : 'de la charge'} à venir.` : 'Aucun appareil ajouté — votre courbe suit le type calé sur la facture.'}</li>`;
      return;
    }
    applListEl.innerHTML = consAppliances
      .map((a, i) => {
        const onTop = a.billing === 'onTop';
        return `<li class="flex flex-wrap items-center gap-x-3 gap-y-1 border border-white/10 bg-nuit-900/40 p-3 text-sm" data-appl="${i}">
          <span class="font-semibold text-white">${esc(a.label)}</span>
          <span class="text-xs text-lune-faint">${fmt1(a.dailyKwh)} kWh/j · ${a.startHour}h–${((a.endHour % 24) + 24) % 24}h</span>
          <button type="button" data-appl-toggle="${i}" class="ml-auto border px-2.5 py-1 text-xs font-semibold transition-colors ${onTop ? 'border-brass-400 text-brass-300' : 'border-white/25 text-lune-soft'}">${onTop ? 'En plus de la facture' : 'Déjà compris'}</button>
          <button type="button" data-appl-del="${i}" aria-label="Supprimer" class="border border-alert-300/60 px-2.5 py-1 text-xs font-semibold text-alert-300 transition-colors hover:bg-alert-300/10">×</button>
        </li>`;
      })
      .join('');
  }

  /** Recompute UNIQUEMENT la synthèse (total/autoconso/économies/batterie) sans
   *  retoucher la saisie ni la liste — pour ne pas casser le focus pendant l'édition. */
  function renderConsumptionSummaryOnly() {
    if (!ctx.prodScaled || !ctx.consMode) return;
    peindreSynthese(curveTotal(ctx.consCurve), annualSummary()); // W82 — intégrale annuelle, invariante au mois affiché
  }

  /** Les quatre cases, le retour batterie et les 12 barres. P08-1 — pose non simulée : « — » partout sauf la
   *  consommation, et la phrase du reste de l'étape, une fois, sous les cases. */
  function peindreSynthese(dailyTotal: number, summary: ReturnType<typeof annualSummary>) {
    const { consTotalEl, consSelfEl, consSavingsEl, consBattEl, consPaybackEl, consMonthlyChartEl } = dom;
    const non = nonSimulee();
    if (consTotalEl) consTotalEl.textContent = `${fmt1(dailyTotal)} kWh`;
    if (consSelfEl) consSelfEl.textContent = non ? '—' : `${fmt1(summary.selfDailyAvgKwh)} kWh/j`;
    if (!non) {
      peindreEconomieEtBatterie(summary); // MAJEUR1b — servis dans l'ERP, estimés sur le site public
      renderMonthlyChart(summary.perMonthSelfKwh);
      return;
    }
    if (consSavingsEl) consSavingsEl.textContent = '—';
    if (consBattEl) consBattEl.textContent = '—';
    if (consPaybackEl) { consPaybackEl.hidden = false; consPaybackEl.textContent = non.phrase; }
    if (consMonthlyChartEl) consMonthlyChartEl.innerHTML = '';
  }

  function populateConsSelects() {
    const { applKindEl, acBtuEl, evKwEl } = dom;
    if (applKindEl && applKindEl.options.length === 0) {
      for (const t of APPLIANCE_TYPICALS) {
        const o = document.createElement('option');
        o.value = t.kind;
        o.textContent = t.label;
        applKindEl.appendChild(o);
      }
      const other = document.createElement('option');
      other.value = 'autre';
      other.textContent = 'Autre appareil…';
      applKindEl.appendChild(other);
    }
    if (acBtuEl && acBtuEl.options.length === 0) {
      for (const p of AC_BTU_PRESETS) {
        const o = document.createElement('option');
        o.value = String(p.btu);
        o.textContent = `${fmtInt(p.btu)} BTU (≈ ${p.cv} CV)`;
        acBtuEl.appendChild(o);
      }
    }
    if (evKwEl && evKwEl.options.length === 0) {
      for (const kw of EV_CHARGER_KW_PRESETS) {
        const o = document.createElement('option');
        o.value = String(kw);
        o.textContent = `${fmt1(kw)} kW`;
        evKwEl.appendChild(o);
      }
      evKwEl.value = '7.4';
    }
  }

  // ═══════════ ACAL311 — la consommation PROPOSÉE par le serveur ═══════════
  // Le constructeur appelle l'option injectée `proposerConsommation(corps)` (patron de
  // `rendementPvgis`) ; la réponse est posée dans le ctx par `appliquerHydratationAuCtx`, la
  // MÊME fonction qu'à l'hydratation, et `serializeConsumption` la réémet telle quelle.
  const proposerOpt = ctx.opts?.proposerConsommation;
  let dernierCorps: CorpsPropositionConsommation | null = null;
  let jeton = 0;
  let noteEl: HTMLElement | null = null;
  const refusEls = new Map<string, HTMLElement>();
  let refusGeneralEl: HTMLElement | null = null;
  let avisEl: HTMLElement | null = null;
  let surReponse: Parameters<DepsGrille['ecouter']>[0] | null = null; // ACAL837 — la grille des mois lit chaque réponse

  /** Le nom du champ refusé ramené à sa saisie (`factures.hiver_mad` → `factures`). */
  function racineChamp(champ: string): string {
    const r = champ.split(/[.[]/)[0];
    return refusEls.has(r) ? r : '';
  }
  function effacerRefus() {
    for (const el of refusEls.values()) { el.textContent = ''; el.hidden = true; }
    if (refusGeneralEl) { refusGeneralEl.textContent = ''; refusGeneralEl.hidden = true; }
  }
  /** Le refus (décodé par la page hôte, `refusServeur`) affiché SOUS le champ qu'il nomme. */
  function afficherRefus(refus: RefusPropositionConsommation | null | undefined) {
    effacerRefus();
    const champs = refus && typeof refus === 'object' && refus.champs ? refus.champs : {};
    let place = false;
    for (const [champ, motif] of Object.entries(champs)) {
      const el = refusEls.get(racineChamp(champ));
      if (!el || typeof motif !== 'string') continue;
      el.textContent = motif;
      el.hidden = false;
      place = true;
    }
    if (!place && refusGeneralEl) {
      const msg = refus && typeof refus.message === 'string' && refus.message ? refus.message : '';
      refusGeneralEl.textContent = msg || 'Proposition du serveur indisponible : estimation (barème indicatif) conservée.';
      refusGeneralEl.hidden = false;
    }
  }
  /** La provenance des kWh affichés : barème société (servis) ou estimation indicative. */
  function renderNoteBareme() {
    if (!noteEl) return;
    const servi = kwhServi();
    noteEl.textContent = servi != null
      ? `${fmtInt(Math.round(servi))} kWh/an — barème société`
      : 'estimation (barème indicatif)';
    noteEl.dataset.bareme = servi != null ? 'societe' : 'estimation';
    if (servi != null && dom.billKwhEl) dom.billKwhEl.textContent = `${fmtInt(Math.round(servi))} kWh`;
  }

  /** Applique une proposition servie : UNE écriture du ctx, celle de l'hydratation. */
  function appliquerProposition(rep: PropositionConsommation): boolean {
    const h = hydratationDeProposition(rep);
    // R56 n° 3 — l'année n'est pas mesurée : elle est estimée à partir des mois SAISIS (`source: 'facture'`
    // dans `mois[]`, servi). Le nombre est celui du serveur ; sans `mois[]`, aucune phrase.
    const nSaisis = Array.isArray(rep?.mois) ? rep.mois.filter((m) => m.source === 'facture').length : 0;
    moisSaisis = nSaisis;
    const phraseMois = nSaisis > 0 && nSaisis < 12 ? `Année estimée à partir de ${nSaisis} mois saisi${nSaisis > 1 ? 's' : ''}.` : '';
    if (avisEl) avisEl.textContent = [phraseMois, ...(Array.isArray(rep?.avertissements) ? rep.avertissements : [])].filter(Boolean).join(' ');
    if (!h) return false;
    appliquerHydratationAuCtx(ctx, h);
    // La courbe servie se lit comme une courbe RELUE : aucun geste depuis, jamais recomposée.
    ctx.consGesteSession = false;
    cibleRelue = undefined;
    kwhPropose = typeof rep.kwh_annuel === 'number' && Number.isFinite(rep.kwh_annuel) ? rep.kwh_annuel : null;
    renderNoteBareme();
    renderConsumption();
    return true;
  }

  async function proposer(corps: CorpsPropositionConsommation): Promise<boolean> {
    if (typeof proposerOpt !== 'function') return false;
    const n = ++jeton;
    effacerRefus();
    try {
      const rep = await proposerOpt(corps);
      if (n !== jeton) return false; // une saisie plus récente a pris la main
      const ok = appliquerProposition(rep);
      surReponse?.(rep);
      return ok;
    } catch (refus) {
      if (n !== jeton) return false;
      afficherRefus(refus as RefusPropositionConsommation);
      surReponse?.(null, refus as RefusPropositionConsommation);
      return false;
    }
  }

  /** Le corps de base (sans Ramadan) augmenté du Ramadan coché. */
  function avecRamadan(base: CorpsPropositionConsommation, actif: boolean, jour: string): CorpsPropositionConsommation {
    return actif ? { ...base, ramadan: { actif: true, jour } } : base;
  }

  /** ACAL780 — charges à venir, dans le conteneur `[data-cons-charges]` (niveau expert seulement). */
  let rafraichirCharges: (() => void) | null = null;
  function monterChargesDuPanneau() {
    const hote = document.querySelector<HTMLElement>('[data-cons-charges]');
    if (!hote) return;
    const { rafraichir } = monterChargesAvenir(hote, {
      lire: () => ctx.consCharges ?? releireCharges(ctx.documentRelu?.consumption),
      ecrire: (liste) => { ctx.consCharges = liste; renderApplianceList(); },
    });
    rafraichirCharges = () => { poserVisibiliteCharges(hote); rafraichir(); };
    rafraichirCharges();
  }

  /** Monte les commandes du panneau. Option absente (pages publiques) : rien ne change. */
  function monterProposition() {
    const { consPanelEl, billEl } = dom;
    if (proposerOpt === undefined || !consPanelEl) return;
    noteEl = document.createElement('p');
    noteEl.className = 'text-xs text-lune-faint';
    noteEl.setAttribute('data-cons-bareme', '');
    consPanelEl.prepend(noteEl);
    renderNoteBareme();
    if (typeof proposerOpt !== 'function') return; // `null` : estimation seule
    const bloc = document.createElement('div');
    bloc.setAttribute('data-cons-proposer', '');
    bloc.className = 'space-y-2';
    const refus = (cle: string) =>
      `<p data-refus-champ="${cle}" hidden role="alert" class="text-xs text-red-300"></p>`;
    bloc.innerHTML = `
      <label class="block text-xs text-lune-faint">Classe tarifaire
        <select data-cons-classe class="ml-2"><option value="">— à saisir —</option>${CLASSES_TARIFAIRES
          .map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
      ${refus('classe')}
      <button type="button" data-cons-action="lead" class="btn-ghost text-xs">Reprendre du lead</button>
      <label class="block text-xs text-lune-faint">Importer une courbe CSV
        <input type="file" accept=".csv,text/csv,text/plain" data-cons-csv class="ml-2" /></label>
      ${refus('csv')}
      <label class="block text-xs text-lune-faint"><input type="checkbox" data-cons-ramadan /> Ramadan
        <input type="date" data-cons-ramadan-jour aria-label="Jour du Ramadan" class="ml-2" /></label>
      ${refus('ramadan')}
      <p data-cons-refus hidden role="alert" class="text-xs text-red-300"></p>
      <p data-cons-avertissements class="text-xs text-lune-faint"></p>`;
    consPanelEl.insertBefore(bloc, noteEl.nextSibling);
    for (const cle of ['classe', 'csv', 'ramadan']) {
      const el = bloc.querySelector<HTMLElement>(`[data-refus-champ="${cle}"]`);
      if (el) refusEls.set(cle, el);
    }
    // Le refus d'une facture s'affiche sous la facture elle-même.
    if (billEl) {
      const el = document.createElement('p');
      el.setAttribute('data-refus-champ', 'factures');
      el.setAttribute('role', 'alert');
      el.className = 'text-xs text-red-300';
      el.hidden = true;
      billEl.insertAdjacentElement('afterend', el);
      refusEls.set('factures', el);
    }
    refusGeneralEl = bloc.querySelector<HTMLElement>('[data-cons-refus]');
    avisEl = bloc.querySelector<HTMLElement>('[data-cons-avertissements]');
    const classeEl = bloc.querySelector<HTMLSelectElement>('[data-cons-classe]');
    const ramadanEl = bloc.querySelector<HTMLInputElement>('[data-cons-ramadan]');
    const jourEl = bloc.querySelector<HTMLInputElement>('[data-cons-ramadan-jour]');
    const classe = () => (classeEl?.value ? { classe: classeEl.value } : {});
    const lancer = (base: CorpsPropositionConsommation) => {
      dernierCorps = base;
      void proposer(avecRamadan(base, Boolean(ramadanEl?.checked), jourEl?.value ?? ''));
    };
    monterGrilleFactures(bloc, { lancer, classe: () => classeEl?.value ?? '', ecouter: (f) => { surReponse = f; }, factures: liaisonFactures(ctx),
      lireFacture: ctx.opts?.lireFactureConsommation }); // ACAL837 + ACAL840 (photo : absente sans option)
    monterChargesDuPanneau(); // ACAL780
    bloc.querySelector('[data-cons-action="lead"]')?.addEventListener('click', () =>
      lancer({ source: 'lead', ...classe() }));
    bloc.querySelector<HTMLInputElement>('[data-cons-csv]')?.addEventListener('change', async (e) => {
      const fichier = (e.target as HTMLInputElement).files?.[0];
      if (!fichier) return;
      lancer({ source: 'csv', csv: { contenu: await fichier.text() } });
    });
    const surRamadan = () => lancer(dernierCorps ?? { source: 'lead', ...classe() });
    ramadanEl?.addEventListener('change', surRamadan);
    jourEl?.addEventListener('change', () => { if (ramadanEl?.checked) surRamadan(); });
    // Une facture saisie : les kWh viennent du serveur (barème société) — débouncé.
    let minuterie: ReturnType<typeof setTimeout> | null = null;
    billEl?.addEventListener('input', () => {
      kwhPropose = null; // l'estimation reprend tant que le serveur n'a pas répondu
      ++jeton;
      renderNoteBareme();
      if (minuterie != null) clearTimeout(minuterie);
      minuterie = setTimeout(() => {
        minuterie = null;
        const mad = monthlyBill();
        if (mad <= 0) return;
        const cl = classeEl?.value;
        lancer({ source: 'factures', factures: { hiver_mad: mad, ...(cl ? { classe: cl } : {}) } });
      }, 600);
    });
  }

  function wire() {
    monterProposition(); // ACAL311
    const {
      consToggleEl, consPanelEl, applKindEl, applAcEl, applEvEl, acBtuEl, acEerEl, acHoursEl,
      acWattsEl, applAddEl, evKmEl, evKwEl, evHoursEl, applNoteEl, applListEl, consRecalEl,
      consResetEl, consInputsEl, consGraphEl, consSeasonalToggleEl, consSummerFactorEl,
      consWinterFactorEl,
    } = dom;

    populateConsSelects();

    // Ouvrir / fermer le panneau d'affinage.
    consToggleEl?.addEventListener('click', () => {
      ctx.consMode = !ctx.consMode;
      consToggleEl.setAttribute('aria-expanded', String(ctx.consMode));
      if (consPanelEl) consPanelEl.hidden = !ctx.consMode;
      renderConsumption();
    });

    // Saisie / preset spécifiques selon l'appareil choisi.
    function syncApplianceInputs() {
      const kind = applKindEl?.value ?? '';
      if (applAcEl) applAcEl.hidden = kind !== 'clim';
      if (applEvEl) applEvEl.hidden = kind !== 'ev';
      if (kind === 'clim') refreshAcWatts();
    }
    applKindEl?.addEventListener('change', syncApplianceInputs);
    syncApplianceInputs();

    function readNum(el: HTMLInputElement | null, fallback: number): number {
      const v = parseFloat((el?.value ?? '').replace(',', '.'));
      return Number.isFinite(v) && v > 0 ? v : fallback;
    }

    function refreshAcWatts() {
      const btu = readNum(acBtuEl as unknown as HTMLInputElement, 9000);
      const eer = readNum(acEerEl, AC_EER_DEFAULT_NON_INVERTER);
      const hours = readNum(acHoursEl, 6);
      const watts = acWattsFromBtu(btu, eer);
      const kwh = kwhFromWattsHours(watts, hours);
      if (acWattsEl) acWattsEl.textContent = `≈ ${fmtInt(Math.round(watts))} W · ${fmt1(kwh)} kWh/j`;
    }
    acBtuEl?.addEventListener('change', refreshAcWatts);
    acEerEl?.addEventListener('input', refreshAcWatts);
    acHoursEl?.addEventListener('input', refreshAcWatts);

    // Ajouter un appareil → recompose la courbe et recompute tout.
    applAddEl?.addEventListener('click', () => {
      const kind = applKindEl?.value ?? '';
      let appliance: Appliance | null = null;
      if (kind === 'clim') {
        const btu = readNum(acBtuEl as unknown as HTMLInputElement, 9000);
        const eer = readNum(acEerEl, AC_EER_DEFAULT_NON_INVERTER);
        const hours = readNum(acHoursEl, 6);
        const watts = acWattsFromBtu(btu, eer);
        // W84 — le créneau respecte les HEURES SAISIES (slotEndHour) au lieu d'un 13–23 codé
        // en dur qui étalait une clim « 3 h » sur 10 h (forme d'autoconso faussée).
        const startHour = 13;
        appliance = { kind: 'clim', label: `Climatisation ${fmtInt(btu)} BTU`, dailyKwh: kwhFromWattsHours(watts, hours), startHour, endHour: slotEndHour(startHour, hours), billing: 'onTop' };
      } else if (kind === 'ev') {
        const km = parseFloat((evKmEl?.value ?? '').replace(',', '.'));
        const hours = readNum(evHoursEl, 3);
        let kwh: number;
        if (Number.isFinite(km) && km > 0) {
          kwh = evKwhFromDistance(km, EV_KWH_PER_100KM_DEFAULT);
        } else {
          const kw = readNum(evKwEl as unknown as HTMLInputElement, 7.4);
          kwh = kwhFromWattsHours(kw * 1000, hours);
        }
        // W84 — créneau VE depuis les heures saisies (slotEndHour), pas le 11–15 codé en dur.
        const startHour = 11;
        appliance = { kind: 'ev', label: 'Recharge voiture électrique', dailyKwh: kwh, startHour, endHour: slotEndHour(startHour, hours), billing: 'onTop' };
      } else if (kind === 'autre') {
        appliance = { kind: 'autre', label: `Autre appareil ${++ctx.consApplCounter}`, dailyKwh: 1, startHour: 18, endHour: 22, billing: 'onTop' };
      } else {
        const t = APPLIANCE_TYPICALS.find((x) => x.kind === kind);
        if (t) appliance = applianceFromTypical(t);
      }
      if (!appliance) return;
      ctx.consAppliances.push(appliance);
      horodaterGeste(); // ACAL31
      ctx.consHandEdited = false; // un nouvel appareil recompose la courbe (l'override manuel est repris)
      if (applNoteEl) applNoteEl.textContent = `${appliance.label} ajouté (${fmt1(appliance.dailyKwh)} kWh/j).`;
      renderConsumption();
    });

    // Bascule « en plus » ↔ « déjà compris » et suppression d'un appareil (délégation).
    applListEl?.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const toggle = t.closest<HTMLElement>('[data-appl-toggle]');
      const del = t.closest<HTMLElement>('[data-appl-del]');
      if (toggle) {
        const i = parseInt(toggle.dataset.applToggle ?? '', 10);
        const a = ctx.consAppliances[i];
        if (a) {
          a.billing = a.billing === 'onTop' ? 'inBill' : 'onTop';
          horodaterGeste(); // ACAL31
          ctx.consHandEdited = false;
          renderConsumption();
        }
      } else if (del) {
        const i = parseInt(del.dataset.applDel ?? '', 10);
        if (i >= 0 && i < ctx.consAppliances.length) {
          ctx.consAppliances.splice(i, 1);
          horodaterGeste(); // ACAL31
          ctx.consHandEdited = false;
          renderConsumption();
        }
      }
    });

    // « Recaler sur ma facture » (W83) : remet le total de la courbe ÉDITÉE à la cible
    // facture + Σ « en plus ». L'ancienne version recalait sur la SEULE facture, EFFAÇANT
    // l'énergie des appareils « en plus » (clim/VE neufs pas encore dans la facture) — le
    // recalage ne doit que reproportionner la FORME, jamais supprimer cette énergie légitime.
    consRecalEl?.addEventListener('click', () => {
      ctx.consCurve = rescaleToDaily(ctx.consCurve, billDailyKwh() + onTopDailyKwh() + repliLeadDailyKwh());
      horodaterGeste(); // ACAL31
      ctx.consHandEdited = true; // c'est un override manuel recalé
      renderConsumption();
    });

    // « Réinitialiser la courbe » (W83) : efface l'override manuel et RECONSTRUIT la courbe
    // depuis le socle facture + appareils composés — la forme calculée est ainsi RESTAURABLE
    // après n'importe quelle édition à la main.
    consResetEl?.addEventListener('click', () => {
      horodaterGeste(); // ACAL31
      ctx.consHandEdited = false;
      rebuildConsCurve();
      renderConsumption();
    });

    // W95 — bascule du profil saisonnier (été ≠ hiver). Active/désactive l'intégrale 12 mois
    // saisonnière qui change HONNÊTEMENT l'autoconsommation annuelle.
    consSeasonalToggleEl?.addEventListener('click', () => {
      ctx.consSeasonal = !ctx.consSeasonal;
      horodaterGeste(); // ACAL31
      renderConsumption();
    });

    // W95 — facteurs été/hiver (jamais rejetés ; tout nombre fini > 0 accepté, sinon neutre 1).
    function readFactor(el: HTMLInputElement | null): number {
      const v = parseFloat((el?.value ?? '').replace(',', '.'));
      return Number.isFinite(v) && v > 0 ? v : 1;
    }
    consSummerFactorEl?.addEventListener('input', () => {
      ctx.consSummerFactor = readFactor(consSummerFactorEl);
      horodaterGeste(); // ACAL31
      renderConsumptionSummaryOnly();
    });
    consWinterFactorEl?.addEventListener('input', () => {
      ctx.consWinterFactor = readFactor(consWinterFactorEl);
      horodaterGeste(); // ACAL31
      renderConsumptionSummaryOnly();
    });

    // Saisie numérique des heures (délégation sur le conteneur).
    consInputsEl?.addEventListener('input', (e) => {
      const inp = e.target as HTMLInputElement;
      const h = parseInt(inp.dataset.hour ?? '', 10);
      if (!Number.isFinite(h) || h < 0 || h >= HOURS_PER_DAY) return;
      const v = parseFloat((inp.value || '').replace(',', '.'));
      ctx.consCurve[h] = Number.isFinite(v) && v >= 0 ? v : 0;
      horodaterGeste(); // ACAL31
      ctx.consHandEdited = true;
      // On ne re-rend pas la saisie (curseur), seulement le reste de la synthèse.
      renderConsGraph();
      renderConsumptionSummaryOnly();
    });

    // Glissé d'une barre du graphe de conso (pointer) — fallback tactile + tap.
    let consDragHour: number | null = null;
    function hourFromEvent(target: EventTarget | null): number | null {
      const rect = (target as HTMLElement | null)?.closest<HTMLElement>('[data-hour]');
      if (!rect) return null;
      const h = parseInt(rect.dataset.hour ?? '', 10);
      return Number.isFinite(h) ? h : null;
    }
    function valueFromPointer(clientY: number): number {
      if (!consGraphEl) return 0;
      const box = consGraphEl.getBoundingClientRect();
      const H = 160;
      const padTop = 8;
      const padBottom = 16;
      const plotH = H - padTop - padBottom;
      // Position relative dans le SVG (viewBox 0..160 en Y).
      const yViewBox = ((clientY - box.top) / box.height) * H;
      const frac = Math.max(0, Math.min(1, (H - padBottom - yViewBox) / plotH));
      const prod = productionHourly();
      const maxC = ctx.consCurve.reduce((m, v) => Math.max(m, v), 0);
      const maxP = prod.reduce((m, v) => Math.max(m, v), 0);
      // Même plancher d'échelle que renderConsGraph (1e-6) : sinon le glissé et le dessin
      // des barres utilisent deux échelles différentes et la barre saisie ne suit pas le doigt.
      const max = Math.max(maxC, maxP, 1e-6);
      return frac * max;
    }
    consGraphEl?.addEventListener('pointerdown', (e) => {
      const h = hourFromEvent(e.target);
      if (h == null) return;
      consDragHour = h;
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      ctx.consCurve[h] = valueFromPointer(e.clientY);
      horodaterGeste(); // ACAL31
      ctx.consHandEdited = true;
      renderConsGraph();
      renderConsumptionSummaryOnly();
      e.preventDefault();
    });
    consGraphEl?.addEventListener('pointermove', (e) => {
      if (consDragHour == null) return;
      ctx.consCurve[consDragHour] = valueFromPointer(e.clientY);
      renderConsGraph();
      renderConsumptionSummaryOnly();
    });
    const endConsDrag = () => {
      if (consDragHour == null) return;
      consDragHour = null;
      renderConsInputs(); // resynchronise la saisie numérique après un glissé
      renderConsumption();
    };
    consGraphEl?.addEventListener('pointerup', endConsDrag);
    consGraphEl?.addEventListener('pointercancel', endConsDrag);
    // Clavier (mouvement réduit / accessibilité) : ↑/↓ ajuste la barre focalisée.
    consGraphEl?.addEventListener('keydown', (e) => {
      const h = hourFromEvent(e.target);
      if (h == null) return;
      const step = e.shiftKey ? 0.5 : 0.1;
      if (e.key === 'ArrowUp') ctx.consCurve[h] += step;
      else if (e.key === 'ArrowDown') ctx.consCurve[h] = Math.max(0, ctx.consCurve[h] - step);
      else return;
      horodaterGeste(); // ACAL31
      ctx.consHandEdited = true;
      e.preventDefault();
      renderConsGraph();
      renderConsInputs();
      renderConsumptionSummaryOnly();
    });
  }

  return {
    billDailyKwh,
    productionHourly,
    rebuildConsCurve,
    applyConsumptionToSizing,
    garderLaPose,
    renderConsGraph,
    renderConsInputs,
    renderConsumption,
    renderApplianceList,
    renderConsumptionSummaryOnly,
    rafraichirCharges: () => rafraichirCharges?.(), // ACAL780 (lot 62)
    wire,
    kwhServi, // ACAL311
    proposer, // ACAL311
  };
}
