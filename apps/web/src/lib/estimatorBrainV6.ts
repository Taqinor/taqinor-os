/**
 * CERVEAU V6 de l'estimateur (preview privé /preview/toiture-3d-pro-9). Module PUR,
 * testé (tests/estimatorBrainV6.test.ts), sans DOM, sans carte, sans dépendance
 * nouvelle. COMPOSE sur V2/V4/V5 sans en modifier UN OCTET — pro-3..pro-8 restent des
 * baselines intactes. V6 corrige DEUX choses de pro-8 :
 *
 *  FIX 1 — TOIT EN PENTE = VRAI PLAN INCLINÉ (affleurant, sans châssis). pro-8 gardait
 *  le calepinage TOIT PLAT et se contentait d'incliner chaque panneau de la pente :
 *  tous les panneaux restaient À LA MÊME HAUTEUR sur un toit horizontal — un montage
 *  lesté à plat, pas une vraie pente. V6 fournit la GÉOMÉTRIE pure et vérifiable :
 *    - `roofPlaneNormal(pitch, facing)` : la normale du toit penche vers la FACE ;
 *      elle n'est PLUS le vecteur vertical dès que pitch > 0.
 *    - `flushPanelPose(...)` / `flushPanelCenterAt(...)` : chaque panneau est COPLANAIRE
 *      (même normale que le toit), posé à un MÊME petit décalage constant (standoff)
 *      au-dessus du plan le long de la normale — pas de hauteurs variables (= châssis).
 *      Les panneaux haut-de-pente sont PHYSIQUEMENT plus hauts (vrai plan incliné).
 *    - `pitchedDeckZ(...)` : la SURFACE de toit elle-même devient un plan incliné
 *      (la photo détourée, mappée par position horizontale, reste géo-alignée).
 *  Le rendu n'instancie AUCUN châssis triangulaire en pente (garde `flush`). Comme le
 *  build ne voit pas la carte rendue, tout est ancré sur cette géométrie + tests.
 *
 *  FIX 2 — L'OPTIMISEUR BALAIE *ET AFFICHE* LA MATRICE COMPLÈTE (toit plat). pro-8
 *  ne montrait que ~6 configs nommées et recommandait la meilleure des six — ratant
 *  le vrai optimum (souvent entre deux lignes) et cachant l'espace d'options. V6
 *  `fineGridMatrixV6(...)` BALAIE dense : inclinaison 0→35° par pas de 5°, azimut
 *  {plein sud, aligné toit, sud ±45° par pas de 15°} + le mode Est-Ouest dos à dos,
 *  chacun en portrait ET paysage, marge gardée/retirée, en conservant l'espacement
 *  inter-rangées sans-ombre du solstice d'hiver (production honnête). Pour CHAQUE
 *  combinaison : panneaux posés, kWc, kWh/an (PVGIS au GPS exact, repli table
 *  « estimé »), % du besoin, fourchette d'économies. Le RECOMMANDÉ est le VRAI maximum
 *  sur TOUT le balayage (plafonné au besoin). `fineGridMatrixV6` RENVOIE toutes les
 *  lignes évaluées (la matrice) pour que le tableau les AFFICHE (triables, filtrables) ;
 *  `sortMatrix`/`matrixGroupKey` outillent ce tableau. Le rendement spécifique
 *  (kWh/kWc/an) étant indépendant de la taille, le page-script préfetche
 *  `pvgisMatrixCandidatePairs(...)` une fois par plan, met en cache, et bascule en
 *  table committée si PVGIS est injoignable.
 *
 * NOTE (à ne PAS construire ici) : l'espacement inter-rangées / le taux d'occupation
 * du sol (GCR) pourrait devenir un axe d'optimisation supplémentaire, mais SEULEMENT
 * avec un vrai modèle d'auto-ombrage rangée-à-rangée que le moteur n'a pas encore
 * (PVGIS chiffre UN plan, pas l'auto-ombrage). Resserrer l'espacement sous le seuil
 * sans-ombre maintenant introduirait de l'ombre non modélisée : volontairement différé
 * pour garder chaque chiffre honnête. JAMAIS un devis : une fourchette indicative.
 */
import { memoireDuToit } from './memoireDuToit';
import { type LngLat } from './roof';
import { PERIMETER_SETBACK_M, retraitsSaisis, type PerimeterSetbacks } from './roofPro2';
import { PANEL2_WATT, type ConfigFamily, type PackResult, type PanelGrid, type TariffGrid, annualSavingsMad, billToAnnualKwh, neededPanelsForTarget, optimalSouthTiltDeg, packConfig, roofDominantAzimuthDeg, tariffForCity } from './estimatorBrainV2';
import { type YieldFn, type YieldSource } from './estimatorBrainV4';
import { BUDGET_PANNEAUX, contourRentrant } from './remplissageAiles';
import { departageAspect, departageBase, productionFields, configProduction, type EvalProductionSourced } from './estimatorBrainCommun';

export { PANEL2_WATT };
export type { YieldFn, YieldSource };

const DEG2RAD = Math.PI / 180;
const EVAL_EPS = 1e-6;

// ════════════════════════════ FIX 1 — géométrie du PLAN INCLINÉ ════════════════════════════

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Petit décalage FIXE (m) des panneaux affleurants au-dessus du plan de toit, le
 *  long de la normale (rails/standoffs bas). Constant pour TOUS les panneaux : des
 *  hauteurs variables trahiraient des châssis. */
export const PITCHED_FLUSH_STANDOFF_M = 0.06;

/** Tolérance de coplanarité (produit scalaire de normales) pour les tests/garde-fous. */
export const COPLANAR_TOL = 1e-6;

/** Direction horizontale de FACE (aval / down-slope) en repère scène ENU
 *  (x = Est, y = Nord), pour un azimut BOUSSOLE (0=N, 90=E, 180=S, 270=O). */
export function facingUnit(facingAzimuthDeg: number): { x: number; y: number } {
  const b = facingAzimuthDeg * DEG2RAD;
  return { x: Math.sin(b), y: Math.cos(b) };
}

/** Direction horizontale MONTANTE (amont / up-slope) = opposée à la face. */
export function upSlopeUnit(facingAzimuthDeg: number): { x: number; y: number } {
  const f = facingUnit(facingAzimuthDeg);
  return { x: -f.x, y: -f.y };
}

/** Direction horizontale TRAVERS-PENTE (perpendiculaire à la face), unitaire. */
export function acrossUnit(facingAzimuthDeg: number): { x: number; y: number } {
  const us = upSlopeUnit(facingAzimuthDeg);
  return { x: -us.y, y: us.x }; // up-slope tourné +90° autour de Z
}

/**
 * Normale UNITAIRE du PLAN DE TOIT incliné de `pitchDeg` vers la face
 * `facingAzimuthDeg`. Toit plat (pitch 0) → (0,0,1). pitch > 0 → la normale PENCHE
 * vers la face, composante horizontale = sin(pitch) > 0 ⇒ elle n'est PLUS verticale.
 * C'est EXACTEMENT la normale que le rendu donne au panneau (compose(yaw, tilt)).
 */
export function roofPlaneNormal(pitchDeg: number, facingAzimuthDeg: number): Vec3 {
  const t = pitchDeg * DEG2RAD;
  const f = facingUnit(facingAzimuthDeg);
  return { x: Math.sin(t) * f.x, y: Math.sin(t) * f.y, z: Math.cos(t) };
}

/** Hauteur du plan incliné AU-DESSUS de l'égout, à un décalage MONTANT (m). */
export function pitchedRise(upSlopeOffsetM: number, pitchDeg: number): number {
  return upSlopeOffsetM * Math.tan(pitchDeg * DEG2RAD);
}

/** Coordonnée MONTANTE (scalaire) d'un point (x,y) ENU le long de l'amont. */
export function upSlopeCoord(x: number, y: number, facingAzimuthDeg: number): number {
  const us = upSlopeUnit(facingAzimuthDeg);
  return x * us.x + y * us.y;
}

/** Coordonnée MONTANTE de l'ÉGOUT (le point le plus aval) d'un contour ENU : sert de
 *  référence pour que toute la pente monte À PARTIR de baseZ (rien sous le toit). */
export function eaveUpSlopeCoord(ringENU: [number, number][], facingAzimuthDeg: number): number {
  let m = Infinity;
  for (const [x, y] of ringENU) m = Math.min(m, upSlopeCoord(x, y, facingAzimuthDeg));
  return Number.isFinite(m) ? m : 0;
}

/** Z de la SURFACE de toit inclinée en un point horizontal (x,y) — plan passant par
 *  l'égout (réf. `eaveCoordM`) à la hauteur `baseZ`, montant de `pitchDeg`. */
export function pitchedDeckZ(
  x: number,
  y: number,
  eaveCoordM: number,
  baseZ: number,
  pitchDeg: number,
  facingAzimuthDeg: number,
): number {
  return baseZ + pitchedRise(upSlopeCoord(x, y, facingAzimuthDeg) - eaveCoordM, pitchDeg);
}

/**
 * Centre 3D d'un panneau affleurant à la position horizontale ABSOLUE (cx,cy) du
 * calepinage : posé sur le plan incliné puis décalé de `standoffM` le long de la
 * normale. Seuls Z (monte avec l'amont) et un infime glissement horizontal
 * (standoff·n) changent vs le calepinage plat — l'orientation du panneau est déjà la
 * normale du plan (compose(yaw, tilt)).
 */
export function flushPanelCenterAt(
  cx: number,
  cy: number,
  eaveCoordM: number,
  baseZ: number,
  pitchDeg: number,
  facingAzimuthDeg: number,
  standoffM: number = PITCHED_FLUSH_STANDOFF_M,
): Vec3 {
  const n = roofPlaneNormal(pitchDeg, facingAzimuthDeg);
  return {
    x: cx + standoffM * n.x,
    y: cy + standoffM * n.y,
    z: pitchedDeckZ(cx, cy, eaveCoordM, baseZ, pitchDeg, facingAzimuthDeg) + standoffM * n.z,
  };
}

/**
 * Pose d'un panneau affleurant repérée par ses décalages DANS LE PLAN (amont,
 * travers) depuis l'égout (0,0,baseZ). Renvoie centre + normale. Utilisé par les
 * tests : la normale vaut la normale du toit (coplanaire) et la distance signée au
 * plan vaut EXACTEMENT `standoffM` pour TOUS les panneaux (décalage constant).
 */
export function flushPanelPose(
  upOffsetM: number,
  acrossOffsetM: number,
  baseZ: number,
  pitchDeg: number,
  facingAzimuthDeg: number,
  standoffM: number = PITCHED_FLUSH_STANDOFF_M,
): { center: Vec3; normal: Vec3 } {
  const us = upSlopeUnit(facingAzimuthDeg);
  const ac = acrossUnit(facingAzimuthDeg);
  const n = roofPlaneNormal(pitchDeg, facingAzimuthDeg);
  return {
    center: {
      x: upOffsetM * us.x + acrossOffsetM * ac.x + standoffM * n.x,
      y: upOffsetM * us.y + acrossOffsetM * ac.y + standoffM * n.y,
      z: baseZ + pitchedRise(upOffsetM, pitchDeg) + standoffM * n.z,
    },
    normal: n,
  };
}

/**
 * Les 4 COINS d'un panneau affleurant, repérés par le centre (amont, travers) et ses
 * demi-dimensions DANS LE PLAN (demi-longueur amont, demi-largeur travers). Chaque coin
 * passe par `flushPanelPose` → il est posé SUR le plan incliné au MÊME standoff que le
 * centre (le panneau est plat dans le plan : tous les coins sont coplanaires, « sur le
 * plan incliné »). Sert au test « chaque coin se projette sur le plan incliné ».
 */
export function flushPanelCorners(
  upOffsetM: number,
  acrossOffsetM: number,
  halfUpM: number,
  halfAcrossM: number,
  baseZ: number,
  pitchDeg: number,
  facingAzimuthDeg: number,
  standoffM: number = PITCHED_FLUSH_STANDOFF_M,
): Vec3[] {
  const combos: [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
  return combos.map(
    ([su, sa]) =>
      flushPanelPose(
        upOffsetM + su * halfUpM,
        acrossOffsetM + sa * halfAcrossM,
        baseZ,
        pitchDeg,
        facingAzimuthDeg,
        standoffM,
      ).center,
  );
}

/** Produit scalaire de deux Vec3. */
export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * Distance SIGNÉE d'un point au plan de toit (passant par l'égout (0,0,baseZ),
 * normale = roofPlaneNormal) — vaut le standoff pour un panneau bien posé. */
export function signedDistanceToPlane(
  point: Vec3,
  baseZ: number,
  pitchDeg: number,
  facingAzimuthDeg: number,
): number {
  const n = roofPlaneNormal(pitchDeg, facingAzimuthDeg);
  return dot3(n, { x: point.x, y: point.y, z: point.z - baseZ });
}

// ════════════════════════════ FIX 2 — MATRICE d'optimisation toit plat ════════════════════════════

/** Pas/demi-ouverture du balayage d'azimut autour du sud (degrés). */
export const SOUTH_SPAN_STEP_DEG = 15;
export const SOUTH_SPAN_HALF_DEG = 45;

/** Inclinaisons Est-Ouest candidates (l'E-O joue déjà la densité). */
export const EW_TILTS = [10, 12, 15] as const; // ACAL928 — lu aussi par V7

const round1 = (n: number) => Math.round(n * 10) / 10;
const norm360 = (a: number) => ((a % 360) + 360) % 360;

/** Grille fine d'inclinaisons toit plat : 0→35° par pas de 5°, + l'optimum Sud de la
 *  table pour ne jamais rater le pic. Bornée [0, 35]. */
export function matrixTiltGrid(latitudeDeg: number): number[] {
  const base = [0, 5, 10, 15, 20, 25, 30, 35];
  const opt = optimalSouthTiltDeg(latitudeDeg);
  const set = new Set(base);
  if (opt >= 0 && opt <= 35) set.add(opt);
  return [...set].sort((a, b) => a - b);
}

/** Azimuts (boussole) du balayage autour du sud : 180 ± 45° par pas de 15° → 135..225. */
export function southSpanAzimuths(): number[] {
  const out: number[] = [];
  for (let d = -SOUTH_SPAN_HALF_DEG; d <= SOUTH_SPAN_HALF_DEG + 1e-9; d += SOUTH_SPAN_STEP_DEG) {
    out.push(180 + d);
  }
  return out;
}

function uniqueAz(list: number[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const a of list) {
    const r = round1(norm360(a));
    if (!seen.has(r)) {
      seen.add(r);
      out.push(r);
    }
  }
  return out;
}

export type AxisOrient = 'portrait' | 'landscape';
export type AxisMargin = 'keep' | 'remove';
export type AzimuthAxis = 'south' | 'aligned' | 'span';

export interface MatrixEvalV6 extends EvalProductionSourced {
  family: ConfigFamily;
  tiltDeg: number;
  /** Azimut de face réel (boussole) du pavage. */
  azimuthDeg: number;
  /** Aspect PVGIS (south: az−180 ; eastwest: az−90). */
  aspect: number;
  orientation: AxisOrient;
  margin: AxisMargin;
  azimuthAxis: AzimuthAxis;
  /** Libellé d'orientation FR (« plein sud », « orienté sud-ouest (210°) », « Est-Ouest »). */
  orientationLabel: string;
  /** Libellé de pose FR (« portrait » / « paysage »). */
  layoutLabel: string;
  /** Libellé complet de la ligne. */
  label: string;
  /** CALX114 — accès solaire moyen (0–1) des modules de cette configuration, MESURÉ par
   *  l'appelant (`MatrixV6Options.mesuresCible`). ABSENT = non mesuré : le balayage ne
   *  fabrique aucun accès solaire, et une absence ne vaut jamais « plein soleil ». */
  accesSolaireMoyen?: number;
  /** CALX114 — dégagement (m) laissé libre au faîtage par cette configuration, MESURÉ
   *  par l'appelant. ABSENT = non mesuré (un toit plat n'a pas de faîtage). */
  degagementFaitageM?: number;
}

const ORIENT_FR: Record<AxisOrient, string> = { portrait: 'portrait', landscape: 'paysage' };

function southOrientationLabel(azimuthDeg: number, axis: AzimuthAxis): string {
  const off = ((azimuthDeg - 180 + 540) % 360) - 180; // écart au sud, (−180,180]
  if (Math.abs(off) < 1) return 'plein sud';
  const side = off < 0 ? 'sud-est' : 'sud-ouest';
  const aligned = axis === 'aligned' ? ' (aligné toit)' : '';
  return `orienté ${side} (${Math.round(norm360(azimuthDeg))}°)${aligned}`;
}

function ewOrientationLabel(axis: AzimuthAxis): string {
  return axis === 'aligned' ? 'Est-Ouest aligné toit' : 'Est-Ouest';
}



interface MatrixCfg {
  family: ConfigFamily;
  tiltDeg: number;
  azimuthDeg: number;
  orientation: AxisOrient;
  margin: AxisMargin;
  azimuthAxis: AzimuthAxis;
}

/** ACAL1902 / ACAL1752 — LE pavage d'une ligne du balayage, appelé par le balayage ET par le clic sur une ligne
 *  (`matrix.ts::renderMatrixRow`) : la pose cliquée est celle que la ligne a comptée (retraits saisis, dégagements
 *  d'obstacle, débord). `setbackM` est le retrait uniforme passé à `packConfig` (ACAL549). */
export function paveLigneMatrice(
  ring: LngLat[],
  latitudeDeg: number,
  cfg: Pick<MatrixCfg, 'family' | 'tiltDeg' | 'azimuthDeg' | 'margin'>,
  obstructions: LngLat[][],
  options: Pick<MatrixV6Options, 'overhangM' | 'obstructionClearancesM' | 'setbacksM'> = {},
  cache?: Map<string, PackResult>,
): { pack: PackResult; setbackM: number } {
  const setbackM = cfg.margin === 'keep' ? PERIMETER_SETBACK_M : 0;
  const overhangM = Math.max(0, options.overhangM ?? 0); // W109 — défaut 0 → balayage inchangé
  // PV63 — marge gardée : les trois retraits saisis ; pleine rive : tout à zéro.
  const setbacksM: Partial<PerimeterSetbacks> | undefined =
    cfg.margin === 'keep' ? options.setbacksM : { lateralM: 0, extremityM: 0, parapetM: 0 };
  const sbKey = setbacksM ? `${setbacksM.lateralM ?? ''}/${setbacksM.extremityM ?? ''}/${setbacksM.parapetM ?? ''}` : '';
  // W109 — overhangM dans la clé (sinon collision entre overhangs) ; 0 → clé/pavage inchangés.
  const key = `${cfg.family}|${cfg.tiltDeg}|${Math.round(cfg.azimuthDeg * 1000)}|${Math.round(setbackM * 1000)}|${Math.round(overhangM * 1000)}|${sbKey}`;
  let pack = cache?.get(key);
  if (!pack) {
    pack = packConfig(ring, latitudeDeg, {
      family: cfg.family,
      tiltDeg: cfg.tiltDeg,
      azimuthDeg: cfg.azimuthDeg,
      obstructions,
      setbackM,
      overhangM,
      obstructionClearancesM: options.obstructionClearancesM, // PV61 — dégagement par type d'obstacle
      setbacksM, // PV63 — retraits latéral / extrémité / acrotère
    });
    cache?.set(key, pack);
  }
  return { pack, setbackM };
}

/** L94 (Q6) — ce que le tableau lit d'un pavage : l'azimut et deux comptes, jamais les milliers de panneaux eux-mêmes. */
interface ComptePavage { azimuthDeg: number; portrait: number; landscape: number }
/** Les comptes des derniers toits balayés, par géométrie : le tableau estimé, puis ses deux affinages (seuls les rendements changent)
 *  ne pavent qu'une fois. */
const comptesParToit = memoireDuToit<ComptePavage>();
type GeometrieBalayage = Pick<MatrixV6Options, 'overhangM' | 'obstructionClearancesM' | 'setbacksM'>;

function comptesDuToit(ring: LngLat[], latitudeDeg: number, obstructions: LngLat[][], o: GeometrieBalayage): Map<string, ComptePavage> {
  return comptesParToit(ring, latitudeDeg, obstructions, o.overhangM ?? 0, o.obstructionClearancesM, o.setbacksM);
}

const cleDeCompte = (c: Pick<MatrixCfg, 'family' | 'tiltDeg' | 'azimuthDeg' | 'margin'>) => `${c.family}|${c.tiltDeg}|${c.azimuthDeg}|${c.margin}`;

function compteDeLigne(ring: LngLat[], latitudeDeg: number, cfg: MatrixCfg, obstructions: LngLat[][], options: GeometrieBalayage, comptes: Map<string, ComptePavage>): ComptePavage {
  const cle = cleDeCompte(cfg);
  let c = comptes.get(cle);
  if (!c) {
    const { pack } = paveLigneMatrice(ring, latitudeDeg, cfg, obstructions, options);
    c = { azimuthDeg: pack.azimuthDeg, portrait: pack.portrait.count, landscape: pack.landscape.count };
    comptes.set(cle, c);
  }
  return c;
}

/** Les pavages du balayage qui restent à faire sur ce toit, un par un : `balayageParTranches.ts` rend la main au navigateur entre deux. */
export function pavagesRestants(ring: LngLat[], latitudeDeg: number, obstructions: LngLat[][] = [], options: GeometrieBalayage = {}): (() => void)[] {
  const comptes = comptesDuToit(ring, latitudeDeg, obstructions, options);
  const parCle = new Map(configsDuBalayage(ring, latitudeDeg, options).map((c) => [cleDeCompte(c), c]));
  return [...parCle].filter(([cle]) => !comptes.has(cle)).map(([, c]) => () => void compteDeLigne(ring, latitudeDeg, c, obstructions, options, comptes));
}

function evalMatrixConfig(
  ring: LngLat[],
  latitudeDeg: number,
  cfg: MatrixCfg,
  needed: number,
  target: number,
  obstructions: LngLat[][],
  options: MatrixV6Options,
  tariff: TariffGrid,
  cache: Map<string, PackResult>,
  comptes: Map<string, ComptePavage>,
): MatrixEvalV6 {
  const { yieldFn, mesuresCible } = options;
  const moduleWatt = (options.moduleWatt ?? 0) > 0 ? options.moduleWatt : undefined;
  const pack = compteDeLigne(ring, latitudeDeg, cfg, obstructions, options, comptes);
  const fitCount = pack[cfg.orientation];
  const placedCount = needed > 0 ? Math.min(needed, fitCount) : fitCount;
  const kwc = (placedCount * (moduleWatt ?? PANEL2_WATT)) / 1000; // ACAL1514 — le module choisi quand l'appelant le dit
  const prod = configProduction(cfg.family, cfg.tiltDeg, pack.azimuthDeg, kwc, yieldFn, latitudeDeg);
  const savings = annualSavingsMad(prod.kwh, target, tariff);
  const orientationLabel =
    cfg.family === 'eastwest'
      ? ewOrientationLabel(cfg.azimuthAxis)
      : southOrientationLabel(pack.azimuthDeg, cfg.azimuthAxis);
  const row: MatrixEvalV6 = {
    family: cfg.family,
    tiltDeg: cfg.tiltDeg,
    azimuthDeg: pack.azimuthDeg,
    aspect: prod.aspect,
    orientation: cfg.orientation,
    margin: cfg.margin,
    azimuthAxis: cfg.azimuthAxis,
    fitCount,
    placedCount,
    kwc,
    ...productionFields(prod, target, savings),
    orientationLabel,
    layoutLabel: ORIENT_FR[cfg.orientation],
    label: `${cfg.tiltDeg}° · ${orientationLabel} · ${ORIENT_FR[cfg.orientation]}`,
  };
  // CALX114 — les mesures viennent de l'APPELANT (atelier) ou n'existent pas : sans
  // `mesuresCible`, la ligne ne porte AUCUNE clé de mesure — elle est identique à avant.
  if (mesuresCible) {
    const pave = paveLigneMatrice(ring, latitudeDeg, cfg, obstructions, options, cache).pack;
    const m = mesuresCible({ row, grid: pave[cfg.orientation], pack: pave });
    if (m && Number.isFinite(m.accesSolaireMoyen as number)) row.accesSolaireMoyen = m.accesSolaireMoyen;
    if (m && Number.isFinite(m.degagementFaitageM as number)) row.degagementFaitageM = m.degagementFaitageM;
  }
  return row;
}

/* ═══════════ CALX114 — L'OBJECTIF DU BALAYAGE EST SAISI, IL N'EST PLUS FIGÉ ═══════════
   Le comparateur ci-dessous classait TOUJOURS l'énergie annuelle posée d'abord : un
   objectif unique, écrit dans le code, que personne ne pouvait discuter. Aurora
   AutoDesigner en expose deux (`max_fit`, `energy`) ; le document v2 en NOMME cinq
   (`optimisation.cible`, CALX88). La cible devient donc un PARAMÈTRE du classement.

   TROIS RÈGLES TIENNENT CE BLOC :
   1. Sans cible saisie, le classement est CELUI D'AUJOURD'HUI — et il est NOMMÉ
      (`resoudreCibleOptimisation` rend la phrase à afficher), jamais un défaut muet.
   2. Aucun chiffre de production n'est fabriqué pour départager. Une cible qui exige
      une MESURE que le balayage ne possède pas (`ombrage`, `faitage`) est REFUSÉE en
      nommant le champ du contrat : l'absence de mesure d'ombrage ne vaut PAS plein
      soleil, et un balayage sans faîtage mesuré ne sait pas le laisser libre.
   3. Quelle que soit la cible, les départages restent la chaîne historique ci-dessous :
      le classement est déterministe, sans hasard, reproductible d'un calcul à l'autre.
   ════════════════════════════════════════════════════════════════════════════════════ */

/** CALX114 — objectif du balayage. Énumération FERMÉE : ce sont les identifiants du
 *  contrat `optimisation.cible` (CALX88), le balayage n'en invente pas un sixième. */
export type CibleOptimisation = 'compte' | 'kwc' | 'energie' | 'ombrage' | 'faitage';

/** Libellés FR des cibles (l'écran ne les réécrit pas), dans l'ordre du contrat. */
export const CIBLES_OPTIMISATION: ReadonlyArray<{ id: CibleOptimisation; label: string }> = [
  { id: 'compte', label: 'Le plus de modules posés' },
  { id: 'kwc', label: 'La plus grande puissance crête' },
  { id: 'energie', label: 'La plus grande énergie annuelle posée' },
  { id: 'ombrage', label: 'Le moins d’ombrage subi' },
  { id: 'faitage', label: 'Le faîtage laissé libre' },
];

/** La cible appliquée quand le document n'en porte AUCUNE : l'objectif historique.
 *  Elle est exportée pour être NOMMÉE à l'écran, pas pour être supposée. */
export const CIBLE_SANS_CHOIX: CibleOptimisation = 'energie';

/** Libellé FR d'une cible (chaîne vide si l'identifiant n'est pas du contrat). */
export function libelleCible(cible: CibleOptimisation): string {
  return CIBLES_OPTIMISATION.find((c) => c.id === cible)?.label ?? '';
}

/** CALX114 — le fragment `optimisation` du document v2 (CALX88), TEL QU'IL ARRIVE :
 *  les valeurs sont `unknown` parce qu'elles viennent d'un JSON, jamais du code. */
export interface ChoixOptimisation {
  cible?: unknown;
  priorite?: unknown;
  seuilAccesSolaire?: unknown;
}

/** CALX114 — mesures qu'une configuration ne porte pas d'elle-même et que seul
 *  l'atelier peut fournir (il tient la matrice d'ombrage 12×24 déjà calculée et la
 *  géométrie des pans). Une clé absente = MESURE ABSENTE, jamais une valeur supposée. */
export interface MesuresCible {
  /** Accès solaire moyen (0–1) des modules de cette configuration. */
  accesSolaireMoyen?: number;
  /** Dégagement (m) laissé libre au faîtage par cette configuration. */
  degagementFaitageM?: number;
}

/** CALX114 — ce que l'appelant reçoit pour mesurer UNE configuration : la ligne telle
 *  qu'elle vient d'être évaluée et le pavage DÉJÀ calculé (positions réelles). */
export interface ConfigurationMesurable {
  row: MatrixEvalV6;
  grid: PanelGrid;
  pack: PackResult;
}

/** CALX114 — la cible réellement appliquée au classement, et POURQUOI. */
export interface CibleResolue {
  /** La cible qui classe vraiment le balayage. */
  appliquee: CibleOptimisation;
  /** La cible SAISIE dans le document, ou null quand le document n'en porte aucune. */
  saisie: CibleOptimisation | null;
  /** Vrai quand une cible saisie a dû être écartée (inconnue, ou sans mesure). */
  refusee: boolean;
  /** Le champ du contrat nommé par le refus, ou null. */
  champ: string | null;
  /** Phrase FR à afficher : elle nomme ce qui classe, et pourquoi. */
  motif: string;
}

/** Les cibles connues du contrat, pour relire une valeur venue d'un JSON. */
const CIBLES_CONNUES: ReadonlyArray<CibleOptimisation> = CIBLES_OPTIMISATION.map((c) => c.id);

/** Le champ du contrat v2 que les refus de cible NOMMENT (CALX88). */
const CHAMP_CIBLE = 'optimisation.cible';

/** La cible appliquée faute de mieux, écrite une fois pour toutes les phrases. */
const CLASSEMENT_HISTORIQUE = 'classement sur l’énergie annuelle posée, l’objectif historique';

/**
 * CALX114 — quelle cible classe VRAIMENT ce balayage, et pourquoi ? PURE.
 *
 * `mesures` dit quelles mesures le balayage a réellement obtenues de l'appelant :
 * une cible qui en dépend sans elles est REFUSÉE en nommant `optimisation.cible`,
 * plutôt que de classer sur une valeur inventée (D-CALX 7). Aucun cas ne renvoie une
 * cible sans phrase : un défaut muet serait indiscernable d'un choix.
 */
export function resoudreCibleOptimisation(
  optimisation: ChoixOptimisation | null | undefined,
  mesures: { accesSolaire?: boolean; faitage?: boolean } = {},
): CibleResolue {
  const brute = optimisation?.cible;
  if (brute == null || brute === '') {
    return {
      appliquee: CIBLE_SANS_CHOIX,
      saisie: null,
      refusee: false,
      champ: null,
      motif: `Aucun objectif saisi sur ce document (« ${CHAMP_CIBLE} » absente) : ${CLASSEMENT_HISTORIQUE}.`,
    };
  }
  const saisie = CIBLES_CONNUES.find((c) => c === brute) ?? null;
  if (!saisie) {
    return {
      appliquee: CIBLE_SANS_CHOIX,
      saisie: null,
      refusee: true,
      champ: CHAMP_CIBLE,
      motif:
        `« ${CHAMP_CIBLE} » : « ${String(brute)} » n’est pas un objectif du contrat — ` +
        `aucun comparateur ne lui correspond, donc ${CLASSEMENT_HISTORIQUE}.`,
    };
  }
  if (saisie === 'ombrage' && !mesures.accesSolaire) {
    return {
      appliquee: CIBLE_SANS_CHOIX,
      saisie,
      refusee: true,
      champ: CHAMP_CIBLE,
      motif:
        `Objectif « ${libelleCible('ombrage')} » écarté : aucun accès solaire n’est mesuré sur ce toit ` +
        `(aucune obstruction renseignée), et une mesure absente ne vaut pas plein soleil — ${CLASSEMENT_HISTORIQUE}.`,
    };
  }
  if (saisie === 'faitage' && !mesures.faitage) {
    return {
      appliquee: CIBLE_SANS_CHOIX,
      saisie,
      refusee: true,
      champ: CHAMP_CIBLE,
      motif:
        `Objectif « ${libelleCible('faitage')} » écarté : le dégagement au faîtage n’est mesuré sur aucune ` +
        `configuration de ce balayage — ${CLASSEMENT_HISTORIQUE}.`,
    };
  }
  return {
    appliquee: saisie,
    saisie,
    refusee: false,
    champ: null,
    motif: `Objectif saisi sur ce document : ${libelleCible(saisie).toLowerCase()}.`,
  };
}

/**
 * CALX114 — critère PRIMAIRE de la cible : +1 si `a` l'emporte, −1 si `b` l'emporte,
 * 0 si la cible ne sait pas les départager (elle passe alors la main à la chaîne
 * historique, qui est déterministe). PURE.
 *
 * `kwc` compare la puissance crête POSÉE. Avec le seul modèle de panneau du catalogue
 * (`PANEL2_WATT`), cette puissance suit le nombre posé : les deux cibles élisent donc
 * aujourd'hui la même ligne, et elles divergeront le jour où plusieurs puissances
 * unitaires coexisteront. On ne fabrique pas une différence pour les distinguer.
 */
function comparerCible(a: MatrixEvalV6, b: MatrixEvalV6, cible: CibleOptimisation): number {
  if (cible === 'compte') {
    if (a.placedCount === b.placedCount) return 0;
    return a.placedCount > b.placedCount ? 1 : -1;
  }
  if (cible === 'kwc') {
    if (Math.abs(a.kwc - b.kwc) <= EVAL_EPS) return 0;
    return a.kwc > b.kwc ? 1 : -1;
  }
  if (cible === 'ombrage') {
    const sa = a.accesSolaireMoyen;
    const sb = b.accesSolaireMoyen;
    // Une configuration NON mesurée ne se compare pas : la cible se tait plutôt que de
    // la traiter comme non ombragée.
    if (!Number.isFinite(sa as number) || !Number.isFinite(sb as number)) return 0;
    if (Math.abs((sa as number) - (sb as number)) <= EVAL_EPS) return 0;
    return (sa as number) > (sb as number) ? 1 : -1;
  }
  if (cible === 'faitage') {
    const da = a.degagementFaitageM;
    const db = b.degagementFaitageM;
    if (!Number.isFinite(da as number) || !Number.isFinite(db as number)) return 0;
    if (Math.abs((da as number) - (db as number)) <= EVAL_EPS) return 0;
    // « Laisser le faîtage libre » = en garder le PLUS de dégagement.
    return (da as number) > (db as number) ? 1 : -1;
  }
  return 0; // `energie` : le critère primaire EST le premier maillon de la chaîne.
}

/**
 * `a` meilleure que `b` ? Énergie POSÉE d'abord (encode l'adéquation, tout plafonné
 * au besoin), puis rendement/panneau, moins de matériel, garder la marge, Sud avant
 * E-O, plus proche du plein sud, inclinaison plus raide, portrait. Départages
 * déterministes — JAMAIS de hasard.
 *
 * CALX114 — `cible` choisit le critère PRIMAIRE ; la chaîne ci-dessous départage
 * ensuite, inchangée. Appel à deux arguments = objectif historique, octet pour octet.
 */
export function betterMatrixV6(
  a: MatrixEvalV6,
  b: MatrixEvalV6,
  cible: CibleOptimisation = CIBLE_SANS_CHOIX,
): boolean {
  if (cible !== CIBLE_SANS_CHOIX) {
    const primaire = comparerCible(a, b, cible);
    if (primaire !== 0) return primaire > 0;
  }
  const d = departageBase(a, b);
  if (d !== undefined) return d;
  const t = departageAspect(a, b);
  if (t !== undefined) return t;
  return a.orientation === 'portrait' && b.orientation !== 'portrait';
}

export interface MatrixV6Options {
  city?: string;
  /** Rendement spécifique PVGIS injecté (sinon table committée seule). */
  yieldFn?: YieldFn;
  /** Ouvre l'axe aligné-toit même si le toit est ~plein-sud (tests/cohérence). */
  forceAligned?: boolean;
  /** W109 — débord panneaux autorisé au-delà de la rive (m). Défaut 0 → calepinage inchangé. */
  overhangM?: number;
  /** PV61 — dégagement (m) par obstruction (même ordre que `obstructions`). Absent → uniforme. */
  obstructionClearancesM?: number[];
  /** PV63 — retraits de rive séparés (latéral / extrémité / acrotère) quand la marge est gardée. */
  setbacksM?: Partial<PerimeterSetbacks>;
  /** ACAL1918 — le nombre de panneaux voulu POSÉ à l'écran (> 0) : il remplace le besoin déduit de la facture pour
   *  plafonner chaque ligne. Absent / 0 → besoin déduit de la facture, comme avant. */
  neededPanelsPose?: number;
  /** CALX114 — le fragment `optimisation` SAISI dans le document (CALX88). Absent →
   *  objectif historique, NOMMÉ dans `MatrixV6Result.cible`. */
  optimisation?: ChoixOptimisation | null;
  /** CALX114 — mesure d'UNE configuration par l'appelant (accès solaire lu de la
   *  matrice d'ombrage déjà calculée, dégagement au faîtage). Absent → aucune ligne
   *  n'est mesurée, et les cibles qui en dépendent sont refusées en le disant. */
  mesuresCible?: (config: ConfigurationMesurable) => MesuresCible | null | undefined;
  /** ACAL1514 — puissance (Wc) du module CHOISI : le tableau « Comparer les poses » compte en kWc avec elle, comme
   *  l'en-tête. Absent / non positif → `PANEL2_WATT`, chiffres inchangés. N'agit que sur le kWc (donc le kWh et le %). */
  moduleWatt?: number;
}

export interface MatrixV6Result {
  targetAnnualKwh: number;
  neededPanels: number;
  roofAlignedAzimuthDeg: number;
  offSouthDeg: number;
  roofLimited: boolean;
  /** Contour rentrant : le remplissage automatique peut loger plus que toute ligne (pose par ailes) — aucun « maximum » n'est annoncé. */
  maxInconnu?: true;
  /** TOUTES les configs évaluées : la MATRICE complète à afficher. */
  rows: MatrixEvalV6[];
  /** Le VRAI maximum sur tout le balayage (plafonné au besoin). */
  winner: MatrixEvalV6;
  /** Description « ligne à part » de l'optimum, badge « Recommandé ». */
  optimumRow: { label: string; reason: string; yieldSource: YieldSource };
  /** CALX114 — l'objectif qui a CLASSÉ ce balayage, avec sa phrase : le tableau
   *  l'affiche sur la ligne « Recommandé », y compris quand rien n'a été saisi. */
  cible: CibleResolue;
  evaluated: number;
  yieldSource: YieldSource;
}

/** Toutes les configurations du balayage, dans l'ordre d'évaluation. */
function configsDuBalayage(ring: LngLat[], latitudeDeg: number, options: Pick<MatrixV6Options, 'setbacksM'>): MatrixCfg[] {
  const roofAz = roofDominantAzimuthDeg(ring);
  const offSouthDeg = ((roofAz - 180 + 540) % 360) - 180;
  const orientations: AxisOrient[] = ['portrait', 'landscape'];
  const margins: AxisMargin[] = retraitsSaisis(options.setbacksM) ? ['keep'] : ['keep', 'remove']; // ACAL1902
  const alignedAz = round1(norm360(roofAz));
  const poses = (family: ConfigFamily, azimuthDeg: number, tilts: readonly number[], azimuthAxis: AzimuthAxis): MatrixCfg[] =>
    tilts.flatMap((tiltDeg) => margins.flatMap((margin) => orientations.map((orientation) => ({ family, tiltDeg, azimuthDeg, orientation, margin, azimuthAxis }))));
  return [
    ...uniqueAz([...uniqueAz(southSpanAzimuths()), alignedAz]).flatMap((az) =>
      poses('south', az, matrixTiltGrid(latitudeDeg), Math.abs(az - alignedAz) < 0.5 && Math.abs(offSouthDeg) >= 2 ? 'aligned' : Math.abs(az - 180) < 0.5 ? 'south' : 'span')),
    ...uniqueAz([90, norm360(roofAz - 90)]).flatMap((az) => poses('eastwest', az, EW_TILTS, Math.abs(az - 90) < 0.5 ? 'south' : 'aligned')),
  ];
}

/**
 * BALAYAGE DENSE qui RENVOIE la matrice complète + le vrai optimum. Couvre la grille
 * fine d'inclinaisons, l'azimut {sud ±45° par pas de 15°, aligné toit} et le mode
 * Est-Ouest dos à dos, en portrait ET paysage, marge gardée/retirée. Production PVGIS
 * au GPS exact (repli table), espacement inter-rangées sans-ombre conservé. Le gagnant
 * est le maximum d'énergie POSÉE, plafonné au besoin.
 */
export function fineGridMatrixV6(
  ring: LngLat[],
  latitudeDeg: number,
  monthlyBillMad: number,
  obstructions: LngLat[][] = [],
  options: MatrixV6Options = {},
): MatrixV6Result {
  const tariff = tariffForCity(options.city);
  const target = billToAnnualKwh(monthlyBillMad, tariff);
  // ACAL1918 — la cible POSÉE à l'écran (nombre voulu) plafonne chaque ligne : le nombre annoncé est celui de la pose au clic.
  const needed = (options.neededPanelsPose ?? 0) > 0 ? Math.round(options.neededPanelsPose as number) : neededPanelsForTarget(target, latitudeDeg);
  const roofAz = roofDominantAzimuthDeg(ring);
  const offSouthDeg = ((roofAz - 180 + 540) % 360) - 180;
  const cache = new Map<string, PackResult>();
  const comptes = comptesDuToit(ring, latitudeDeg, obstructions, options);

  const rows: MatrixEvalV6[] = [];
  const vues = new Set<string>(); // ACAL1918
  let anyPvgis = false;
  // CALX114 — mesures RÉELLEMENT obtenues sur ce balayage (elles décident si une cible
  // qui en dépend peut classer quoi que ce soit).
  let aAccesSolaire = false;
  let aFaitage = false;

  const consider = (cfg: MatrixCfg) => {
    const e = evalMatrixConfig(ring, latitudeDeg, cfg, needed, target, obstructions, options, tariff, cache, comptes);
    // ACAL1918 — une pose déjà listée (même libellé, mêmes nombres, même énergie — typiquement marge gardée /
    // retirée sans effet sur ce toit) n'est pas listée deux fois ; la première, dans l'ordre d'évaluation, reste.
    const signature = `${e.label}|${e.fitCount}|${e.placedCount}|${Math.round(e.annualKwh)}`;
    if (vues.has(signature)) return;
    vues.add(signature);
    rows.push(e);
    if (e.yieldSource === 'pvgis') anyPvgis = true;
    if (Number.isFinite(e.accesSolaireMoyen as number)) aAccesSolaire = true;
    if (Number.isFinite(e.degagementFaitageM as number)) aFaitage = true;
  };

  for (const cfg of configsDuBalayage(ring, latitudeDeg, options)) consider(cfg);

  // CALX114 — l'objectif est résolu APRÈS le balayage (il faut savoir ce qui a été
  // mesuré), puis le gagnant est élu en parcourant les lignes DANS L'ORDRE D'ÉVALUATION :
  // à objectif historique, c'est exactement l'élection d'avant.
  const cible = resoudreCibleOptimisation(options.optimisation, {
    accesSolaire: aAccesSolaire,
    faitage: aFaitage,
  });
  let winner: MatrixEvalV6 | null = null;
  for (const e of rows) if (!winner || betterMatrixV6(e, winner, cible.appliquee)) winner = e;

  const w = winner!;
  const pct = Math.round(w.pctOfTarget);
  const reason =
    w.family === 'eastwest'
      ? `L'Est-Ouest dos à dos loge ${w.placedCount} panneaux et couvre ~${pct} % du besoin — plus d'énergie totale que le plein sud sur ce toit.`
      : w.orientationLabel === 'plein sud'
        ? `À ${w.tiltDeg}° plein sud, ${w.placedCount} panneaux couvrent ~${pct} % du besoin avec le meilleur rendement par panneau.`
        : `${w.orientationLabel} à ${w.tiltDeg}° loge ${w.placedCount} panneaux et couvre ~${pct} % — plus d'énergie totale que les configs standard.`;

  return {
    targetAnnualKwh: target,
    neededPanels: needed,
    roofAlignedAzimuthDeg: roofAz,
    offSouthDeg,
    roofLimited: needed > 0 && w.placedCount < needed,
    ...(contourRentrant(ring) && rows.every((r) => r.fitCount <= BUDGET_PANNEAUX) ? { maxInconnu: true as const } : {}),
    rows,
    winner: w,
    optimumRow: {
      label: `Optimum calculé — inclinaison ${w.tiltDeg}°, ${w.orientationLabel}, ${w.layoutLabel}`,
      reason,
      yieldSource: anyPvgis ? 'pvgis' : 'estimate',
    },
    cible, // CALX114
    evaluated: rows.length,
    yieldSource: anyPvgis ? 'pvgis' : 'estimate',
  };
}

/**
 * Couples (tilt°, aspect PVGIS) que la matrice va RÉELLEMENT interroger sur ce toit.
 * Le rendement spécifique étant indépendant de la taille, le page-script les préfetche
 * (kWc=1) au GPS exact, met en cache, et bâtit `YieldFn` — réutilisé par tout le
 * tableau et tous les bascules. Garde page et moteur synchronisés.
 */
export function pvgisMatrixCandidatePairs(
  latitudeDeg: number,
  roofAz: number,
): { tiltDeg: number; aspect: number }[] {
  const out = new Map<string, { tiltDeg: number; aspect: number }>();
  const add = (t: number, a: number) => out.set(`${t}|${round1(a)}`, { tiltDeg: t, aspect: round1(a) });
  const tilts = matrixTiltGrid(latitudeDeg);
  const southAzes = uniqueAz([...southSpanAzimuths(), norm360(roofAz)]);
  for (const az of southAzes) for (const t of tilts) add(t, az - 180);
  const ewAzes = uniqueAz([90, norm360(roofAz - 90)]);
  for (const az of ewAzes) for (const t of EW_TILTS) {
    const base = az - 90;
    add(t, base - 90);
    add(t, base + 90);
  }
  return [...out.values()];
}

// ── Balayage PVGIS COARSE-THEN-FINE (rapide, dans les limites de débit) ───────────
// Le rendement spécifique est indépendant de la taille → on l'interroge UNE fois par
// (tilt, aspect). Pour rester rapide et poli avec PVGIS, on procède en deux temps :
// 1) une grille GROSSIÈRE d'inclinaisons (tous les aspects) pour trouver la BASE ;
// 2) un RAFFINEMENT (grille fine complète) autour de l'aspect gagnant. Les cellules
//    non interrogées retombent gracieusement sur l'estimation maison (« estimé »).

/** Grille GROSSIÈRE d'inclinaisons (0/15/30° + optimum), bornée [0, 35]. */
export function coarseTiltGrid(latitudeDeg: number): number[] {
  const base = [0, 15, 30];
  const opt = optimalSouthTiltDeg(latitudeDeg);
  const set = new Set(base);
  if (opt >= 0 && opt <= 35) set.add(opt);
  return [...set].sort((a, b) => a - b);
}

/** PHASE 1 — couples (tilt°, aspect) GROSSIERS : tous les aspects candidats, mais
 *  seulement les inclinaisons grossières → trouve la base sans saturer PVGIS. */
export function pvgisCoarsePairs(
  latitudeDeg: number,
  roofAz: number,
): { tiltDeg: number; aspect: number }[] {
  const out = new Map<string, { tiltDeg: number; aspect: number }>();
  const add = (t: number, a: number) => out.set(`${t}|${round1(a)}`, { tiltDeg: t, aspect: round1(a) });
  const tilts = coarseTiltGrid(latitudeDeg);
  const southAzes = uniqueAz([...southSpanAzimuths(), norm360(roofAz)]);
  for (const az of southAzes) for (const t of tilts) add(t, az - 180);
  // L'Est-Ouest n'a que 3 inclinaisons : on les couvre toutes dès la phase grossière.
  const ewAzes = uniqueAz([90, norm360(roofAz - 90)]);
  for (const az of ewAzes) for (const t of EW_TILTS) {
    const base = az - 90;
    add(t, base - 90);
    add(t, base + 90);
  }
  return [...out.values()];
}

/** PHASE 2 — couples (tilt°, aspect) de RAFFINEMENT : la grille FINE complète aux
 *  aspects voisins (± un pas) de l'aspect gagnant trouvé en phase 1, pour résoudre
 *  précisément l'inclinaison optimale dans la base. Les aspects loin de la base
 *  gardent leurs cellules fines en « estimé » (volontaire). */
export function pvgisRefinePairs(
  latitudeDeg: number,
  roofAz: number,
  winnerAspectDeg: number,
): { tiltDeg: number; aspect: number }[] {
  const out = new Map<string, { tiltDeg: number; aspect: number }>();
  const add = (t: number, a: number) => out.set(`${t}|${round1(a)}`, { tiltDeg: t, aspect: round1(a) });
  const tilts = matrixTiltGrid(latitudeDeg); // grille FINE complète
  const wa = round1(winnerAspectDeg);
  const southAspects = uniqueAz([...southSpanAzimuths(), norm360(roofAz)]).map((az) => round1(az - 180));
  const near = southAspects.filter((a) => Math.abs(a - wa) <= SOUTH_SPAN_STEP_DEG + 0.5);
  for (const a of near) for (const t of tilts) add(t, a);
  return [...out.values()];
}

export type MatrixSortKey = 'annualKwh' | 'placedCount' | 'pctOfTarget';

/** Tri stable du tableau par kWh/an, nombre de panneaux, ou % du besoin couvert. */
export function sortMatrix(rows: MatrixEvalV6[], key: MatrixSortKey, dir: 'asc' | 'desc' = 'desc'): MatrixEvalV6[] {
  const sign = dir === 'desc' ? -1 : 1;
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => {
      const d = a.r[key] - b.r[key];
      if (Math.abs(d) > EVAL_EPS) return sign * d;
      return a.i - b.i; // stable
    })
    .map((x) => x.r);
}

/** Clé de regroupement/filtre du tableau (par orientation/pose) — garde la longue
 *  liste lisible sur un téléphone. */
export function matrixGroupKey(row: MatrixEvalV6): string {
  if (row.family === 'eastwest') return `Est-Ouest · ${row.layoutLabel}`;
  return `${row.orientationLabel.replace(/\s*\(\d+°\)/, '').replace(/\s*\(aligné toit\)/, '')} · ${row.layoutLabel}`;
}
