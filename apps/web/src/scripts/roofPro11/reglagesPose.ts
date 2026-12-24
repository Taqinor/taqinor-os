/**
 * R105-12 — les RÉGLAGES de pose dans la photo d'Annuler / Rétablir.
 *
 * La photo d'atelier (`layoutHistory.ts::WorkshopSnapshot`) portait le tracé, les obstacles, les zones et l'occupation,
 * jamais les réglages : dix gestes mêlés, trois revenaient, puis « Rien à annuler ». Ce module dit ce qu'est un réglage
 * de pose (`ReglagesPose`, copié en profondeur) et ce qu'est la pose qu'il a donnée (`PavagePose`, gardée PAR RÉFÉRENCE :
 * le plan et les résultats du solveur sont toujours remplacés, jamais modifiés en place). Rendre les deux rend
 * exactement l'écran précédent, même quand le rendement a été affiné entre-temps.
 *
 * Les gestes qui photographient et la remise en place à l'écran vivent dans `gesteReglage.ts`.
 */
import { type Ctx, type PinnedAxis, type PitchedLocks, type SelState } from './context';
import { type PrioriteRemplissage } from './optimizer';
import { type LayoutPlan } from './types';

/** Le décalage du pavage dû à la priorité de remplissage, et le pavage sur lequel il a été appliqué. */
export interface DecalageRemplissage { dx: number; dy: number; grille: LayoutPlan['grid'] | null }

/** Tout ce que la personne peut régler sur la pose, en valeurs simples (JSON-sûres). */
export interface ReglagesPose {
  /** Famille, inclinaison, sens de pose, azimut et marge (« Garder la rive » / « Pleine rive »). */
  sel: SelState;
  /** Les axes tenus par la personne (toit plat), triés. */
  pinned: PinnedAxis[];
  /** Sens et marge tenus en toit en pente. */
  pitchedLocks: PitchedLocks;
  /** Vrai : la pose suit la recommandation (rien n'est tenu). */
  useRecommended: boolean;
  /** Retraits latéral, d'extrémité, d'acrotère et de joint (m). */
  setbacks?: NonNullable<Ctx['setbacks']>;
  /** Débord autorisé (m). */
  overhangM: number;
  /** Écarts entre colonnes et entre rangées (m). */
  colGapM?: number;
  rowGapExtraM?: number;
  /** Faîtage et écart entre chevrons de l'est-ouest (m) ; `null` = valeur par défaut. */
  ewRidgeGapM?: number | null;
  ewInterTentGapM?: number | null;
  /** Retrait de rive et écart du placement libre (m), et le sens / l'inclinaison qu'il garde. */
  freeMargins?: Ctx['freeMargins'];
  poseLibreFigee?: Ctx['poseLibreFigee'];
  alleeTechnique?: Ctx['alleeTechnique'];
  /** Priorité de remplissage choisie. */
  prioriteRemplissage?: PrioriteRemplissage;
  /** Le besoin tapé à la main (`data-saisi` du champ) : la note sous le champ le lit. */
  besoinSaisi?: string;
  /** Face déduite du pan voisin (la note de face le dit). */
  facingAutoInferred?: boolean;
  /** L'état montré par les puces de pose : enfoncée ou non, et le sens retenu que dit la puce « Auto ». */
  puces?: Record<string, [enfoncee: string | null, retenu?: string]>;
}

/** La pose que ces réglages ont donnée : plan dessiné, résultats du solveur, carte affichée. Références, jamais modifiées. */
export type PavagePose = Pick<Ctx, 'layoutPlan' | 'layoutOptimalCount' | (typeof RESULTATS)[number]>;

/** Ce que le solveur a calculé pour la pose affichée : remplacé à chaque résolution, jamais modifié en place. */
const RESULTATS = ['rec', 'liveResult', 'pitchedRec', 'pitchedLiveResult', 'matrixResult', 'pvgisPerKwc', 'pitchedPvgisPerKwc',
  'decalageRemplissage', 'carteAffichee', 'configAffichee'] as const;
const SIMPLES = ['colGapM', 'rowGapExtraM', 'ewRidgeGapM', 'ewInterTentGapM', 'prioriteRemplissage', 'facingAutoInferred'] as const;
const OBJETS = ['freeMargins', 'poseLibreFigee', 'alleeTechnique'] as const;
const AXES = ['family', 'tilt', 'orient', 'azimuth', 'margin', 'variant'] as const;
const PUCES_DE_POSE = [...AXES.map((a) => `[data-${a}]`), '#rp9-tilt-reco'].join(',');

const copie = <T>(v: T): T => (v === undefined || v === null ? v : (JSON.parse(JSON.stringify(v)) as T));
const puces = (): HTMLElement[] => (typeof document === 'undefined' || !document.querySelectorAll ? [] : Array.from(document.querySelectorAll<HTMLElement>(PUCES_DE_POSE)));
const cleDePuce = (b: HTMLElement): string => AXES.map((a) => b.dataset?.[a] ?? '').join('|');
export const champDuBesoin = (): HTMLInputElement | null =>
  (typeof document === 'undefined' ? null : (document.getElementById('rp9-need-input') as HTMLInputElement | null));

/** Copie profonde des réglages (la photo ne partage rien avec l'état vivant). */
export const copierReglages = (r: ReglagesPose | undefined): ReglagesPose | undefined => copie(r);

/** Photographie les réglages ; `undefined` quand `ctx` n'en porte pas (hôte ou test antérieur). */
export function photoReglages(ctx: Ctx): ReglagesPose | undefined {
  if (!ctx.sel || !ctx.pinned || !ctx.pitchedLocks) return undefined;
  const r: ReglagesPose = {
    sel: { ...ctx.sel }, pinned: [...ctx.pinned].sort(), pitchedLocks: { ...ctx.pitchedLocks }, useRecommended: ctx.useRecommended,
    setbacks: copie(ctx.setbacks), overhangM: ctx.overhangM, besoinSaisi: champDuBesoin()?.dataset?.saisi,
    puces: Object.fromEntries(puces().map((b) => [cleDePuce(b), [b.getAttribute('aria-pressed'), b.dataset?.retenu]])),
  };
  for (const k of [...SIMPLES, ...OBJETS] as const) if (ctx[k] !== undefined) (r as unknown as Record<string, unknown>)[k] = copie(ctx[k]);
  return r;
}

/** Photographie la pose courante, par référence ; `undefined` sans plan dessiné. */
export function photoPavage(ctx: Ctx): PavagePose | undefined {
  if (!ctx.layoutPlan) return undefined;
  const p: Record<string, unknown> = { layoutPlan: ctx.layoutPlan, layoutOptimalCount: ctx.layoutOptimalCount };
  for (const k of RESULTATS) p[k] = ctx[k];
  return p as unknown as PavagePose;
}

/** Vide puis remplit EN PLACE : `setbacks` et `pitchedLocks` sont des références tenues partout. */
function remplacer(cible: object, source: object): void {
  for (const k of Object.keys(cible)) if (!(k in source)) delete (cible as Record<string, unknown>)[k];
  Object.assign(cible, source);
}

/** Rend les réglages photographiés à `ctx` (les champs de la page sont remis par `gesteReglage.ts`). */
export function rendreReglages(ctx: Ctx, photo: ReglagesPose): void {
  const r = copie(photo);
  ctx.sel = r.sel;
  ctx.pinned.clear();
  for (const axe of r.pinned) ctx.pinned.add(axe);
  remplacer(ctx.pitchedLocks, r.pitchedLocks);
  ctx.useRecommended = r.useRecommended;
  if (ctx.setbacks && r.setbacks) remplacer(ctx.setbacks, r.setbacks);
  ctx.overhangM = r.overhangM;
  for (const k of [...SIMPLES, ...OBJETS] as const) if (k in r || ctx[k] !== undefined) (ctx as unknown as Record<string, unknown>)[k] = r[k];
  const besoin = champDuBesoin();
  if (besoin && r.besoinSaisi !== undefined) besoin.dataset.saisi = r.besoinSaisi;
  else if (besoin) delete besoin.dataset.saisi;
}

/** Remet l'état des puces de pose, tel que photographié. */
export function rendrePuces(photo: ReglagesPose): void {
  for (const b of puces()) {
    const [enfoncee, retenu] = photo.puces?.[cleDePuce(b)] ?? [];
    if (enfoncee === undefined) continue; // la page a changé de puces : l'état calculé reste
    if (enfoncee === null) b.removeAttribute('aria-pressed'); else b.setAttribute('aria-pressed', enfoncee);
    if (retenu) b.dataset.retenu = retenu; else delete b.dataset.retenu;
  }
}

/** Rend à `ctx` les résultats du solveur photographiés avec la pose. */
export function rendreResultats(ctx: Ctx, p: PavagePose): void {
  for (const k of RESULTATS) (ctx as unknown as Record<string, unknown>)[k] = p[k];
}
