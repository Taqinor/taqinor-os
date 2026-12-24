/**
 * P102-01 (suite) — un dossier enregistré avec deux pans superposés garde, à la réouverture, deux panneaux au même endroit :
 * rien n'est retiré sans geste. Ici : combien ils sont, et le geste qui les retire du pan le plus récent (le dernier ajouté),
 * annulable, enregistré seulement par « Enregistrer ».
 */
import type * as maplibregl from 'maplibre-gl';
import { type RoofLayoutModule } from '../../lib/proposition';
import { type LngLat } from '../../lib/roof';
import { areaLabel } from '../../lib/roofAreas';
import { type Ctx } from './context';
import { $ } from './dom';
import { empreintes, rangsDansLesMorceaux } from './poseCommune';
import { poserPlansEnregistres } from './poseEnregistree';
import { signalerSuperpositions, superpositions } from './recouvrementPans';
import { type AreaRecord, type LayoutPlan } from './types';

type Centre = { cx: number; cy: number; angleDeg?: number };
/** Les panneaux posés d'un pan : `rangs[i]` est la case (ou le rang) du panneau `centres[i]`. */
interface Pose { plan: LayoutPlan; centres: readonly Centre[]; rangs: readonly number[] }
interface Doublon { pan: AreaRecord; nom: string; pose: Pose; enDouble: ReadonlySet<number> }

const suite = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i);

function poseDuPan(ctx: Ctx, a: AreaRecord): Pose | null {
  if (a.id === ctx.activeAreaId) {
    const plan = ctx.layoutPlan;
    if (!plan) return null;
    if (ctx.freeMode && ctx.freeState) return { plan, centres: ctx.freeState.panels, rangs: suite(ctx.freeState.panels.length) };
    const cases = ctx.layoutState?.cells ?? plan.grid.panels;
    const rangs = ctx.layoutState ? [...ctx.layoutState.occupied].filter((i) => cases[i]) : suite(Math.min(ctx.layoutOptimalCount, cases.length));
    return { plan, centres: rangs.map((i) => cases[i]), rangs };
  }
  const rendu = a.renderPlan;
  if (!rendu) return null;
  const g = a.geometrieEnregistree;
  const centres = g ? g.panels : rendu.grid.panels.slice(0, Math.max(0, Math.round(rendu.count)));
  const pack = g?.origin ? { ...rendu.pack, origin: g.origin } : rendu.pack;
  return { plan: { ...rendu, pack } as unknown as LayoutPlan, centres, rangs: suite(centres.length) };
}

/** Par pan : ses panneaux posés là où un pan plus ancien en a déjà un (l'empreinte de l'un entre dans celle de l'autre). */
function doublons(ctx: Ctx): Doublon[] {
  const parPan = new Map<string, Doublon>();
  const areas = ctx.areas ?? [];
  const poses = new Map<string, Pose | null>();
  const poseDe = (a: AreaRecord) => { if (!poses.has(a.id)) poses.set(a.id, poseDuPan(ctx, a)); return poses.get(a.id) ?? null; };
  for (const s of superpositions(ctx)) {
    const rangs = [s.a, s.b].map((t) => (t.sol ? -1 : areas.findIndex((a) => a.id === t.id)));
    if (rangs.some((r) => r < 0)) continue;
    const [ancien, recent] = [areas[Math.min(...rangs)], areas[Math.max(...rangs)]];
    const [avant, pose] = [poseDe(ancien), poseDe(recent)];
    if (!avant || !pose) continue;
    const dessous = empreintes(avant.plan, touches(avant, s.morceaux).map((i) => avant.centres[i]));
    if (!dessous.length) continue;
    const d = parPan.get(recent.id) ?? { pan: recent, nom: `le pan « ${areaLabel(Math.max(...rangs))} »`, pose, enDouble: new Set<number>() };
    const enDouble = new Set([...d.enDouble, ...touches(pose, dessous)]);
    if (enDouble.size) parPan.set(recent.id, { ...d, enDouble });
  }
  return [...parPan.values()];
}
const touches = (p: Pose, anneaux: readonly LngLat[][]) => rangsDansLesMorceaux({ layoutPlan: p.plan }, p.centres, anneaux);

/** Nombre de panneaux posés à un endroit qui en porte déjà un. */
export const panneauxEnDouble = (ctx: Ctx): number => doublons(ctx).reduce((n, d) => n + d.enDouble.size, 0);

/** « (dont 12 en double) », à la suite d'un total ; rien sans doublon. */
export function mentionDoublons(ctx: Ctx): string {
  const n = panneauxEnDouble(ctx);
  return n ? ` (dont ${n.toLocaleString('fr-FR')} en double)` : '';
}

/** Retire les panneaux en double d'un pan qui n'est pas ouvert : sa pose enregistrée est remplacée, jamais modifiée sur place
 *  (la photo d'« Annuler » la tient encore). L'accès solaire et la table d'ombrage étaient ceux de l'ancienne pose. */
function retirerDUnAutrePan(ctx: Ctx, { pan, enDouble }: Doublon): void {
  const garder = <T>(l: readonly T[]) => l.filter((_, i) => !enDouble.has(i));
  const g = pan.geometrieEnregistree;
  const kwh = pan.result?.annualKwh ?? pan.annualKwhEnregistre;
  const avant = g ? g.panels.length : Math.round(pan.renderPlan?.count ?? 0);
  const part = avant > 0 ? (avant - enDouble.size) / avant : 0;
  if (kwh != null) pan.annualKwhEnregistre = kwh * part;
  pan.result = null;
  if (g) {
    const { solarAccess: _acces, shadeTable: _table, ...reste } = g;
    const panels = garder(g.panels);
    pan.geometrieEnregistree = { ...reste, panels, count: panels.length, kwc: g.kwc * part, poseManuelle: true };
    pan.renderPlan = null;
    poserPlansEnregistres([pan], ctx.activeAreaId, ctx.modulesDuDocument as unknown as readonly RoofLayoutModule[] | undefined);
  } else if (pan.renderPlan) {
    const panels = garder(pan.renderPlan.grid.panels.slice(0, avant));
    pan.renderPlan = { ...pan.renderPlan, count: panels.length, grid: { ...pan.renderPlan.grid, panels, count: panels.length } };
  }
}

/** Le geste, en UN pas d'historique. Rend la phrase à dire. */
export function retirerPanneauxEnDouble(ctx: Ctx): string {
  const tous = doublons(ctx);
  const refus = tous.map((d) => (d.pan.verrouille ? `${d.nom.replace(/^l/, 'L')} est verrouillé : déverrouillez-le pour retirer ses panneaux en double.`
    : d.enDouble.size >= d.pose.centres.length ? `Tous les panneaux du ${d.nom.slice(3)} sont en double : supprimez ce pan ou corrigez son contour.` : ''));
  const faits = tous.filter((_, i) => !refus[i]);
  const ouvert = faits.find((d) => d.pan.id === ctx.activeAreaId);
  if (ouvert) ctx.poseALaMain?.retirer([...ouvert.enDouble].map((i) => ouvert.pose.rangs[i]));
  else if (faits.length) ctx.pushWorkshopHistory?.();
  const autres = faits.filter((d) => d !== ouvert);
  autres.forEach((d) => retirerDUnAutrePan(ctx, d));
  if (autres.length) ctx.poseALaMain?.redessiner();
  const n = faits.reduce((s, d) => s + d.enDouble.size, 0);
  const dits = n ? [`${n.toLocaleString('fr-FR')} ${n > 1 ? 'panneaux en double retirés' : 'panneau en double retiré'} (${faits.map((d) => d.nom.slice(3)).join(', ')}). Ctrl+Z pour revenir ; rien n’est enregistré tant que vous n’enregistrez pas.`] : [];
  return [...dits, ...refus.filter(Boolean)].join('\n');
}

/** Ce que le dernier geste a répondu, tant que le nombre de doublons n'a pas rebougé (Annuler le fait taire). */
const reponses = new WeakMap<object, { dit: string; reste: number }>();

/** L'avis de superposition, suivi du nombre de panneaux en double et du bouton qui les retire. */
export function signalerPansSuperposes(ctx: Ctx, map?: maplibregl.Map): void {
  signalerSuperpositions(ctx, map);
  if (typeof document === 'undefined') return;
  const avis = $('rp9-superposition');
  const n = avis ? panneauxEnDouble(ctx) : 0;
  if (!avis) reponses.delete(ctx);
  const reponse = reponses.get(ctx);
  const texte = [n ? `${n.toLocaleString('fr-FR')} ${n > 1 ? 'panneaux sont posés' : 'panneau est posé'} là où un autre pan en a déjà : ${n > 1 ? 'ils sont comptés' : 'il est compté'} en double.` : '', reponse?.reste === n ? reponse.dit : ''].filter(Boolean).join('\n');
  let bloc = $('rp9-doublons');
  if (!avis || !texte) return void bloc?.remove();
  if (!bloc) {
    bloc = document.createElement('div');
    bloc.id = 'rp9-doublons';
    bloc.className = 'mt-1 text-sm';
    const phrase = document.createElement('p');
    phrase.className = 'whitespace-pre-line';
    phrase.setAttribute('role', 'status');
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.id = 'rp9-doublons-retirer';
    bouton.className = 'mt-1 min-h-11 border border-red-600 px-3 py-1 text-xs font-semibold text-red-600';
    bouton.textContent = 'Retirer les panneaux en double';
    bloc.append(phrase, bouton);
    avis.insertAdjacentElement('afterend', bloc);
  }
  const [phrase, bouton] = [bloc.querySelector('p')!, bloc.querySelector('button')!];
  if (phrase.textContent !== texte) phrase.textContent = texte;
  bouton.hidden = !n;
  bouton.onclick = () => { const dit = retirerPanneauxEnDouble(ctx); reponses.set(ctx, { dit, reste: panneauxEnDouble(ctx) }); signalerPansSuperposes(ctx); };
}
