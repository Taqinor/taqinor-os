/**
 * ACAL2143 — un obstacle et SON toit : la règle « hors du toit » (T4-U1-024 / ACAL1749, sortie
 * d'`obstaclesUi.ts` qui dépassait 2 000 lignes) et la place d'une COPIE d'obstacle sur le pan.
 *
 * Cause établie (replay 18, « 1,3 × 1,3 m » à ~5 m à l'est du contour) : la duplication CAL73
 * posait la copie `widthM + 1` m À L'EST, sans regarder le pan — deux duplications d'un obstacle
 * de 1,3 m le portent à 4,6 m. La copie est désormais posée là où elle tient dans le pan actif.
 */
import { pointInPolygon, type LngLat } from '../../lib/roof';
import { DEG2RAD, DEG2M } from './constants';
import { anneauObstacle, type ObstacleEtendu } from './types';

type ObstaclePose = { centerLng: number; centerLat: number; lengthM?: number; widthM?: number };
type PanTrace = { vertices?: LngLat[] | null };

/** T4-U1-024 — vrai quand l'obstacle (centre et emprise) ne touche AUCUN pan tracé (au moins trois sommets) : il n'a alors aucun
 *  effet sur le calepinage, et l'atelier doit le dire. Aucun pan tracé : rien n'est signalé (rien à éviter de toute façon). */
export function obstacleHorsDesPans(o: ObstaclePose, pans: PanTrace[]): boolean {
  const anneaux = pans.map((p) => p?.vertices ?? []).filter((v) => Array.isArray(v) && v.length >= 3);
  if (!anneaux.length || !Number.isFinite(o.centerLng) || !Number.isFinite(o.centerLat)) return false;
  // ACAL1749 (D13) — l'EMPRISE compte, pas seulement le centre : posé à cheval sur le bord, l'obstacle agit sur le pan.
  const emprise = (o.lengthM ?? 0) > 0 && (o.widthM ?? 0) > 0 ? anneauObstacle(o as ObstacleEtendu) : null;
  return !anneaux.some((anneau) => pointInPolygon([o.centerLng, o.centerLat], anneau as [number, number][])
    || (emprise != null && anneauxSeChevauchent(emprise, anneau as LngLat[])));
}
/** Deux anneaux se chevauchent : un sommet de l'un dans l'autre, ou deux côtés qui se coupent. */
export function anneauxSeChevauchent(a: LngLat[], b: LngLat[]): boolean {
  if (a.some((p) => pointInPolygon(p, b as [number, number][])) || b.some((p) => pointInPolygon(p, a as [number, number][]))) return true;
  const croise = (p: LngLat, q: LngLat, r: LngLat, s: LngLat) => {
    const x = (u: LngLat, v: LngLat, w: LngLat) => Math.sign((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]));
    return x(p, q, r) * x(p, q, s) < 0 && x(r, s, p) * x(r, s, q) < 0;
  };
  return a.some((p, i) => b.some((r, j) => croise(p, a[(i + 1) % a.length], r, b[(j + 1) % b.length])));
}
/** T4-U1-024 — la phrase dite à la pose (ou au déplacement) d'un obstacle hors de tout pan. Lane 50-i : il garde son ombre
 *  (un objet haut à côté du toit ombre réellement la pose), mais ne retire aucun panneau. */
export const MOTIF_OBSTACLE_HORS_PAN = 'Obstacle posé hors du toit : son ombre est comptée, mais il ne retire aucun panneau. Déplacez-le sur un pan, ou supprimez-le.';

/** ACAL2143 — l'obstacle tient ENTIER dans le contour `vertices` (chaque point de son emprise réelle). */
export function obstacleDansLePan(o: ObstaclePose, vertices: readonly LngLat[] | null | undefined): boolean {
  if (!vertices || vertices.length < 3) return false;
  return anneauObstacle(o as ObstacleEtendu).every((p) => pointInPolygon(p, vertices as [number, number][]));
}

/** ACAL2143 — le centre d'une COPIE de `o` : à côté (est, ouest, nord puis sud, à un pas de sa cote + 1 m), à la
 *  première place où elle tient ENTIÈRE dans le pan actif. Aucun pan fermé : à l'est, comme avant (rien à quitter).
 *  Aucune place sur le pan : `null` — l'appelant le DIT, il ne pose jamais la copie hors du toit. */
export function positionDeCopie(o: ObstaclePose, vertices: readonly LngLat[] | null | undefined): LngLat | null {
  const cosLat = Math.max(1e-6, Math.cos(o.centerLat * DEG2RAD));
  const dLng = ((o.widthM ?? 0) + 1) / (DEG2M * cosLat);
  const dLat = ((o.lengthM ?? 0) + 1) / DEG2M;
  const candidats: LngLat[] = [
    [o.centerLng + dLng, o.centerLat], [o.centerLng - dLng, o.centerLat],
    [o.centerLng, o.centerLat + dLat], [o.centerLng, o.centerLat - dLat],
  ];
  if (!vertices || vertices.length < 3) return candidats[0];
  return candidats.find(([lng, lat]) => obstacleDansLePan({ ...o, centerLng: lng, centerLat: lat }, vertices)) ?? null;
}

/** ACAL2143 — la phrase de l'écran pour un obstacle hors du toit, et le geste (même tournure que le contrôle serveur
 *  « Obstacles dans leur pan » : « Sélectionnez l'obstacle « X » et ramenez-le dans le pan »). */
export function phraseObstacleHorsToit(nom: string): { titre: string; geste: string } {
  return {
    titre: `À régler : l'obstacle « ${nom} » est hors du toit`,
    geste: `Sélectionnez l'obstacle « ${nom} » et ramenez-le dans le pan, ou supprimez-le. D'ici là, son ombre est comptée, mais il ne retire aucun panneau.`,
  };
}

/** ACAL2143 — les pans tracés (mêmes que `pansTraces` de l'atelier) : ceux enregistrés, plus le contour vivant fermé. */
export function pansDuToit(ctx: { areas?: readonly PanTrace[] | null; closed?: boolean; vertices?: readonly LngLat[] | null }): PanTrace[] {
  const vivant = ctx.closed && (ctx.vertices?.length ?? 0) >= 3 ? [{ vertices: ctx.vertices as LngLat[] }] : [];
  return [...(ctx.areas ?? []), ...vivant];
}

/** ACAL2143 — les obstacles qui RETIRENT des panneaux (zones d'exclusion) et ont un volume 3D : tous sauf ceux hors de tout pan.
 *  Lane 50-i — l'ombre, elle, compte TOUS les obstacles hauts, hors du toit compris. */
export function obstaclesSurLeToit<T extends ObstaclePose>(obstacles: readonly T[], pans: PanTrace[]): T[] {
  return obstacles.filter((o) => !obstacleHorsDesPans(o, pans));
}

/** Lot 65 — l'état lu et écrit pour ranger un obstacle (sous-ensemble du `Ctx` de l'atelier). */
type AtelierPans = {
  activeAreaId: string; closed: boolean; vertices: readonly LngLat[];
  areas: readonly { id: string; label?: string; vertices: readonly LngLat[]; verrouille?: boolean }[];
};
/** Lot 65 — l'id du pan qui CONTIENT le centre de l'obstacle : le pan actif (contour vivant) d'abord, puis les autres
 *  (un pan verrouillé n'en reçoit jamais : sa pose ne bouge pas). Hors de tout pan : `null`, l'obstacle reste au pan actif. */
export function panQuiContient(o: ObstaclePose, ctx: AtelierPans): string | null {
  const dans = (v: readonly LngLat[] | null | undefined) => (v?.length ?? 0) >= 3 && pointInPolygon([o.centerLng, o.centerLat], v as [number, number][]);
  if (ctx.closed && dans(ctx.vertices)) return ctx.activeAreaId;
  return ctx.areas.find((a) => a.id !== ctx.activeAreaId && !a.verrouille && dans(a.vertices))?.id ?? null;
}

/* D-ACAL-317 (fondateur, 22/12/2026) — un obstacle à cheval sur deux pans est RANGÉ au pan de son CENTRE (retraits et
 * ombrage), le dessin accepté tel quel. Une seule règle, `panDuCentre`, pour le geste comme pour la relecture. */
type PanSite = { id: string; vertices?: readonly LngLat[] | null; verrouille?: boolean };
const trace = (v: readonly LngLat[] | null | undefined): v is readonly LngLat[] => (v?.length ?? 0) >= 3;
const contient = (p: PanSite, o: ObstaclePose) => trace(p.vertices) && pointInPolygon([o.centerLng, o.centerLat], p.vertices as [number, number][]);
/** Égalité de distance (m) : en deçà, l'obstacle reste au pan d'où il vient. */
const EGALITE_M = 0.05;

/** Distance (m) du centre de l'obstacle au contour d'un pan. */
function distanceAuContourM(o: ObstaclePose, vertices: readonly LngLat[]): number {
  const kx = DEG2M * Math.cos(o.centerLat * DEG2RAD);
  const pts = vertices.map(([lng, lat]) => [(lng - o.centerLng) * kx, (lat - o.centerLat) * DEG2M]);
  return Math.min(...pts.map(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length];
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = l2 > 0 ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l2)) : 0;
    return Math.hypot(ax + t * (bx - ax), ay + t * (by - ay));
  }));
}

/** D-ACAL-317 — le pan d'un obstacle venu du pan `origine` : celui qui contient son centre (`origine` d'abord) ; centre hors
 *  de tout pan : le pan le plus proche (à égalité, `origine`). Un pan verrouillé ne reçoit rien et garde les siens ; une
 *  `origine` sans contour fermé (tracé en cours) ne perd l'obstacle qu'au profit d'un pan qui contient le centre. */
export function panDuCentre(o: ObstaclePose, pans: readonly PanSite[], origine: string): string {
  const d = pans.find((p) => p.id === origine);
  if (d && contient(d, o)) return origine;
  const autres = pans.filter((p) => p.id !== origine && !p.verrouille && trace(p.vertices));
  const dedans = autres.find((p) => contient(p, o));
  if (dedans) return dedans.id;
  if (!d || d.verrouille || !trace(d.vertices) || !Number.isFinite(o.centerLng) || !Number.isFinite(o.centerLat)) return origine;
  let pan = origine, mini = distanceAuContourM(o, d.vertices) - EGALITE_M;
  for (const p of autres) {
    const dist = distanceAuContourM(o, p.vertices!);
    if (dist < mini) { pan = p.id; mini = dist; }
  }
  return pan;
}

/** Les pans du site avec le contour VIVANT du pan actif (fermé seulement). */
export const pansVivants = (ctx: Partial<AtelierPans>): PanSite[] =>
  (ctx.areas ?? []).map((a) => (a.id === ctx.activeAreaId ? { id: a.id, verrouille: a.verrouille, vertices: ctx.closed ? ctx.vertices : [] } : a));

/** D-ACAL-317 — les obstacles qui COMPTENT pour le pan `panId` (retraits, ombrage, moteur) : ceux dont le centre le désigne,
 *  quel que soit le pan qui les range au document. Lecture seule : un document ancien n'est pas réécrit. Un seul pan (ou
 *  aucun) : la liste du pan actif telle quelle. */
export function obstaclesDuPan<T extends ObstaclePose>(
  ctx: Partial<Omit<AtelierPans, 'areas'>> & { obstacles?: T[]; areas?: readonly (AtelierPans['areas'][number] & { obstacles?: T[] })[] },
  panId: string | undefined = ctx.activeAreaId,
): T[] {
  const vifs = ctx.obstacles ?? [];
  if ((ctx.areas?.length ?? 0) < 2) return vifs;
  const pans = pansVivants(ctx);
  const origines = ctx.areas!.map((a) => ({ id: a.id, obstacles: (a.id === ctx.activeAreaId ? vifs : a.obstacles) ?? [] }))
    .sort((a, b) => Number(b.id === panId) - Number(a.id === panId));
  return origines.flatMap((z) => z.obstacles.filter((o) => panDuCentre(o, pans, z.id) === panId));
}

/** D-ACAL-317 — la phrase dite quand le centre d'un obstacle posé ou déplacé n'est dans aucun pan (plusieurs pans), sinon null. */
export function motifRangementAuPlusProche(o: ObstaclePose, ctx: AtelierPans): string | null {
  const pans = pansVivants(ctx).filter((p) => trace(p.vertices));
  if (pans.length < 2 || pans.some((p) => contient(p, o))) return null;
  const id = panDuCentre(o, pansVivants(ctx), ctx.activeAreaId);
  const rang = ctx.areas.findIndex((a) => a.id === id);
  return `Son centre n’est dans aucun pan : il est rangé au plus proche, ${ctx.areas[rang]?.label || `pan ${rang + 1}`}.`;
}

/** D-ACAL-317 — le pan qui reçoit un obstacle posé ou déplacé depuis le pan actif. */
export const panQuiRecoit = (o: ObstaclePose, ctx: AtelierPans): string => panDuCentre(o, pansVivants(ctx), ctx.activeAreaId);

/** La phrase à dire après la pose ou le déplacement d'un obstacle (hors du toit, rangé au pan le plus proche), sinon null. */
export function motifApresGeste(o: ObstaclePose, ctx: AtelierPans): string | null {
  const hors = obstacleHorsDesPans(o, pansDuToit(ctx)) ? MOTIF_OBSTACLE_HORS_PAN : null;
  return [hors, motifRangementAuPlusProche(o, ctx)].filter(Boolean).join(' ') || null;
}

/** Lot 65 — SEUL point où un geste (dessin, déplacement, copie, trame) donne son pan à un obstacle : chacun de `poses`
 *  (neuf, ou déjà au pan actif sous le même id) va au pan de son centre (`panDuCentre`). Chaque pan touché est re-pavé
 *  (`rafraichir`), le pan actif n'est re-pavé que s'il change ; l'atelier finit sur le pan de `selection`, sélectionné.
 *  Sans `selectArea` (atelier sans pans), tout reste au pan actif, comme avant. Un document relu n'y passe jamais. */
export function rangerDansLeurPan<T extends ObstaclePose & { id: string }>(
  ctx: AtelierPans & { obstacles: T[]; selectedObsId: string | null }, poses: readonly T[], selection: string,
  deps: { selectArea?: (id: string) => void; rafraichir: () => void; selectionner: (id: string) => void },
): void {
  const actif = ctx.activeAreaId;
  const groupes = new Map<string, T[]>([[actif, []]]);
  for (const o of poses) {
    const pan = deps.selectArea ? panQuiRecoit(o, ctx) : actif;
    groupes.set(pan, [...(groupes.get(pan) ?? []), o]);
  }
  const panSelection = [...groupes].find(([, g]) => g.some((o) => o.id === selection))?.[0] ?? actif;
  const ici = groupes.get(actif)!;
  const avant = ctx.obstacles.length;
  for (let i = ctx.obstacles.length - 1; i >= 0; i--) if (poses.some((o) => o.id === ctx.obstacles[i].id) && !ici.some((o) => o.id === ctx.obstacles[i].id)) ctx.obstacles.splice(i, 1);
  for (const o of ici) { const i = ctx.obstacles.findIndex((x) => x.id === o.id); if (i >= 0) ctx.obstacles[i] = o; else ctx.obstacles.push(o); }
  ctx.selectedObsId = panSelection === actif ? selection : null;
  if (ici.length || ctx.obstacles.length !== avant) deps.rafraichir();
  const autres = [...groupes.keys()].filter((p) => p !== actif).sort((a, b) => Number(a === panSelection) - Number(b === panSelection));
  for (const pan of autres) {
    deps.selectArea!(pan);
    ctx.obstacles.push(...groupes.get(pan)!);
    ctx.selectedObsId = pan === panSelection ? selection : null;
    deps.rafraichir();
  }
  if (autres.length && panSelection === actif) { deps.selectArea!(actif); deps.selectionner(selection); }
}

/** Rejeu 32 — le pan NON actif sous un clic sur la carte (toit fermé), pour le choisir ; `null` sur le pan actif, hors de tout
 *  pan, ou quand le clic tombe sur un obstacle (le clic choisit alors l'obstacle). Un pan verrouillé se choisit aussi : on le
 *  regarde, ses gestes restent refusés. */
export function panDuClic(pt: LngLat, ctx: AtelierPans, surObstacle: boolean): string | null {
  if (surObstacle || (ctx.closed && (ctx.vertices?.length ?? 0) >= 3 && pointInPolygon(pt as [number, number], ctx.vertices as [number, number][]))) return null;
  return ctx.areas.find((a) => a.id !== ctx.activeAreaId && a.vertices.length >= 3 && pointInPolygon(pt as [number, number], a.vertices as [number, number][]))?.id ?? null;
}
