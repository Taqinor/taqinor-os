/**
 * CERVEAU V7 de l'estimateur (preview privé /preview/toiture-3d-pro-10). Module PUR,
 * testé (tests/estimatorBrainV7.test.ts), sans DOM, sans carte, sans dépendance
 * nouvelle. COMPOSE sur V2 (calepinage + production) et V6 (grille d'inclinaison),
 * SANS en modifier UN OCTET — pro-3..pro-9 restent des baselines intactes.
 *
 * V7 = l'OPTIMISEUR CONTRAINT VIVANT pour TOIT PLAT. Là où pro-9 ne re-résolvait
 * qu'au clic sur « Optimum », V7 re-résout à CHAQUE changement d'option et fait
 * S'ACCUMULER les verrous :
 *
 *  - Chaque option visible est un AXE : orientation (plein sud / aligné toit /
 *    Est-Ouest), inclinaison (grille fine 0–35°), pose (portrait / paysage), marge de
 *    rive (garder / pleine rive) et la cible « panneaux nécessaires ».
 *  - État par défaut : TOUS les axes en AUTO → l'optimum global (chaque axe à sa
 *    meilleure valeur, marquée « Recommandé »).
 *  - VERROU : quand l'utilisateur fixe une valeur sur un axe, cet axe est VERROUILLÉ
 *    (« votre choix ») et on RE-RÉSOUT immédiatement tous les axes encore AUTO — en
 *    tenant chaque axe verrouillé fixe — pour MAXIMISER la génération annuelle totale.
 *  - Les verrous s'ACCUMULENT : un 2ᵉ verrou ne laisse flotter que les axes encore
 *    AUTO en tenant les DEUX ; etc.
 *  - « Recommandé » par axe = la valeur que CET axe prendrait s'il était libéré pendant
 *    que les autres verrous courants sont tenus — pour que l'utilisateur VOIE la valeur
 *    recommandée même quand il en choisit une autre, et ce qu'elle lui coûte.
 *
 *  « Génération la plus haute » = panneaux posés × kWc/panneau × le RENDEMENT SPÉCIFIQUE
 *  PVGIS (kWh/kWc/an) au GPS EXACT pour ce couple (inclinaison, azimut) — JAMAIS un
 *  facteur générique — avec panneaux posés = min(besoin, ce qui tient physiquement),
 *  donc le plafond « besoin » est TOUJOURS respecté (jamais sur-remplir un toit
 *  spacieux : le surplus n'est pas rémunéré au Maroc). Repli gracieux sur la table
 *  committée (« estimé ») si PVGIS est injoignable. JAMAIS un devis : une fourchette.
 */
import { memoireDuToit } from './memoireDuToit';
import { type LngLat } from './roof';
import { centroidLngLat } from './roofGrid';
import { contourRentrant } from './remplissageAiles';
import { PERIMETER_SETBACK_M, cotesDePavage, retraitsSaisis, type Panel2Module, type PerimeterSetbacks } from './roofPro2';
import { rognerParArete } from './roofSetbackEdge'; // CALX95 câblage
import { PANEL2_WATT, type ConfigFamily, type PackResult, type EastWestGeometry, type TariffGrid, annualSavingsMad, aspectForAzimuth, billToAnnualKwh, neededPanelsForTarget, optimalSouthTiltDeg, packConfig, roofDominantAzimuthDeg, specificYield, tariffForCity } from './estimatorBrainV2';
import type { OptionChassis } from './estimatorBrainV2Blocs'; // ACAL585
import { EW_TILTS, matrixTiltGrid, type YieldFn, type YieldSource } from './estimatorBrainV6';
import { departageAspect, departageBase, productionFields, type EvalProductionSourced } from './estimatorBrainCommun';

export { PANEL2_WATT };
export type { YieldFn, YieldSource };

const EVAL_EPS = 1e-6;
const round1 = (n: number) => Math.round(n * 10) / 10;
const norm360 = (a: number) => ((a % 360) + 360) % 360;

/* ═════ CALX95 câblage — LE RETRAIT PROPRE À UNE ARÊTE ENTRE DANS LE VRAI PAVAGE ═════
   `rognerParArete` (lib/roofSetbackEdge.ts) découpe déjà l'anneau posable arête par arête,
   mais son SEUL consommateur était `layoutProRows2` (lib/roofPro2.ts), qui n'a aucun
   appelant de production : le calepinage de l'atelier passe par CE solveur, qui ne recevait
   que les retraits de CATÉGORIE (`setbacksM`, PV63). Un `retraitM` saisi sur une arête
   (`zones[].edges[].retraitM`, CALX81) ne changeait donc RIEN à ce qui est posé.
   Il entre ici, sur l'anneau qui part au pavage — et SEULEMENT là : l'azimut dominant du
   toit (`roofDominantAzimuthDeg`) reste lu sur le CONTOUR TRACÉ, sinon rogner une rive
   ferait pivoter les rangées de tout le pan.
   Table absente ou sans entrée exploitable ⇒ l'anneau d'origine repart TEL QUEL (la MÊME
   référence, aucune reprojection) : le pavage est identique, octet pour octet. */

/** Projection plane locale : degrés → mètres au centroïde (équirectangulaire, rayon WGS84).
 *  C'est la convention de projection que `packConfig`/`layoutProRows2` utilisent déjà pour
 *  passer d'un contour lng/lat à leur repère ENU — aucune donnée nouvelle. */
const DEG2RAD_PROJ = Math.PI / 180;
import { WGS84_RADIUS as WGS84_RADIUS_M } from './geo';
const DEG2M_PROJ = DEG2RAD_PROJ * WGS84_RADIUS_M;

/**
 * CALX95 câblage — anneau POSABLE (lng/lat) d'un contour, rogné des retraits PROPRES à
 * certaines arêtes, en SUPPLÉMENT des retraits de catégorie que le pavage applique ensuite.
 * `retraitsParAreteM` est la table `rang du segment → mètres` que
 * `roofSetbackEdge.supplementsParArete` produit depuis les arêtes du document.
 *
 *  - aucune entrée exploitable ⇒ `ring` est renvoyé TEL QUEL (même référence) : rien n'est
 *    reprojeté, donc le pavage d'aujourd'hui est inchangé au flottant près ;
 *  - les retraits qui mangent tout le pan ⇒ `[]` : « plus aucune surface posable » est une
 *    réponse (le pavage rend alors 0 panneau), jamais un repli sur le contour entier ;
 *  - la projection est refusée aux pôles (facteur de longitude nul) : on ne rogne pas au
 *    hasard, on rend le contour intact.
 *
 * Fonction PURE : ne mute ni `ring` ni la table.
 */
export function anneauPosableParArete(
  ring: LngLat[],
  retraitsParAreteM?: Readonly<Record<number, number>>,
): LngLat[] {
  if (!Array.isArray(ring) || ring.length < 3) return ring;
  const aRogner = Object.entries(retraitsParAreteM ?? {}).some(([cle, valeur]) => {
    const i = Number(cle);
    return (
      Number.isInteger(i) &&
      i >= 0 &&
      i < ring.length &&
      typeof valeur === 'number' &&
      Number.isFinite(valeur) &&
      valeur > 0
    );
  });
  if (!aRogner) return ring;
  const [olng, olat] = centroidLngLat(ring);
  const metresParDegreLng = DEG2M_PROJ * Math.cos(olat * DEG2RAD_PROJ);
  if (!(metresParDegreLng > 0)) return ring;
  const plan = ring.map(
    ([lng, lat]) => [(lng - olng) * metresParDegreLng, (lat - olat) * DEG2M_PROJ] as [number, number],
  );
  const posable = rognerParArete(plan, retraitsParAreteM ?? {});
  if (posable.length < 3) return [];
  return posable.map(([x, y]) => [olng + x / metresParDegreLng, olat + y / DEG2M_PROJ] as LngLat);
}

// ════════════════════════════ Axes & verrous ════════════════════════════

/** Orientation = ce que les puces proposent réellement (3 valeurs discrètes). */
export type OrientationAxis = 'south' | 'aligned' | 'eastwest';
/** Pose des panneaux. PV62 — 'mixed' = pose choisie rangée par rangée (jamais pire que
 *  la meilleure pose uniforme). C'est un axe VERROUILLABLE : il n'entre pas dans le
 *  balayage AUTO (son pavage fin coûte plus cher que le lattice), il se choisit à la
 *  puce « Mixte » et le solveur le tient alors comme n'importe quel autre verrou. */
export type LayoutAxis = 'portrait' | 'landscape' | 'mixed';
/** Marge de rive : garder le retrait, ou poser pleine rive. */
export type MarginAxis = 'keep' | 'remove';

/** Au-delà de ce décalage au sud (degrés), le toit est « tourné » et « aligné toit »
 *  devient un choix réel distinct de « plein sud ». */
export const ALIGNED_MIN_OFFSET_DEG = 2;

/**
 * Verrous courants : un axe ABSENT est AUTO (re-résolu), un axe PRÉSENT est tenu fixe.
 * `need` verrouille la cible de panneaux ; absent → cible dérivée de la facture.
 */
export interface AxisLocks {
  orientation?: OrientationAxis;
  tiltDeg?: number;
  layout?: LayoutAxis;
  margin?: MarginAxis;
  need?: number;
  /**
   * L2 — ADDITIF, absent/false = comportement historique INCHANGÉ (repli « remplir ce
   * qui tient » quand `need` est absent — l'estimateur/lead public). Quand vrai (posé par
   * l'appelant DEVIS quand la cible vendue vaut zéro, `need` alors absent), le besoin
   * effectif nul est traité comme une CIBLE IMPOSÉE plutôt qu'une absence de contrainte :
   * `evalOne` pose 0 panneau au lieu de retomber sur `fitCount`. Un devis sans ligne
   * panneau n'invente jamais un calepinage.
   */
  needImposedZero?: boolean;
}

/** Une configuration évaluée (un point de l'espace d'axes), production PVGIS/estimé. */
export interface LiveConfigEval extends EvalProductionSourced {
  orientation: OrientationAxis;
  family: ConfigFamily;
  /** Azimut de face réel (boussole) du pavage. */
  azimuthDeg: number;
  /** Aspect PVGIS (south: az−180 ; eastwest: az−90). */
  aspect: number;
  tiltDeg: number;
  layout: LayoutAxis;
  margin: MarginAxis;
  orientationLabel: string;
  layoutLabel: string;
  label: string;
  /** Lot 69 — la grille « mixte » évaluée est posée aile par aile (seule pose mixte que l'automatique retient). */
  parAiles?: true;
}

const ORIENT_FR: Record<OrientationAxis, string> = {
  south: 'plein sud',
  aligned: 'aligné toit',
  eastwest: 'Est-Ouest',
};
const LAYOUT_FR: Record<LayoutAxis, string> = { portrait: 'portrait', landscape: 'paysage', mixed: 'mixte' };

/** W48 — n'accepte qu'un rendement FINI ≥ 0 (rejette NaN/Infinity/négatif). */
const safeYield = (v: number): number => (Number.isFinite(v) && v >= 0 ? v : 0);

/** Rendement résolu pour un (tilt, aspect) : PVGIS si dispo/valide, sinon table.
 *  W48 — la table peut rendre NaN sur des entrées adverses (lat/tilt/aspect NaN) :
 *  on borne le repli « estimé » à un nombre FINI ≥ 0 pour ne JAMAIS propager NaN/Infinity
 *  dans annualKwh. Le yieldFn (PVGIS) reste rejeté s'il n'est pas fini > 0 → repli table. */
function resolveYield(
  yieldFn: YieldFn | undefined,
  latitudeDeg: number,
  tiltDeg: number,
  aspect: number,
): { value: number; source: YieldSource } {
  if (yieldFn) {
    const v = yieldFn(tiltDeg, aspect);
    if (v != null && Number.isFinite(v) && v > 0) return { value: v, source: 'pvgis' };
  }
  return { value: safeYield(specificYield(latitudeDeg, tiltDeg, aspect)), source: 'estimate' };
}

/**
 * `a` meilleure que `b` ? Énergie POSÉE d'abord (encode l'adéquation, tout plafonné au
 * besoin), puis rendement/panneau, moins de matériel, garder la marge, Sud avant E-O,
 * plus proche du plein sud, inclinaison plus raide, portrait. Départages déterministes —
 * JAMAIS de hasard (calque de `betterMatrixV6`). */
export function betterLive(a: LiveConfigEval, b: LiveConfigEval): boolean {
  const d = departageBase(a, b);
  if (d !== undefined) return d;
  const t = departageAspect(a, b);
  if (t !== undefined) return t;
  return a.layout === 'portrait' && b.layout !== 'portrait';
}

interface SolveCtx {
  ring: LngLat[];
  latitudeDeg: number;
  target: number;
  effectiveNeed: number;
  /** L2 — voir `AxisLocks.needImposedZero` : besoin nul IMPOSÉ (jamais un repli
   *  « remplir ce qui tient »). Défaut false = comportement historique inchangé. */
  needImposedZero: boolean;
  obstructions: LngLat[][];
  defaultSetbackM: number;
  /** W109 — débord panneaux autorisé au-delà de la rive (m). 0 → calepinage inchangé. */
  overhangM: number;
  /** PV61 — dégagement (m) par obstruction (même ordre que `obstructions`). */
  obstructionClearancesM?: number[];
  /** PV63 — retraits de rive séparés quand la marge est gardée. */
  setbacksM?: Partial<PerimeterSetbacks>;
  /** CAL87 — géométrie est-ouest saisie (faîtage + écart inter-chevrons). */
  eastWestGeometry?: EastWestGeometry;
  /** CALX109 câblage — module POSÉ (cotes + puissance). Absent ⇒ module par défaut. */
  module?: Panel2Module;
  /** ACAL585 — châssis N × M du pan (option de `packConfig`, ACAL583). Absent ⇒ pavage d'aujourd'hui. */
  chassis?: OptionChassis;
  tariff: TariffGrid;
  yieldFn: YieldFn | undefined;
  roofAz: number;
  cache: Map<string, PackResult>;
}

/** (family, azimuthDeg) candidats pour une valeur d'orientation. E-O essaie l'azimut
 *  plein (90°) ET l'azimut aligné toit, et garde le meilleur. */
function familyAzes(orientation: OrientationAxis, roofAz: number): { family: ConfigFamily; azimuthDeg: number }[] {
  if (orientation === 'eastwest') {
    return [
      { family: 'eastwest', azimuthDeg: 90 },
      { family: 'eastwest', azimuthDeg: round1(norm360(roofAz - 90)) },
    ];
  }
  if (orientation === 'aligned') return [{ family: 'south', azimuthDeg: round1(norm360(roofAz)) }];
  return [{ family: 'south', azimuthDeg: 180 }];
}

/** L94 (Q6) — ce que le solveur lit d'un pavage : jamais les milliers de panneaux eux-mêmes. */
const comptesParToit = memoireDuToit<{ azimuthDeg: number; count: number; parAiles: boolean }>();

function evalOne(
  ctx: SolveCtx,
  orientation: OrientationAxis,
  family: ConfigFamily,
  azimuthDeg: number,
  tiltDeg: number,
  layout: LayoutAxis,
  margin: MarginAxis,
): LiveConfigEval {
  const setbackM = margin === 'keep' ? ctx.defaultSetbackM : 0;
  // PV63 — marge GARDÉE : les trois retraits saisis ; PLEINE RIVE : tout à zéro.
  const setbacksM: Partial<PerimeterSetbacks> | undefined =
    margin === 'keep' ? ctx.setbacksM : { lateralM: 0, extremityM: 0, parapetM: 0 };
  const sbKey = setbacksM ? `${setbacksM.lateralM ?? ''}/${setbacksM.extremityM ?? ''}/${setbacksM.parapetM ?? ''}` : '';
  // W109 — overhangM entre dans la clé de cache (sinon deux solves d'overhang différents
  // entreraient en collision). overhangM=0 → même clé/pavage qu'avant (rétro-compatible).
  // CAL87 — la géométrie est-ouest saisie entre dans la clé de cache (sinon deux faîtages
  // différents partageraient le même pavage). Absente → clé IDENTIQUE à avant.
  const ewKey = ctx.eastWestGeometry
    ? `|ew${ctx.eastWestGeometry.ridgeGapM ?? ''}/${ctx.eastWestGeometry.interTentGapM ?? ''}`
    : '';
  const chKey = ctx.chassis ? `|ch${ctx.chassis.rangs}x${ctx.chassis.modulesParRang}/${ctx.chassis.jeuEntreRangsM}` : ''; // ACAL585 : sinon deux châssis partageraient un pavage
  const key = `${family}|${tiltDeg}|${Math.round(azimuthDeg * 1000)}|${Math.round(setbackM * 1000)}|${Math.round(ctx.overhangM * 1000)}|${sbKey}${ewKey}${chKey}`;
  const pavage = (): PackResult => {
    const deja = ctx.cache.get(key);
    if (deja) return deja;
    const neuf = packConfig(ctx.ring, ctx.latitudeDeg, {
      family,
      tiltDeg,
      azimuthDeg,
      obstructions: ctx.obstructions,
      setbackM,
      overhangM: ctx.overhangM,
      obstructionClearancesM: ctx.obstructionClearancesM, // PV61 — dégagement par type
      setbacksM, // PV63 — retraits latéral / extrémité / acrotère
      eastWestGeometry: ctx.eastWestGeometry, // CAL87 — faîtage + écart inter-chevrons saisis
      // CALX109 câblage — les VRAIES cotes du module posé sur ce pan : un module plus grand
      // loge moins de rangées. Absent ⇒ module par défaut ⇒ pavage inchangé, octet pour octet.
      module: ctx.module,
      chassis: ctx.chassis, // ACAL585
    });
    ctx.cache.set(key, neuf);
    return neuf;
  };
  // L94 (Q6) — d'une résolution à l'autre du MÊME toit, seuls le besoin, les verrous et les rendements changent : le compte est gardé.
  const comptes = comptesParToit(ctx.ring, ctx.latitudeDeg, ctx.obstructions, ctx.obstructionClearancesM, ctx.module);
  const cleCompte = `${key}|${layout}`;
  let pack = comptes.get(cleCompte);
  if (!pack) {
    const pave = pavage();
    // PV62 — pose MIXTE : grille dédiée (repli sur la meilleure uniforme si le mixte perd).
    const grid = layout === 'mixed' ? pave.mixed ?? pave.best : layout === 'portrait' ? pave.portrait : pave.landscape;
    pack = { azimuthDeg: pave.azimuthDeg, count: grid.count, parAiles: !!grid.parAiles };
    comptes.set(cleCompte, pack);
  }
  // W48 — borne défensive : un pavage ne rend JAMAIS un compte négatif/non entier/NaN.
  const fitCount = Number.isFinite(pack.count) && pack.count > 0 ? Math.floor(pack.count) : 0;
  // Posé = min(besoin, ce qui tient) ≤ besoin, plafond TOUJOURS respecté, jamais < 0.
  // L2 — `needImposedZero` : besoin nul IMPOSÉ (devis sans ligne panneau) ≠ absence de
  // besoin (repli historique `fitCount`, mode lead/estimateur) — on pose 0.
  const placedCount = ctx.effectiveNeed > 0
    ? Math.max(0, Math.min(ctx.effectiveNeed, fitCount))
    : ctx.needImposedZero
      ? 0
      : fitCount;
  // CALX109/CALX110 câblage — la puissance du module POSÉ fait foi : deux modèles ne peuvent
  // plus rendre le même kWc. Sans option, `cotesDePavage` rend PANEL2_WATT — chiffre inchangé.
  const kwc = (placedCount * cotesDePavage(ctx.module).watt) / 1000;
  const aspect = aspectForAzimuth(family, pack.azimuthDeg);
  let annualKwh: number;
  let perPanelYield: number;
  let source: YieldSource;
  if (family === 'eastwest') {
    const e = resolveYield(ctx.yieldFn, ctx.latitudeDeg, tiltDeg, aspect - 90);
    const w = resolveYield(ctx.yieldFn, ctx.latitudeDeg, tiltDeg, aspect + 90);
    annualKwh = safeYield((kwc / 2) * e.value + (kwc / 2) * w.value);
    perPanelYield = (e.value + w.value) / 2;
    source = e.source === 'pvgis' && w.source === 'pvgis' ? 'pvgis' : 'estimate';
  } else {
    const s = resolveYield(ctx.yieldFn, ctx.latitudeDeg, tiltDeg, aspect);
    annualKwh = safeYield(kwc * s.value);
    perPanelYield = s.value;
    source = s.source;
  }
  const savings = annualSavingsMad(annualKwh, ctx.target, ctx.tariff);
  const orientationLabel = ORIENT_FR[orientation];
  return {
    orientation,
    family,
    azimuthDeg: pack.azimuthDeg,
    aspect,
    tiltDeg,
    layout,
    margin,
    fitCount,
    placedCount,
    kwc,
    ...productionFields({ kwh: annualKwh, perPanelYield, source }, ctx.target, savings),
    orientationLabel,
    layoutLabel: LAYOUT_FR[layout],
    label: `${tiltDeg}° · ${orientationLabel} · ${LAYOUT_FR[layout]}`,
    ...(layout === 'mixed' && pack.parAiles && { parAiles: true as const }),
  };
}

/** Meilleure éval pour une valeur d'orientation (E-O départage ses deux azimuts). */
function bestForOrientation(
  ctx: SolveCtx,
  orientation: OrientationAxis,
  tiltDeg: number,
  layout: LayoutAxis,
  margin: MarginAxis,
): LiveConfigEval {
  let best: LiveConfigEval | null = null;
  for (const { family, azimuthDeg } of familyAzes(orientation, ctx.roofAz)) {
    const e = evalOne(ctx, orientation, family, azimuthDeg, tiltDeg, layout, margin);
    if (!best || betterLive(e, best)) best = e;
  }
  return best!;
}

/** Valeurs candidates d'un axe : la valeur verrouillée seule, sinon le balayage complet. */
function orientationCandidates(ctx: SolveCtx, locked: OrientationAxis | undefined, turned: boolean): OrientationAxis[] {
  if (locked) return [locked];
  return turned ? ['south', 'aligned', 'eastwest'] : ['south', 'eastwest'];
}
function tiltCandidates(ctx: SolveCtx, locked: number | undefined, orientation: OrientationAxis): number[] {
  if (locked != null) return [locked]; // une inclinaison VERROUILLÉE reste tenue de 0 à 35°
  // ACAL928 — l'Est-Ouest libre n'essaie que les inclinaisons constructibles de V6 (tentes à 10-15°) ;
  // plein sud et « aligné toit » gardent la grille complète.
  if (orientation === 'eastwest') return [...EW_TILTS];
  return matrixTiltGrid(ctx.latitudeDeg);
}
function layoutCandidates(locked: LayoutAxis | undefined): LayoutAxis[] {
  // PV62 — 'mixed' n'est PAS balayé en AUTO : sur un contour rentrant, `avecAiles` l'essaie après coup.
  return locked ? [locked] : ['portrait', 'landscape'];
}

/** Lot 69 — L / T : la pose par ailes, essayée à chaque inclinaison du balayage, sur la seule orientation et la seule
 *  marge gagnantes (le pavage coûte cher). La meilleure inclinaison sans ailes n'est pas toujours la meilleure avec.
 *  L'ancien mélange rangée par rangée n'entre jamais dans l'automatique (rangées trop serrées). */
function avecAiles(ctx: SolveCtx, base: LiveConfigEval, tiltVerrouille: number | undefined): LiveConfigEval {
  if (base.orientation === 'eastwest' || ctx.chassis || !contourRentrant(ctx.ring)) return base;
  let mieux = base;
  for (const tiltDeg of tiltCandidates(ctx, tiltVerrouille, base.orientation)) {
    for (const { family, azimuthDeg } of familyAzes(base.orientation, ctx.roofAz)) {
      const e = evalOne(ctx, base.orientation, family, azimuthDeg, tiltDeg, 'mixed', base.margin);
      // jamais moins AU RÉSULTAT que sans les ailes : ni un panneau ni un kWh de moins.
      if (e.parAiles && e.placedCount >= base.placedCount && e.annualKwh >= base.annualKwh && betterLive(e, mieux)) mieux = e;
    }
  }
  return mieux;
}
function marginCandidates(locked: MarginAxis | undefined, setbacksM?: Partial<PerimeterSetbacks>): MarginAxis[] {
  return locked ? [locked] : retraitsSaisis(setbacksM) ? ['keep'] : ['keep', 'remove']; // ACAL1902
}

/** Re-résolution CONTRAINTE : tient chaque axe verrouillé fixe, balaie les axes AUTO,
 *  renvoie le gagnant (max d'énergie POSÉE, plafonnée au besoin). */
function solveConstrained(ctx: SolveCtx, locks: AxisLocks, turned: boolean): LiveConfigEval {
  let winner: LiveConfigEval | null = null;
  for (const orientation of orientationCandidates(ctx, locks.orientation, turned)) {
    for (const tiltDeg of tiltCandidates(ctx, locks.tiltDeg, orientation)) {
      for (const layout of layoutCandidates(locks.layout)) {
        for (const margin of marginCandidates(locks.margin, ctx.setbacksM)) {
          const e = bestForOrientation(ctx, orientation, tiltDeg, layout, margin);
          if (!winner || betterLive(e, winner)) winner = e;
        }
      }
    }
  }
  return winner!;
}

/** `solveConstrained`, puis la pose par ailes quand la pose est libre. */
function resoudre(ctx: SolveCtx, locks: AxisLocks, turned: boolean): LiveConfigEval {
  const base = solveConstrained(ctx, locks, turned);
  return locks.layout ? base : avecAiles(ctx, base, locks.tiltDeg);
}

export interface LiveSolveOptions {
  city?: string;
  /** Rendement spécifique PVGIS injecté (sinon table committée seule). */
  yieldFn?: YieldFn;
  /** W109 — débord panneaux autorisé au-delà de la rive (m). Défaut 0 → calepinage inchangé. */
  overhangM?: number;
  /** PV61 — dégagement (m) par obstruction (même ordre que `obstructions`). Absent → uniforme. */
  obstructionClearancesM?: number[];
  /** PV63 — retraits de rive séparés (latéral / extrémité / acrotère) quand la marge est
   *  GARDÉE. Absent → retrait unique PERIMETER_SETBACK_M (historique). */
  setbacksM?: Partial<PerimeterSetbacks>;
  /** CAL87 — géométrie est-ouest saisie (faîtage + écart inter-chevrons). Absente →
   *  valeurs d'aujourd'hui, variante est-ouest IDENTIQUE. */
  eastWestGeometry?: EastWestGeometry;
  /**
   * CALX95 câblage — retrait PROPRE à certaines arêtes du contour (table `rang du segment
   * → mètres`, telle que `roofSetbackEdge.supplementsParArete` la produit depuis
   * `zones[].edges[].retraitM`, CALX81). EN SUPPLÉMENT des retraits de CATÉGORIE
   * (`setbacksM`) que le pavage applique au pourtour entier. Absente ou sans entrée
   * exploitable → anneau posable = contour tracé, balayage IDENTIQUE à aujourd'hui.
   */
  retraitsParAreteM?: Readonly<Record<number, number>>;
  /**
   * CALX109 câblage — LE MODULE POSÉ sur ce pan, tel que `roofPro11/moduleSelect.cotesPourPan`
   * le tire du catalogue de la société (`{longM, courtM, epaisM, watt}` — le grand côté, le
   * petit côté, l'épaisseur et la puissance crête). Ses cotes remplacent celles du module par
   * défaut DANS le pavage (donc le nombre de rangées et de colonnes bouge réellement) et sa
   * puissance remplace `PANEL2_WATT` dans le kWc. Absent ⇒ balayage et chiffres IDENTIQUES à
   * ceux d'aujourd'hui, octet pour octet (`JSON.stringify`).
   */
  module?: Panel2Module;
  /** ACAL585 — châssis N × M saisi sur ce pan (voir `packConfig`) ; absent ⇒ balayage identique. */
  chassis?: OptionChassis;
}

export interface LiveSolveResult {
  /** Besoin énergétique annuel (kWh) déduit de la facture. */
  target: number;
  /** Panneaux nécessaires dérivés de la facture (la valeur « Recommandé » du besoin). */
  neededPanels: number;
  /** Besoin EFFECTIF utilisé (verrou `need` sinon `neededPanels`). */
  effectiveNeed: number;
  roofAlignedAzimuthDeg: number;
  offSouthDeg: number;
  /** Le toit est-il assez tourné pour que « aligné toit » soit un choix réel ? */
  hasAlignedChoice: boolean;
  /**
   * W74 — AUCUNE config viable : tout le balayage pose 0 panneau / 0 kWh (toit trop
   * petit pour un seul panneau, ou contraint à néant). Le « gagnant » dans ce cas n'est
   * PAS un choix réel — l'UI doit afficher un message honnête plutôt qu'un faux
   * « 0 panneau gagnant ». Champ optionnel/rétro-compatible (défaut false).
   */
  noViableConfig: boolean;
  /** Gagnant CONTRAINT (axes verrouillés tenus, axes AUTO re-résolus). */
  winner: LiveConfigEval;
  /** Gagnant GLOBAL (tous axes libres, besoin = facture) — l'état « Réinitialiser ». */
  globalWinner: LiveConfigEval;
  /** Valeur « Recommandé » par axe = la valeur de l'axe libéré, autres verrous tenus. */
  recommended: {
    orientation: OrientationAxis;
    tiltDeg: number;
    layout: LayoutAxis;
    margin: MarginAxis;
    need: number;
  };
  /** Toit limité : le gagnant ne loge pas le besoin entier. */
  roofLimited: boolean;
}

/**
 * Résolution VIVANTE de l'optimiseur contraint. Donne le gagnant contraint par les
 * verrous courants, l'optimum global (réinitialisation), et la valeur recommandée par
 * axe (axe libéré, autres verrous tenus). PVGIS = source de vérité via `options.yieldFn`,
 * repli table « estimé ». Pur, déterministe, sans état caché.
 */
export function solveLive(
  ring: LngLat[],
  latitudeDeg: number,
  monthlyBillMad: number,
  obstructions: LngLat[][],
  locks: AxisLocks,
  options: LiveSolveOptions = {},
): LiveSolveResult {
  const tariff = tariffForCity(options.city);
  const target = billToAnnualKwh(monthlyBillMad, tariff);
  const lockedNeed = locks.need != null && locks.need > 0 ? Math.round(locks.need) : undefined;
  const roofAz = roofDominantAzimuthDeg(ring);
  const offSouthDeg = ((roofAz - 180 + 540) % 360) - 180;
  const hasAlignedChoice = Math.abs(offSouthDeg) >= ALIGNED_MIN_OFFSET_DEG;

  // Verrous géométriques courants (sans le besoin, porté par effectiveNeed).
  const geomLocks: AxisLocks = {
    orientation: locks.orientation,
    tiltDeg: locks.tiltDeg,
    layout: locks.layout,
    margin: locks.margin,
  };

  // CALX95 câblage — c'est l'anneau POSABLE qui part au pavage (retraits d'arête déjà
  // rognés) ; `roofAz` ci-dessus reste lu sur le CONTOUR TRACÉ. Aucun retrait d'arête
  // exploitable ⇒ `ringPosable === ring` (même référence) ⇒ balayage inchangé.
  const ringPosable = anneauPosableParArete(ring, options.retraitsParAreteM);

  const baseCtx = {
    ring: ringPosable,
    latitudeDeg,
    target,
    needImposedZero: locks.needImposedZero === true, // L2 — voir AxisLocks.needImposedZero
    obstructions,
    defaultSetbackM: PERIMETER_SETBACK_M,
    overhangM: Math.max(0, options.overhangM ?? 0),
    obstructionClearancesM: options.obstructionClearancesM, // PV61
    setbacksM: options.setbacksM, // PV63
    eastWestGeometry: options.eastWestGeometry, // CAL87
    module: options.module, // CALX109 câblage — cotes RÉELLES du module posé
    chassis: options.chassis, // ACAL585

    tariff,
    yieldFn: options.yieldFn,
    roofAz,
  };

  // W72 — UNE seule source de rendement pour le cap « besoin » ET la production. Le cap
  // table (sud optimal) sert d'amorce ; on résout l'optimum GLOBAL (tous axes libres) une
  // première fois pour connaître le rendement par panneau RÉEL (PVGIS, à son aspect réel)
  // du gagnant, puis on recale `neededPanels` sur CE rendement. La couverture affichée
  // vaut alors ~110 % au MÊME rendement PVGIS que la production. Le plafond d'économies
  // reste intact : posé = min(besoin, ce qui tient), jamais au-delà du besoin.
  const seedNeed = neededPanelsForTarget(target, latitudeDeg);
  const cache = new Map<string, PackResult>(); // un seul cache : les pavages ne dépendent pas du besoin (lot 69 : un L les paie plus cher)
  const globalSeed = solveConstrained({ ...baseCtx, effectiveNeed: seedNeed, cache }, {}, hasAlignedChoice);
  const neededPanels = neededPanelsForTarget(target, latitudeDeg, globalSeed.perPanelYield);
  const effectiveNeed = lockedNeed ?? neededPanels;

  const ctx: SolveCtx = { ...baseCtx, effectiveNeed, cache };

  const winner = resoudre(ctx, geomLocks, hasAlignedChoice);

  // Optimum GLOBAL = tous axes libres, besoin dérivé de la facture (recalé W72).
  let globalWinner = winner;
  if (Object.values(geomLocks).some((v) => v != null) || effectiveNeed !== neededPanels) {
    const globalCtx: SolveCtx = { ...ctx, effectiveNeed: neededPanels };
    globalWinner = resoudre(globalCtx, {}, hasAlignedChoice);
  }

  // « Recommandé » par axe : libère CET axe en tenant les AUTRES verrous courants.
  const freed = (drop: keyof AxisLocks): LiveConfigEval =>
    resoudre(ctx, { ...geomLocks, [drop]: undefined }, hasAlignedChoice);

  const recommended = {
    orientation: freed('orientation').orientation,
    tiltDeg: freed('tiltDeg').tiltDeg,
    layout: freed('layout').layout,
    margin: freed('margin').margin,
    need: neededPanels, // libérer le besoin → couvrir la facture
  };

  // W74 — AUCUNE config viable : le gagnant ne loge AUCUN panneau (fit 0 → 0 kWh). Le
  // « gagnant » n'est alors qu'un repli de départage (moins de matériel), pas un vrai
  // choix : on le signale honnêtement pour que l'UI affiche « configuration non viable »
  // au lieu d'un faux 0-panneau gagnant.
  // L2 — `winner.annualKwh <= 0` ne prouve « non viable » QUE hors `needImposedZero` : en
  // devis-cible-zéro, annualKwh vaut 0 PARCE QUE `placedCount` est délibérément posé à 0
  // (le toit tient très bien des panneaux, le devis n'en vend juste aucun) — sans cette
  // garde le message « toit trop petit » serait FAUX. `fitCount <= 0` reste un fait
  // géométrique réel, jamais suppressible.
  const noViableConfig = winner.fitCount <= 0 || (!ctx.needImposedZero && winner.annualKwh <= 0);

  return {
    target,
    neededPanels,
    effectiveNeed,
    roofAlignedAzimuthDeg: roofAz,
    offSouthDeg,
    hasAlignedChoice,
    noViableConfig,
    winner,
    globalWinner,
    recommended,
    roofLimited: !noViableConfig && effectiveNeed > 0 && winner.placedCount < effectiveNeed,
  };
}
