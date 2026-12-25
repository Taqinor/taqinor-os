/**
 * CERVEAU V8 de l'estimateur (preview privé /preview/toiture-3d-pro-11). Module PUR,
 * testé (tests/estimatorBrainV8.test.ts), sans DOM, sans carte, sans dépendance
 * nouvelle. COMPOSE sur V2 (production/économies) et V3 (pavage AFFLEURANT
 * `packFlushPlane`), SANS en modifier UN OCTET — pro-3..pro-10 restent intacts.
 *
 * V8 = l'OPTIMISEUR CONTRAINT VIVANT pour TOIT EN PENTE / TUILES, jumeau de V7 (toit
 * plat, W34) avec exactement DEUX différences imposées par la physique de la pose
 * affleurante :
 *
 *  1. PAS d'axe INCLINAISON — un panneau affleurant a pour inclinaison la PENTE du
 *     toit, fixée par la toiture (jamais optimisée).
 *  2. ORIENTATION verrouillée sur « aligné toit » — un panneau affleurant ne peut être
 *     tourné plein sud ni mis en tente Est-Ouest : ces orientations sont PHYSIQUEMENT
 *     impossibles ici (omises). L'azimut = la FACE du pan, fixée par la toiture.
 *
 *  Les axes LIBRES en pente sont donc : la POSE (portrait / paysage), la MARGE de rive
 *  (garder / pleine rive) et la cible « panneaux nécessaires ». Tout le reste est
 *  identique à V7 : verrouiller un axe le TIENT et re-résout les autres axes AUTO pour
 *  maximiser la génération ; les verrous s'accumulent ; chaque axe montre sa valeur
 *  « Recommandé » (axe libéré, autres verrous tenus) ; le plafond « besoin » est
 *  toujours respecté (posé = min(besoin, ce qui tient)).
 *
 *  PRODUCTION = PVGIS au SEUL couple (pente, face) pour le GPS EXACT, pose
 *  `mountingplace='building'` (affleurant → moins ventilé → rendement légèrement plus
 *  bas, honnête pour un toit hors sud / hors inclinaison optimale). Repli gracieux sur
 *  la table committée (« estimé ») si PVGIS est injoignable. JAMAIS un devis.
 */
import { type LngLat } from './roof';
import { PERIMETER_SETBACK_M, cotesDePavage, retraitsSaisis, type Panel2Module, type PerimeterSetbacks } from './roofPro2';
import {
  PANEL2_WATT,
  type TariffGrid,
  annualSavingsMad,
  billToAnnualKwh,
  neededPanelsForTarget,
  tariffForCity,
} from './estimatorBrainV2';
import {
  flushPlaneYield,
  packFlushPlane,
  type AxisOrient,
  type FlushGrid,
  type FlushPack,
} from './estimatorBrainV3';
import { type YieldSource } from './estimatorBrainV6';
import { productionFields, type EvalProductionSourced } from './estimatorBrainCommun';
import { anneauPosableParArete } from './estimatorBrainV7'; // CALX95 câblage

export { PANEL2_WATT };
export type { YieldSource };

import { contourRentrant } from './remplissageAiles';
const EVAL_EPS = 1e-6;

/** Pose des panneaux (axe libre). */
export type PitchedLayoutAxis = AxisOrient | 'mixed'; // 'mixed' : pose par ailes d'un L / T (lot 69)
/** Marge de rive (axe libre). */
export type PitchedMarginAxis = 'keep' | 'remove';
/** Rendement spécifique PVGIS (kWh/kWc/an) du plan (pente, face), pose 'building'. */
export type PitchedYieldFn = (pitchDeg: number, facingAzimuthDeg: number) => number | null;

/** Verrous courants : axe absent = AUTO (re-résolu), axe présent = tenu fixe. */
export interface PitchedLocks {
  layout?: PitchedLayoutAxis;
  margin?: PitchedMarginAxis;
  need?: number;
  /**
   * L2 — ADDITIF, absent/false = comportement historique INCHANGÉ (repli « remplir ce
   * qui tient » quand `need` est absent — l'estimateur/lead public). Quand vrai (posé
   * par l'appelant DEVIS quand la cible vendue vaut zéro, `need` alors absent), le
   * besoin effectif nul est traité comme une CIBLE IMPOSÉE plutôt qu'une absence de
   * contrainte : `evalPitched` pose 0 panneau au lieu de retomber sur `fitCount`. Un
   * devis sans ligne panneau n'invente jamais un calepinage.
   */
  needImposedZero?: boolean;
}

export interface PitchedLiveEval extends EvalProductionSourced {
  layout: PitchedLayoutAxis;
  margin: PitchedMarginAxis;
  /** Pavage affleurant (pour le rendu 3D) et la grille de la pose retenue. */
  pack: FlushPack;
  grid: FlushGrid;
  layoutLabel: string;
  marginLabel: string;
  label: string;
}

const LAYOUT_FR: Record<PitchedLayoutAxis, string> = { portrait: 'portrait', landscape: 'paysage', mixed: 'mixte' };
const MARGIN_FR: Record<PitchedMarginAxis, string> = { keep: 'marge gardée', remove: 'pleine rive' };

/** W48 — n'accepte qu'un rendement FINI ≥ 0 (rejette NaN/Infinity/négatif). */
const safeYield = (v: number): number => (Number.isFinite(v) && v >= 0 ? v : 0);

/** Rendement résolu pour le plan (pente, face) : PVGIS si dispo/valide, sinon table.
 *  W48 — la table elle-même peut rendre NaN sur une pente/face NaN (entrée adverse) :
 *  on borne le repli « estimé » à un nombre FINI ≥ 0 pour ne JAMAIS propager NaN/Infinity
 *  dans annualKwh. Le yieldFn (PVGIS) reste rejeté s'il n'est pas fini > 0 → repli table. */
function resolvePitchedYield(
  yieldFn: PitchedYieldFn | undefined,
  latitudeDeg: number,
  pitchDeg: number,
  facingAzimuthDeg: number,
): { value: number; source: YieldSource } {
  if (yieldFn) {
    const v = yieldFn(pitchDeg, facingAzimuthDeg);
    if (v != null && Number.isFinite(v) && v > 0) return { value: v, source: 'pvgis' };
  }
  return { value: safeYield(flushPlaneYield(latitudeDeg, pitchDeg, facingAzimuthDeg)), source: 'estimate' };
}

/**
 * `a` meilleure que `b` ? Énergie POSÉE d'abord (encode l'adéquation, plafonné au
 * besoin), puis moins de matériel, garder la marge, portrait. Départages déterministes.
 */
export function betterPitched(a: PitchedLiveEval, b: PitchedLiveEval): boolean {
  if (a.annualKwh > b.annualKwh + EVAL_EPS) return true;
  if (a.annualKwh < b.annualKwh - EVAL_EPS) return false;
  if (a.placedCount !== b.placedCount) return a.placedCount < b.placedCount;
  if (a.margin !== b.margin) return a.margin === 'keep';
  return a.layout === 'portrait' && b.layout !== 'portrait';
}

interface PitchedCtx {
  ring: LngLat[];
  latitudeDeg: number;
  pitchDeg: number;
  facingAzimuthDeg: number;
  target: number;
  effectiveNeed: number;
  /** L2 — voir `PitchedLocks.needImposedZero` : besoin nul IMPOSÉ (jamais un repli
   *  « remplir ce qui tient »). Défaut false = comportement historique inchangé. */
  needImposedZero: boolean;
  obstructions: LngLat[][];
  /** W109 — débord panneaux autorisé au-delà de la rive (m). 0 → calepinage inchangé. */
  overhangM: number;
  /** PV61 — dégagement (m) par obstruction (même ordre que `obstructions`). */
  obstructionClearancesM?: number[];
  /** PV63 — retraits de rive séparés quand la marge est gardée. */
  setbacksM?: Partial<PerimeterSetbacks>;
  /** CALX109 câblage — module POSÉ (cotes + puissance). Absent ⇒ module par défaut. */
  module?: Panel2Module;
  tariff: TariffGrid;
  yieldFn: PitchedYieldFn | undefined;
  packCache: Map<string, FlushPack>;
}

function evalPitched(ctx: PitchedCtx, layout: PitchedLayoutAxis, margin: PitchedMarginAxis): PitchedLiveEval {
  const setbackM = margin === 'keep' ? PERIMETER_SETBACK_M : 0;
  // PV63 — marge gardée : les trois retraits saisis ; pleine rive : tout à zéro.
  const setbacksM: Partial<PerimeterSetbacks> | undefined =
    margin === 'keep' ? ctx.setbacksM : { lateralM: 0, extremityM: 0, parapetM: 0 };
  const sbKey = setbacksM ? `${setbacksM.lateralM ?? ''}/${setbacksM.extremityM ?? ''}/${setbacksM.parapetM ?? ''}` : '';
  // W109 — overhangM entre dans la clé de cache (sinon deux solves d'overhang différents
  // entreraient en collision). overhangM=0 → même clé/pavage qu'avant (rétro-compatible).
  const key = `${Math.round(setbackM * 1000)}|${Math.round(ctx.overhangM * 1000)}|${sbKey}`;
  let pack = ctx.packCache.get(key);
  if (!pack) {
    pack = packFlushPlane(
      { ring: ctx.ring, pitchDeg: ctx.pitchDeg, facingAzimuthDeg: ctx.facingAzimuthDeg, obstructions: ctx.obstructions },
      // CALX109 câblage — les VRAIES cotes du module posé entrent dans le pavage AFFLEURANT :
      // un module plus grand loge moins de rangées, et son `kwc` suit SA puissance. Absent ⇒
      // module par défaut ⇒ pavage en pente inchangé, octet pour octet.
      { setbackM, overhangM: ctx.overhangM, obstructionClearancesM: ctx.obstructionClearancesM, setbacksM, module: ctx.module }, // PV61 + PV63 + CALX109
    );
    ctx.packCache.set(key, pack);
  }
  const grid = layout === 'mixed' ? pack.mixed ?? pack.best : layout === 'portrait' ? pack.portrait : pack.landscape;
  // W48 — borne défensive : un pavage ne rend JAMAIS un compte négatif/non entier/NaN.
  const fitCount = Number.isFinite(grid.count) && grid.count > 0 ? Math.floor(grid.count) : 0;
  // Pan orienté nord : on ne pose RIEN (honnêteté — surplus nord non rentable). Posé =
  // min(besoin, ce qui tient) ≤ besoin, plafond TOUJOURS respecté, jamais < 0.
  // L2 — `needImposedZero` : besoin nul IMPOSÉ (devis sans ligne panneau) ≠ absence de
  // besoin (repli historique `fitCount`, mode lead/estimateur) — on pose 0.
  const placedCount = pack.northFacing
    ? 0
    : ctx.effectiveNeed > 0
      ? Math.max(0, Math.min(ctx.effectiveNeed, fitCount))
      : ctx.needImposedZero
        ? 0
        : fitCount;
  const perKwcPanel = fitCount > 0 && Number.isFinite(grid.kwc) ? grid.kwc / fitCount : cotesDePavage(ctx.module).watt / 1000;
  const kwc = placedCount * perKwcPanel;
  const y = resolvePitchedYield(ctx.yieldFn, ctx.latitudeDeg, ctx.pitchDeg, ctx.facingAzimuthDeg);
  // W48 — y.value est déjà borné fini ≥ 0 (safeYield) ; on reborne le produit par sûreté.
  const annualKwh = safeYield(kwc * y.value);
  const savings = annualSavingsMad(annualKwh, ctx.target, ctx.tariff);
  return {
    layout,
    margin,
    fitCount,
    placedCount,
    kwc,
    ...productionFields({ kwh: annualKwh, perPanelYield: y.value, source: y.source }, ctx.target, savings),
    pack,
    grid,
    layoutLabel: LAYOUT_FR[layout],
    marginLabel: MARGIN_FR[margin],
    label: `Pente · ${LAYOUT_FR[layout]} · ${MARGIN_FR[margin]}`,
  };
}

function layoutCandidates(locked: PitchedLayoutAxis | undefined): PitchedLayoutAxis[] {
  return locked ? [locked] : ['portrait', 'landscape'];
}
function marginCandidates(locked: PitchedMarginAxis | undefined, setbacksM?: Partial<PerimeterSetbacks>): PitchedMarginAxis[] {
  return locked ? [locked] : retraitsSaisis(setbacksM) ? ['keep'] : ['keep', 'remove']; // ACAL1902
}

function solvePitchedConstrained(ctx: PitchedCtx, locks: PitchedLocks): { winner: PitchedLiveEval; rows: PitchedLiveEval[] } {
  let winner: PitchedLiveEval | null = null;
  const rows: PitchedLiveEval[] = [];
  for (const layout of layoutCandidates(locks.layout)) {
    for (const margin of marginCandidates(locks.margin, ctx.setbacksM)) {
      const e = evalPitched(ctx, layout, margin);
      rows.push(e);
      if (!winner || betterPitched(e, winner)) winner = e;
    }
  }
  // Lot 69 — L / T : la pose par ailes, sur la SEULE marge gagnante (le pavage coûte cher), et jamais moins au résultat.
  if (!locks.layout && contourRentrant(ctx.ring)) {
    const e = evalPitched(ctx, 'mixed', winner!.margin);
    if (e.pack.mixed) {
      rows.push(e);
      if (e.placedCount >= winner!.placedCount && e.annualKwh >= winner!.annualKwh && betterPitched(e, winner!)) winner = e;
    }
  }
  return { winner: winner!, rows };
}

export interface PitchedSolveOptions {
  city?: string;
  /** Rendement spécifique PVGIS (kWh/kWc/an) du plan (pente, face), pose 'building'. */
  yieldFn?: PitchedYieldFn;
  /** W109 — débord panneaux autorisé au-delà de la rive (m). Défaut 0 → calepinage inchangé. */
  overhangM?: number;
  /** PV61 — dégagement (m) par obstruction (même ordre que `obstructions`). Absent → uniforme. */
  obstructionClearancesM?: number[];
  /** PV63 — retraits de rive séparés (latéral / extrémité / acrotère) quand la marge est gardée. */
  setbacksM?: Partial<PerimeterSetbacks>;
  /**
   * CALX95 câblage — retrait PROPRE à certaines arêtes du contour (table `rang du segment
   * → mètres`, telle que `roofSetbackEdge.supplementsParArete` la produit depuis
   * `zones[].edges[].retraitM`, CALX81), EN SUPPLÉMENT des retraits de CATÉGORIE. Absente
   * ou sans entrée exploitable → anneau posable = contour tracé, balayage IDENTIQUE à
   * aujourd'hui. Le découpage est celui de `anneauPosableParArete` (V7), importé ici.
   */
  retraitsParAreteM?: Readonly<Record<number, number>>;
  /**
   * CALX109 câblage — LE MODULE POSÉ sur ce pan, tel que `roofPro11/moduleSelect.cotesPourPan`
   * le tire du catalogue de la société (`{longM, courtM, epaisM, watt}`). Ses cotes remplacent
   * celles du module par défaut DANS le pavage affleurant, et sa puissance celle qui sert au
   * kWc. Absent ⇒ balayage en pente et chiffres IDENTIQUES à ceux d'aujourd'hui, octet pour
   * octet (`JSON.stringify`). Jumeau exact de `LiveSolveOptions.module` (V7, toit plat).
   */
  module?: Panel2Module;
}

export interface PitchedLiveResult {
  target: number;
  neededPanels: number;
  effectiveNeed: number;
  pitchDeg: number;
  facingAzimuthDeg: number;
  offSouthDeg: number;
  /**
   * Aire VRAIE du pan (m²) = projetée / cos(pente) — relais du pack gagnant. Un toit
   * en pente paraît plus petit vu du ciel ; on expose ici sa surface réelle de versant.
   */
  slopeAreaM2: number;
  /** Aire VRAIE utile du pan (m²) = utile projetée / cos(pente) — relais du pack gagnant. */
  usableSlopeAreaM2: number;
  /** Pan orienté NORD : production quasi nulle → on ne pose rien (honnêteté). */
  northFacing: boolean;
  /**
   * W74 — AUCUNE config viable : tout le balayage pose 0 panneau / 0 kWh (pan trop petit
   * pour un seul panneau, ou contraint à néant) SANS être un pan nord. Distinct de
   * `northFacing` : ici le toit est simplement trop petit/contraint. L'UI doit afficher
   * un message honnête plutôt qu'un faux « 0 panneau gagnant ». Optionnel/rétro-compatible.
   */
  noViableConfig: boolean;
  winner: PitchedLiveEval;
  globalWinner: PitchedLiveEval;
  recommended: {
    layout: PitchedLayoutAxis;
    margin: PitchedMarginAxis;
    need: number;
  };
  /** Espace libre évalué (≤ 4 configs : pose × marge) pour le tableau comparatif. */
  rows: PitchedLiveEval[];
  roofLimited: boolean;
}

/**
 * Résolution VIVANTE de l'optimiseur contraint EN PENTE. Mêmes règles que V7 (toit
 * plat) ; seuls axes libres : pose + marge (+ cible besoin). Inclinaison = pente,
 * azimut = face — imposés. Production PVGIS (pente, face) pose 'building', repli table.
 */
export function solveLivePitched(
  ring: LngLat[],
  latitudeDeg: number,
  monthlyBillMad: number,
  pitchDeg: number,
  facingAzimuthDeg: number,
  obstructions: LngLat[][],
  locks: PitchedLocks,
  options: PitchedSolveOptions = {},
): PitchedLiveResult {
  const tariff = tariffForCity(options.city);
  const target = billToAnnualKwh(monthlyBillMad, tariff);
  // W72 — UNE seule source de rendement pour le cap « besoin » ET la production. En pente,
  // le couple (pente, face) est IMPOSÉ : on résout son rendement par panneau (PVGIS pose
  // 'building', repli table) et on dimensionne le cap « +10 % » sur CE rendement — la
  // couverture affichée vaut ~110 % au MÊME rendement que la production. Repli table si
  // PVGIS indisponible (perPanelYieldOverride non fini → neededPanelsForTarget retombe sur
  // la table au sud optimal).
  const planYield = resolvePitchedYield(options.yieldFn, latitudeDeg, pitchDeg, facingAzimuthDeg).value;
  const neededPanels = neededPanelsForTarget(target, latitudeDeg, planYield);
  const lockedNeed = locks.need != null && locks.need > 0 ? Math.round(locks.need) : undefined;
  const effectiveNeed = lockedNeed ?? neededPanels;

  const ctx: PitchedCtx = {
    // CALX95 câblage — l'anneau POSABLE (retraits d'arête déjà rognés) part au pavage
    // affleurant. Aucun retrait d'arête exploitable ⇒ c'est le contour tracé lui-même
    // (même référence) ⇒ balayage en pente inchangé.
    ring: anneauPosableParArete(ring, options.retraitsParAreteM),
    latitudeDeg,
    pitchDeg,
    facingAzimuthDeg,
    target,
    effectiveNeed,
    needImposedZero: locks.needImposedZero === true,
    obstructions,
    overhangM: Math.max(0, options.overhangM ?? 0),
    obstructionClearancesM: options.obstructionClearancesM, // PV61
    setbacksM: options.setbacksM, // PV63
    module: options.module, // CALX109 câblage — cotes RÉELLES du module posé
    tariff,
    yieldFn: options.yieldFn,
    packCache: new Map<string, FlushPack>(),
  };

  const { winner, rows } = solvePitchedConstrained(ctx, locks);
  const offSouthDeg = winner.pack.offSouthDeg;
  const slopeAreaM2 = winner.pack.slopeAreaM2;
  const usableSlopeAreaM2 = winner.pack.usableSlopeAreaM2;
  const northFacing = winner.pack.northFacing;
  // W74 — pan trop petit / contraint à néant SANS être nord : le gagnant ne loge AUCUN
  // panneau (fit 0 → 0 kWh). Distinct du pan nord (production quasi nulle par orientation).
  // L2 — `winner.annualKwh <= 0` ne prouve « non viable » QUE hors `needImposedZero` : en
  // devis-cible-zéro, annualKwh vaut 0 PARCE QUE `placedCount` est délibérément posé à 0
  // (le toit tient très bien des panneaux, le devis n'en vend juste aucun) — sans cette
  // garde le message « toit trop petit » serait FAUX. `fitCount <= 0` reste un fait
  // géométrique réel, jamais suppressible.
  const noViableConfig = !northFacing && (winner.fitCount <= 0 || (!ctx.needImposedZero && winner.annualKwh <= 0));

  // Optimum GLOBAL = axes libres, besoin dérivé de la facture (cible de « Réinitialiser »).
  let globalWinner = winner;
  if (locks.layout || locks.margin || effectiveNeed !== neededPanels) {
    const globalCtx: PitchedCtx = { ...ctx, effectiveNeed: neededPanels, packCache: new Map() };
    globalWinner = solvePitchedConstrained(globalCtx, {}).winner;
  }

  // « Recommandé » par axe : libère CET axe en tenant l'AUTRE verrou courant.
  const freed = (drop: 'layout' | 'margin'): PitchedLiveEval =>
    solvePitchedConstrained(ctx, { ...locks, [drop]: undefined, need: locks.need }).winner;

  return {
    target,
    neededPanels,
    effectiveNeed,
    pitchDeg,
    facingAzimuthDeg,
    offSouthDeg,
    slopeAreaM2,
    usableSlopeAreaM2,
    northFacing,
    noViableConfig,
    winner,
    globalWinner,
    recommended: {
      layout: freed('layout').layout,
      margin: freed('margin').margin,
      need: neededPanels,
    },
    rows,
    roofLimited: !northFacing && !noViableConfig && effectiveNeed > 0 && winner.placedCount < effectiveNeed,
  };
}
