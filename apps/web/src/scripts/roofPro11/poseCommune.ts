/**
 * P102-01 (suite) — la pose À LA MAIN (« + », Remplir, glisser, coller, mini-plan, placement libre) laisse vide la partie
 * commune à deux pans, comme le pavage automatique (`avecPartiesCommunes`). Un panneau déjà posé là par un dossier rouvert
 * n'est ni retiré ni déplacé : il peut seulement en sortir.
 */
import { panelCornersFor, polyOverlap, toENU, type FreeGeom, type Vec2 } from '../../lib/freeLayout';
import { nearestCell, type LayoutState } from '../../lib/layoutVariability';
import { type LngLat } from '../../lib/roof';
import { DEG2M, DEG2RAD } from './constants';
import { type Ctx } from './context';
import { freeGeomFrom } from './freeMode';
import { resnapEnMasse, type CentreASnapper } from './layoutResnap';
import { superpositions } from './recouvrementPans';
import { type LayoutPlan } from './types';

type CtxPose = Pick<Ctx, 'areas' | 'activeAreaId' | 'vertices' | 'surfacesPose' | 'layoutPlan' | 'layoutState'>;

/** Un panneau posé BORD CONTRE BORD avec l'autre pan est accepté : la partie commune est rentrée de 2 mm. */
const RENTREE_M = 0.002;

/** Un morceau convexe rentré de `RENTREE_M` ; vide s'il est plus mince que cela. PUR. */
function rentrer(morceau: readonly Vec2[]): Vec2[] {
  const aire2 = morceau.reduce((s, q, i) => { const r = morceau[(i + 1) % morceau.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0);
  const direct = aire2 < 0 ? [...morceau].reverse() : [...morceau];
  let sortie: Vec2[] = direct;
  direct.forEach((a, i) => {
    const b = direct[(i + 1) % direct.length];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(long > 0)) return;
    const dedans = (p: Vec2) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / long - RENTREE_M;
    sortie = sortie.flatMap((q, k) => {
      const r = sortie[(k + 1) % sortie.length], [dq, dr] = [dedans(q), dedans(r)];
      const garde: Vec2[] = dq >= 0 ? [q] : [];
      if ((dq > 0 && dr < 0) || (dq < 0 && dr > 0)) garde.push([q[0] + ((r[0] - q[0]) * dq) / (dq - dr), q[1] + ((r[1] - q[1]) * dq) / (dq - dr)]);
      return garde;
    });
  });
  return sortie.length >= 3 ? sortie : [];
}

const duPanActif = (ctx: CtxPose) => superpositions(ctx).filter((s) => s.a.actif);

/** Des morceaux `[lng, lat]` dans le repère (ENU, mètres) du pavage, rentrés de 2 mm. */
function dansLeRepere(morceaux: readonly LngLat[][], [lng0, lat0]: readonly [number, number]): Vec2[][] {
  const cosLat = Math.cos(lat0 * DEG2RAD);
  return morceaux.map((m) => rentrer(m.map(([lng, lat]) => [(lng - lng0) * DEG2M * cosLat, (lat - lat0) * DEG2M] as Vec2))).filter((m) => m.length);
}

/** La géométrie du placement libre, avec ce que le pan ouvert partage avec un autre : refusé comme un obstacle, nommé `pan`. */
export function avecAutresPans(g: FreeGeom | null, ctx: CtxPose): FreeGeom | null {
  const communes = g && ctx.layoutPlan ? duPanActif(ctx) : [];
  if (!g || !ctx.layoutPlan || !communes.length) return g;
  const rings = dansLeRepere(communes.flatMap((s) => s.morceaux), ctx.layoutPlan.pack.origin);
  return { ...g, obstacles: [...g.obstacles, ...rings.map((ring) => ({ ring, clearanceM: 0, autrePan: true as const }))] };
}

/** Rangs des modules `centres` dont l'empreinte entre dans l'un des `morceaux`. */
export function rangsDansLesMorceaux(ctx: Pick<CtxPose, 'layoutPlan'>, centres: readonly { cx: number; cy: number; angleDeg?: number }[], morceaux: readonly LngLat[][]): number[] {
  const g = freeGeomFrom(ctx.layoutPlan, []);
  if (!g || !ctx.layoutPlan || !morceaux.length) return [];
  const uv = (p: Vec2): Vec2 => [p[0] * g.u[0] + p[1] * g.u[1], p[0] * g.s[0] + p[1] * g.s[1]];
  // un anneau plus loin que sa portée et celle du module n'est pas comparé (10 000 modules, un petit coin partagé)
  const anneaux = dansLeRepere(morceaux, ctx.layoutPlan.pack.origin).map((r) => {
    const centre = [0, 1].map((k) => r.reduce((s, p) => s + p[k], 0) / r.length);
    const portee = Math.max(...r.map((p) => Math.hypot(p[0] - centre[0], p[1] - centre[1]))) + Math.hypot(g.widthM, g.depthM);
    return { centre, portee, ring: r.map(uv) };
  });
  return centres.flatMap((c, i) => {
    const proches = anneaux.filter((a) => Math.abs(c.cx - a.centre[0]) <= a.portee && Math.abs(c.cy - a.centre[1]) <= a.portee);
    if (!proches.length) return [];
    const coins = panelCornersFor(g, c);
    return proches.some((a) => polyOverlap(coins, a.ring)) ? [i] : [];
  });
}

/** L'empreinte au sol des modules `centres` d'un pavage, en `[lng, lat]`. */
export function empreintes(plan: LayoutPlan, centres: readonly { cx: number; cy: number; angleDeg?: number }[]): LngLat[][] {
  const g = freeGeomFrom(plan, []);
  if (!g) return [];
  const [lng0, lat0] = plan.pack.origin;
  const cosLat = Math.cos(lat0 * DEG2RAD);
  return centres.map((c) => panelCornersFor(g, c).map(([p, q]) => toENU(g, p, q)).map(([x, y]) => [lng0 + x / (DEG2M * cosLat), lat0 + y / DEG2M] as LngLat));
}

/** Des positions sans celles qui tombent dans ce que le pan ouvert partage avec un autre. */
export function horsPartieCommune<C extends { cx: number; cy: number; angleDeg?: number }>(ctx: CtxPose, centres: C[]): C[] {
  const communes = new Set(rangsDansLesMorceaux(ctx, centres, duPanActif(ctx).flatMap((s) => s.morceaux)));
  return communes.size ? centres.filter((_, i) => !communes.has(i)) : centres;
}

const AUCUNE: ReadonlySet<number> = new Set<number>();
const memoire = new WeakMap<object, { paires: unknown; plan: unknown; somme: number; cases: ReadonlySet<number> }>();

/** Les cases du pavage qui tombent dans la partie commune (relues seulement si un contour, le plan ou les cases ont bougé). */
function casesCommunes(ctx: CtxPose, etat: LayoutState): ReadonlySet<number> {
  const paires = superpositions(ctx);
  const communes = paires.filter((s) => s.a.actif);
  if (!communes.length || !ctx.layoutPlan) return AUCUNE;
  const somme = etat.cells.reduce((s, c, i) => s + c.cx * (i + 1) + c.cy * (i + 0.5), etat.cells.length); // les cases sont translatées sur place
  const deja = memoire.get(etat);
  if (deja && deja.paires === paires && deja.plan === ctx.layoutPlan && deja.somme === somme) return deja.cases;
  const cases = new Set(rangsDansLesMorceaux(ctx, etat.cells, communes.flatMap((s) => s.morceaux)));
  memoire.set(etat, { paires, plan: ctx.layoutPlan, somme, cases });
  return cases;
}

/** L'état de pose du pan ouvert connaît ses cases interdites. Lues à chaque geste (l'autre pan a pu changer), jamais copiées
 *  ni enregistrées avec la pose. */
export function interdirePartieCommune(ctx: CtxPose): void {
  const etat = ctx.layoutState;
  if (!etat || Object.prototype.hasOwnProperty.call(etat, 'interdites')) return;
  Object.defineProperty(etat, 'interdites', { get: () => casesCommunes(ctx, etat), enumerable: false, configurable: true });
}

/** Les cases où une pose peut être rapportée : toutes, sauf l'emplacement d'un autre pan. */
export function casesPermises(etat: LayoutState): LayoutState['cells'] {
  const interdites = etat.interdites;
  return interdites?.size ? etat.cells.filter((c) => !interdites.has(c.index)) : etat.cells;
}

/** Des positions libres rapportées au pavage : un panneau hors de la partie commune n'y entre pas ; un doublon déjà là y reste. */
export function rapporterAuPavage(etat: LayoutState, centres: readonly CentreASnapper[]): number[] {
  const interdites = etat.interdites;
  if (!interdites?.size) return resnapEnMasse(etat.cells, centres);
  const dehors = resnapEnMasse(casesPermises(etat), centres.filter((c) => !interdites.has(nearestCell(etat, c.cx, c.cy))));
  const prises = new Set(dehors);
  return [...dehors, ...resnapEnMasse(etat.cells.filter((c) => !prises.has(c.index)), centres.filter((c) => interdites.has(nearestCell(etat, c.cx, c.cy))))];
}

/** `texte`, suivi de la raison quand des emplacements restent vides parce qu'un autre pan est au même endroit. */
export function direPartage(ctx: CtxPose, texte: string): string {
  const etat = ctx.layoutState;
  if (!etat || ![...(etat.interdites ?? [])].some((i) => !etat.occupied.has(i))) return texte;
  const noms = [...new Set(duPanActif(ctx).map((s) => s.b.nom))].join(' et ');
  return `${texte} La partie commune avec ${noms} reste vide : un même endroit ne porte qu’un panneau.`;
}

/** Un panneau lâché sur une case interdite est posé au plus près : la note dit alors pourquoi il n'est pas sous le curseur. */
export function direPoseAuPlusPres(ctx: CtxPose, x: number, y: number, texte: string): string {
  const etat = ctx.layoutState;
  return etat?.interdites?.has(nearestCell(etat, x, y)) ? direPartage(ctx, texte) : texte;
}
