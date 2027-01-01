/* ============================================================================
   O106-6 — LE COMPTE D'UNE POSE ROUVERTE N'EST PAS UN BESOIN.
   ----------------------------------------------------------------------------
   Sans facture, `cible.ts::besoinAutoRelu` rend à un pan automatique le nombre de panneaux de sa pose enregistrée. C'était
   la seule façon de garder la pose à la réouverture ; `poseRejouee.ts` la tient désormais panneau par panneau. Laissé en
   place, ce compte devenait un plafond : « Pleine rive » restait à 12 panneaux là où le même geste en pose 21 sur un
   dossier jamais enregistré, et le champ du besoin affichait 12 au lieu de « — ».

   Ici : une fois la pose tenue, le pan retrouve le besoin d'un dossier jamais enregistré (la facture, sinon la
   consommation du document, sinon aucun). Les panneaux affichés ne bougent pas : seul le prochain geste re-pave.
   ========================================================================== */
import { neededPanelsForTarget } from '../../lib/estimatorBrainV2';
import { peindreChampBesoin } from './affichageErp';
import { besoinAutoRelu } from './cible';
import type { Ctx } from './context';
import { $ } from './dom';
import { poseDessineeDuPanActif } from './optimizer';

type ZoneRelue = Record<string, unknown> & { id?: unknown; geometry?: { panels?: unknown[]; count?: unknown } | null };

/** ACAL401 — d'où part un clic sur « − » ou « + » : le besoin du pan ; dans l'atelier ERP sans besoin, les panneaux posés
 *  (`tient` = ce que la proposition affichée pose, écrit sur « − » par `syncNeedControl`). « − » restait grisé devant 12 panneaux, « + » n'en laissait qu'un. */
export function departDuPas(ctx: Ctx, tient = Number($('rp9-need-minus')?.dataset.tient) || 0): number {
  if (ctx.neededPanels > 0 || ctx.opts?.chiffrage === undefined || !ctx.closed || (ctx.devisMode && ctx.cibleVendue)) return ctx.neededPanels;
  return poseDessineeDuPanActif(ctx) ?? tient;
}

/** La géométrie telle que LUE, par géométrie dont le compte a été levé. */
const geometriesLues = new WeakMap<object, unknown>();

/** Un pan du document relu, sa géométrie telle que lue : la référence de ce que l'enregistrement compare. */
export function zoneLue(z: Record<string, unknown>): Record<string, unknown> {
  const lue = z.geometry && typeof z.geometry === 'object' ? geometriesLues.get(z.geometry) : undefined;
  return lue ? { ...z, geometry: lue } : z;
}

/** Le document relu ne dicte plus le compte de la pose du pan actif : il dit le besoin d'un pan jamais posé. */
function leverLeCompte(ctx: Ctx): void {
  const zones = ctx.documentRelu?.zones;
  const zone = Array.isArray(zones) ? (zones as ZoneRelue[]).find((z) => z?.id === ctx.activeAreaId) : undefined;
  if (!zone?.geometry?.panels?.length || geometriesLues.has(zone.geometry)) return;
  const jamaisPose = { ...ctx.documentRelu, zones: [{ ...zone, neededAuto: true, geometry: null }] };
  const levee = { ...zone.geometry, count: besoinAutoRelu(jamaisPose, ctx.activeAreaId, 0) };
  geometriesLues.set(levee, zone.geometry);
  zone.geometry = levee;
}

/** Après un pavage qui a TENU une pose : un pan au besoin automatique retrouve ce besoin, et le champ le dit. */
export function rendreBesoinAuto(ctx: Ctx): void {
  if (!ctx.neededAuto || !ctx.closed || ctx.opts?.chiffrage === undefined) return;
  leverLeCompte(ctx);
  const cible = (ctx.roofType === 'pitched' ? ctx.pitchedRec : ctx.rec)?.targetAnnualKwh ?? 0;
  const n = cible > 0 ? neededPanelsForTarget(cible, ctx.centroidLat) : 0;
  ctx.neededPanels = n > 0 ? Math.min(400, n) : besoinAutoRelu(ctx.documentRelu, ctx.activeAreaId, 0);
  const pan = ctx.areas?.find((a) => a.id === ctx.activeAreaId);
  if (pan) pan.neededPanels = ctx.neededPanels;
  const champ = $<HTMLInputElement>('rp9-need-input');
  if (champ) peindreChampBesoin(champ, ctx.neededPanels, true, null, document.activeElement !== champ);
  // Mêmes règles que `optimizer.ts::syncNeedControl`.
  const editable = ctx.neededPanels > 0 || !!ctx.devisMode;
  for (const [el, ferme] of [[champ, !editable], [$<HTMLButtonElement>('rp9-need-plus'), !editable], [$<HTMLButtonElement>('rp9-need-minus'), departDuPas(ctx) <= 1]] as const) if (el) el.disabled = ferme;
}
