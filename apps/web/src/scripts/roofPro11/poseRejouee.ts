/* ============================================================================
   O106-6 — UNE POSE ENREGISTRÉE SE ROUVRE TELLE QUELLE.
   ----------------------------------------------------------------------------
   La réouverture pave d'abord le pan, puis `layoutEditor.ts::hydrateLayout` pose les panneaux du document sur les
   emplacements de ce pavage. Or ce pavage était une recherche LIBRE : marge, sens, inclinaison et taille non épinglés se
   re-choisissaient d'après la facture DU MOMENT. Un gagnant plus petit que la pose enregistrée n'offrait pas assez
   d'emplacements et les panneaux en trop disparaissaient sans un mot (12 enregistrés, 8 affichés), la puce passant de
   « Pleine rive » à « Garder la marge ».

   Ici : le pavage qui REÇOIT une pose existante la tient. (1) il reprend le sens, l'inclinaison, l'orientation et la
   taille de la pose, puis la marge qui l'a produite ; (2) s'il manque encore un emplacement, le plan est complété par
   ceux de la pose. Les verrous posés le temps du pavage sont relâchés ensuite : rien n'est épinglé que l'utilisateur
   n'ait épinglé, et ses gestes re-pavent comme avant.
   ========================================================================== */
import { hasManualEdits } from '../../lib/layoutVariability';
import { rendreBesoinAuto } from './besoinRouvert';
import { DEG2M, DEG2RAD } from './constants';
import type { Ctx } from './context';
import { freeGeomFrom } from './freeMode';
import { poseTenue, redessinerSansReposer } from './panExistant';
import { sansInterdire } from './recouvrementPans';
import type { LayoutPlan } from './types';

type Marge = 'keep' | 'remove';
type Axe = 'family' | 'azimuth' | 'margin';
type Panneau = LayoutPlan['grid']['panels'][number];

/** Ce que le document (ou le plan affiché) dit d'une pose à tenir. */
export interface PoseARejouer {
  panels?: readonly { cx: number; cy: number; face?: 'E' | 'W'; orient?: unknown }[];
  origin?: readonly [number, number];
  mode?: string;
  panelOrientation?: unknown;
  azimuthDeg?: unknown;
  tiltDeg?: unknown;
  family?: unknown;
  flush?: unknown;
  poseManuelle?: unknown;
  kwc?: unknown;
}

/** Écart (m) sous lequel un emplacement du plan EST celui du panneau (le document arrondit au millimètre). */
const MEME_PLACE_M = 2e-3;
/** Écart (°) au plein sud à partir duquel une pose orientée sud suit en fait le toit. */
const ECART_SUD_DEG = 0.5;
/** Chevauchement (m) toléré entre deux panneaux voisins : bords jointifs et arrondis. */
const JEU_M = 1e-2;

const aRejouer = new WeakMap<object, PoseARejouer>();

type Reglages = Pick<Ctx, 'sel' | 'poseLibreFigee'> & { epingles: string[]; marge: Marge | undefined };
/** Les réglages de l'utilisateur, tels qu'avant les verrous posés le temps de tenir une pose. */
const reglagesDAvant = new WeakMap<object, Reglages>();

const lireReglages = (ctx: Ctx): Reglages => ({
  sel: ctx.sel, poseLibreFigee: ctx.poseLibreFigee, epingles: [...ctx.pinned], marge: ctx.pitchedLocks.margin,
});

function poserReglages(ctx: Ctx, r: Reglages): void {
  ctx.sel = r.sel;
  ctx.poseLibreFigee = r.poseLibreFigee;
  ctx.pinned.clear();
  for (const e of r.epingles) (ctx.pinned as Set<string>).add(e);
  if (r.marge) ctx.pitchedLocks.margin = r.marge;
  else delete ctx.pitchedLocks.margin;
}

/** « Ce qui tient » sur le pan (la carte « Le plus ») se calcule avec les réglages de l'utilisateur, jamais avec les
 *  verrous d'une pose tenue : son clic, lui, pave librement. */
export function horsTenue<T>(ctx: Ctx, calculer: () => T): T {
  const avant = reglagesDAvant.get(ctx);
  if (!avant) return calculer();
  const tenus = lireReglages(ctx);
  poserReglages(ctx, avant);
  try { return calculer(); } finally { poserReglages(ctx, tenus); }
}

/** V3 — comme `horsTenue`, pour ce qui est déjà calculé : `calculer` ne tourne que si une pose est tenue. Le comparatif
 *  en pente doit garder les deux sens de pose, que la pose rouverte verrouille le temps de son pavage. */
export function horsTenueSi<T>(ctx: Ctx, deja: T, calculer: () => T): T {
  return reglagesDAvant.has(ctx) ? horsTenue(ctx, calculer) : deja;
}

/** La pose que le PROCHAIN pavage doit recevoir ; sans panneau, rien n'est tenu. */
export function reprendrePose(ctx: object, geo: PoseARejouer | null | undefined): void {
  if (geo?.panels?.length) aRejouer.set(ctx, geo);
  else aRejouer.delete(ctx);
}

/** Les panneaux de la pose dans le repère du plan courant (l'origine suit le contour du pan). */
function ramenesAuPlan(geo: PoseARejouer, plan: LayoutPlan): Panneau[] {
  const [lng, lat] = plan.pack.origin;
  const dx = geo.origin ? (geo.origin[0] - lng) * DEG2M * Math.cos(lat * DEG2RAD) : 0;
  const dy = geo.origin ? (geo.origin[1] - lat) * DEG2M : 0;
  return (geo.panels ?? []).map((p) => ({
    cx: p.cx + dx,
    cy: p.cy + dy,
    ...(p.face === 'E' || p.face === 'W' ? { face: p.face } : {}),
    ...(p.orient === 'portrait' || p.orient === 'landscape' ? { orient: p.orient } : {}),
  }) as Panneau);
}

/** Combien de panneaux de la pose n'ont pas leur emplacement dans le plan courant. */
function manquants(ctx: Ctx, geo: PoseARejouer): number {
  const plan = ctx.layoutPlan;
  if (!plan) return 0;
  const cle = (x: number, y: number) => `${x}:${y}`;
  const cases = new Map<string, Panneau[]>();
  for (const c of plan.grid.panels) {
    const k = cle(Math.floor(c.cx), Math.floor(c.cy));
    const seau = cases.get(k);
    if (seau) seau.push(c);
    else cases.set(k, [c]);
  }
  return ramenesAuPlan(geo, plan).filter((p) => {
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
      const seau = cases.get(cle(Math.floor(p.cx) + x, Math.floor(p.cy) + y));
      if (seau?.some((c) => Math.hypot(c.cx - p.cx, c.cy - p.cy) <= MEME_PLACE_M)) return false;
    }
    return true;
  }).length;
}

/** Dernier recours : le plan reçoit les emplacements de la pose, et ne garde des siens que ceux qu'elle laisse libres. */
function completerLePlan(ctx: Ctx, geo: PoseARejouer): void {
  const plan = ctx.layoutPlan;
  if (!plan) return;
  const pose = ramenesAuPlan(geo, plan);
  // Pavage vide (des retraits qui ne laissent aucune place) : la puissance d'un panneau est celle enregistrée avec la pose.
  const kwcUnitaire = plan.grid.panels.length ? plan.grid.kwc / plan.grid.panels.length
    : typeof geo.kwc === 'number' && Number.isFinite(geo.kwc) ? geo.kwc / pose.length : null;
  if (kwcUnitaire === null) return;
  const g = freeGeomFrom(plan, []);
  const libres = !g ? [] : plan.grid.panels.filter((c) => !pose.some((p) => {
    const dx = c.cx - p.cx, dy = c.cy - p.cy;
    // Sens mêlés : l'emprise la plus large dans les deux directions, jamais un emplacement qui déborde sur un panneau.
    const large = plan.grid.panelOrientation === 'mixed' ? Math.max(g.widthM, g.depthM) : g.widthM;
    const haut = plan.grid.panelOrientation === 'mixed' ? large : g.depthM;
    return Math.abs(dx * g.u[0] + dy * g.u[1]) < large - JEU_M && Math.abs(dx * g.s[0] + dy * g.s[1]) < haut - JEU_M;
  }));
  // Une pose retouchée reste reconnue comme telle : ses panneaux ne sont pas les premiers emplacements du plan.
  const panels = geo.poseManuelle ? [...libres, ...pose] : [...pose, ...libres];
  const kwc = kwcUnitaire * panels.length;
  ctx.layoutPlan = { ...plan, grid: { ...plan.grid, panels, count: panels.length, kwc } };
  if (!geo.poseManuelle) ctx.layoutOptimalCount = pose.length;
}

function margeVue(ctx: Ctx): Marge | undefined {
  return ctx.roofType === 'pitched' ? ctx.pitchedLiveResult?.winner.margin : ctx.sel.margin;
}

/** Pave sous une marge donnée, le temps d'un essai. */
function sousMarge(ctx: Ctx, marge: Marge, paver: () => void): void {
  if (ctx.roofType === 'pitched') {
    ctx.pitchedLocks.margin = marge;
    try { paver(); } finally { delete ctx.pitchedLocks.margin; }
    return;
  }
  ctx.pinned.add('margin');
  ctx.sel = { ...ctx.sel, margin: marge };
  try { paver(); } finally { ctx.pinned.delete('margin'); }
}

/** Verrouille ce que la pose dit d'elle-même et que l'utilisateur n'a pas épinglé ; rend la fonction qui relâche tout. */
function verrouiller(ctx: Ctx, geo: PoseARejouer): () => void {
  const { neededAuto, poseLibreFigee } = ctx;
  const poses: Axe[] = [];
  const sens = geo.panelOrientation;
  const tilt = geo.flush !== true && typeof geo.tiltDeg === 'number' && Number.isFinite(geo.tiltDeg) ? geo.tiltDeg : undefined;
  if (geo.mode !== 'free') {
    ctx.poseLibreFigee = {
      areaId: ctx.activeAreaId ?? null,
      ...(sens === 'portrait' || sens === 'landscape' || sens === 'mixed' ? { sens } : {}),
      ...(tilt !== undefined ? { tiltDeg: tilt } : {}),
    };
  }
  if (ctx.roofType === 'flat' && !ctx.pinned.has('family') && !ctx.pinned.has('azimuth')) {
    if (geo.family === 'eastwest') {
      ctx.sel = { ...ctx.sel, family: 'eastwest' };
      poses.push('family');
    } else if (geo.family === 'south' && typeof geo.azimuthDeg === 'number') {
      ctx.sel = { ...ctx.sel, family: 'south', azimuth: Math.abs(geo.azimuthDeg - 180) > ECART_SUD_DEG ? 'aligned' : 'south' };
      poses.push('azimuth');
    }
    for (const a of poses) ctx.pinned.add(a);
  }
  // Même règle que `besoinDuPanVu.ts::chargerSansRetailler` : un pan automatique se rouvre à la taille de sa pose.
  if (neededAuto && !geo.poseManuelle) {
    ctx.neededPanels = geo.panels?.length ?? 0;
    ctx.neededAuto = false;
  }
  return () => {
    for (const a of poses) ctx.pinned.delete(a);
    ctx.neededAuto = neededAuto;
    ctx.poseLibreFigee = poseLibreFigee;
  };
}

/** Pave (`paver`) en tenant la pose `geo` ; `repaver` re-résout le même pan sous une autre marge. */
function paverPour(ctx: Ctx, geo: PoseARejouer, paver: () => void, repaver: () => void, marge?: Marge): void {
  reglagesDAvant.set(ctx, lireReglages(ctx));
  const relacher = verrouiller(ctx, geo);
  const libre = !(ctx.roofType === 'pitched' ? ctx.pitchedLocks.margin : ctx.pinned.has('margin'));
  try {
    if (libre && marge) sousMarge(ctx, marge, paver);
    else paver();
    if (geo.mode === 'free' || !ctx.layoutPlan) return;
    let reste = manquants(ctx, geo);
    if (reste && libre) {
      const vue = margeVue(ctx);
      let meilleure = vue;
      for (const m of (['remove', 'keep'] as const).filter((x) => x !== vue)) {
        sansInterdire(ctx, true, () => sousMarge(ctx, m, repaver));
        const r = manquants(ctx, geo);
        if (r < reste) { reste = r; meilleure = m; }
      }
      if (meilleure && margeVue(ctx) !== meilleure) sansInterdire(ctx, true, () => sousMarge(ctx, meilleure as Marge, repaver));
    }
    if (reste) completerLePlan(ctx, geo);
  } finally { relacher(); reglagesDAvant.delete(ctx); }
}

/** Le pavage d'un recalcul : il tient la pose annoncée par `reprendrePose` (une seule fois), sinon il pave comme toujours.
 *  Un pan sans aucune épingle garde « Recommandé » enfoncé : la taille tenue n'est pas un choix de l'utilisateur.
 *  ERP seulement, comme `panExistant.ts::poseTenue` : le site public (sans `chiffrage`) pave comme avant. */
export function paverEnTenant(ctx: Ctx, paver: () => void, repaver: () => void, peindreLesPuces: () => void): void {
  const geo = aRejouer.get(ctx);
  aRejouer.delete(ctx);
  if (!geo || ctx.opts?.chiffrage === undefined) return paver();
  paverPour(ctx, geo, paver, repaver);
  rendreBesoinAuto(ctx);
  if (ctx.roofType !== 'flat' || !ctx.neededAuto || ctx.pinned.size) return;
  ctx.useRecommended = true;
  peindreLesPuces();
}

/** Un redessin (ombrage relu, soleil, horizon) n'est pas un geste : le plan re-résolu garde la place de chaque panneau
 *  affiché, sinon `panExistant.ts::remettreSurLePlan` perdait ceux d'un pavage devenu plus petit. */
export function redessinerEnTenant(ctx: Ctx, resoudre: () => void): void {
  const { layoutPlan: plan, layoutState: etat } = ctx;
  if (!plan || !etat?.occupied.size || ctx.freeMode || !poseTenue(ctx)) return resoudre();
  const panels = [...etat.occupied].sort((a, b) => a - b).map((i) => plan.grid.panels[i] ?? etat.cells[i]);
  paverPour(ctx, {
    panels, origin: plan.pack.origin, panelOrientation: plan.grid.panelOrientation, azimuthDeg: plan.pack.azimuthDeg,
    tiltDeg: plan.tiltDeg, family: plan.family, flush: plan.flush, poseManuelle: hasManualEdits(etat, ctx.layoutOptimalCount),
    kwc: plan.grid.panels.length ? (plan.grid.kwc / plan.grid.panels.length) * panels.length : undefined,
  }, resoudre, resoudre, margeVue(ctx));
  rendreBesoinAuto(ctx);
}

/** Un recalcul qui n'est pas un geste de pose (la facture ne fait que proposer) : panneau de disposition fermé, la pose
 *  affichée est remise à sa place après le pavage. Ouvert, ou en placement libre, `recalc` la reprend déjà lui-même. */
export function recalculerEnTenant(ctx: Ctx, recalculer: () => void, rendrePoseTenue: () => void): void {
  if (ctx.layoutMode || ctx.freeMode) return recalculer();
  redessinerSansReposer(ctx, () => redessinerEnTenant(ctx, recalculer), rendrePoseTenue);
}
