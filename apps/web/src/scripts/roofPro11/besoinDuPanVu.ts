import { type Ctx } from './context';
import { type SerializedZone } from './prefill';
import { sansInterdire } from './recouvrementPans';
import { documentVierge } from './tailleAuto';
import { type PanAuChoix } from './zones';

/**
 * « Voir » un pan ne change jamais le mode de son besoin (auto ou à la main).
 *
 * Charger un pan relance le calcul ; pendant ce calcul, la consommation (`applyConsumptionToSizing`) peut figer le besoin
 * (`neededAuto = false`) dès que la facture dicte un nombre différent de celui du pan. Ce gel appartient à un geste de la
 * personne, jamais au simple fait de regarder le pan : un besoin automatique le reste. Le nombre affiché, lui, reste celui
 * que la facture dérive tant que le mode est automatique.
 */
export function modeDuBesoinApresChargement(etaitAuto: boolean, estAutoApres: boolean): boolean {
  return etaitAuto ? true : estAutoApres;
}

/**
 * Dossier relu : un pan automatique dont la pose est ENREGISTRÉE se recharge à la taille de cette pose. Une facture tapée
 * depuis dicterait un autre nombre, donc une autre grille où la pose rejouée ne tiendrait plus : des panneaux enregistrés
 * seraient perdus rien qu'en regardant le pan. (Pose retouchée à la main, ou saisie ordinaire sans dossier : inchangé.)
 */
export function chargerSansRetailler(ctx: Pick<Ctx, 'documentRelu'>, a: Pick<PanAuChoix, 'neededAuto' | 'neededPanels' | 'geometrieEnregistree'>, chargerLePan: () => void): void {
  const pose = a.geometrieEnregistree;
  const charger = () => sansInterdire(ctx, !!pose?.panels?.length, chargerLePan); // P102-01 — pose enregistrée : rejouée telle quelle
  if (!ctx.documentRelu || !a.neededAuto || !pose?.panels?.length || pose.poseManuelle) { charger(); return; }
  a.neededPanels = pose.panels.length;
  a.neededAuto = false;
  try { charger(); } finally { a.neededAuto = true; }
}

/**
 * ACAL2167 (D-ACAL-318) — un pan que le document porte SANS géométrie, choisi par « Voir » : sa pose se calcule pour
 * l'écran, le document n'en dit rien tant qu'aucun geste d'édition n'a eu lieu. `empreinte` : les entrées du pan et du site
 * relevées à la fin du chargement ; `intact` : égales à celles de la dernière sérialisation (d'un pan quitté : au départ).
 */
export interface PanVu {
  empreinte: string | null;
  intact: boolean;
}

/** Ce qu'un geste d'édition change : le pan, les réglages du site, la pose retouchée à la main. Jamais le nombre de panneaux
 *  calculé, ni la facture : eux se re-dérivent sans que personne n'ait touché au pan. */
function empreinteDuPan(ctx: Ctx, a: PanAuChoix, zone: SerializedZone, choixConception: unknown): string {
  const { geometry, result: _r, ...pan } = zone;
  void _r;
  return JSON.stringify([
    pan, a.moduleChoisi ? a.moduleId : null, geometry?.poseManuelle ? geometry.panels : null, choixConception,
    ctx.exclusionZones ?? null, ctx.setbacks ?? null, ctx.freeMargins ?? null, ctx.alleeTechnique ?? null, ctx.surfacesPose ?? null,
  ]);
}

/** Fin de « Voir », ou de l'ouverture du document : note le pan s'il est sans géométrie au document (`serialiser` relève
 *  aussitôt l'empreinte) et dit s'il l'est. Un document VIERGE (aucun pan posé) garde sa première pose automatique
 *  (`tailleAuto.ts`) : elle est comptée à l'écran et enregistrée. */
export function noterPanVu(ctx: Ctx, id: string, serialiser: () => unknown): boolean {
  const lues = ctx.documentRelu?.zones;
  const lue = Array.isArray(lues) ? (lues as SerializedZone[]).find((z) => z?.id === id) : undefined;
  const { [id]: _ancien, ...autres } = ctx.pansVus ?? {};
  void _ancien;
  const sansPose = !!lue && !documentVierge(ctx.documentRelu) && !lue.geometry && lue.vertices?.length >= 3 && !ctx.areas.find((a) => a.id === id)?.geometrieEnregistree;
  ctx.pansVus = sansPose ? { ...autres, [id]: { empreinte: null, intact: true } } : autres;
  if (sansPose) serialiser();
  return sansPose;
}

/** Un document ANCIEN porte un nombre sur ses pans automatiques. Il est lu sans effet, mais réécrit tel quel tant que le pan
 *  n'est pas édité (`poseIntacte` : même géométrie, mêmes obstacles, forme déjà vérifiée par l'appelant) : ouvrir puis enregistrer sans geste
 *  garde le même document, donc la même empreinte au serveur (ni version, ni étude ou devis périmés). */
export function garderBesoinRelu(z: Record<string, unknown>, relu: Record<string, unknown>, poseIntacte: boolean): void {
  if (poseIntacte && z.neededAuto === true && relu.neededAuto === true && 'neededPanels' in relu) z.neededPanels = relu.neededPanels;
  // Même pose : son kWc reste écrit comme il était (poussière de calcul comprise, `poseAComparer`), regarder le pan ne le réécrit pas.
  if (poseIntacte && z.geometry && relu.geometry) (z.geometry as { kwc: unknown }).kwc = (relu.geometry as { kwc: unknown }).kwc;
}

/** La géométrie d'un pan, son kWc arrondi au watt : un document ancien l'écrivait parfois 16,560000000000002 pour 16,56, le
 *  même nombre. Sert à COMPARER deux poses, jamais à écrire. */
export function poseAComparer(geometrie: unknown): unknown {
  const kwc = (geometrie as { kwc?: unknown } | null | undefined)?.kwc;
  return typeof kwc === 'number' ? { ...(geometrie as object), kwc: Math.round(kwc * 1000) / 1000 } : geometrie;
}

/** Retire des zones émises la géométrie des pans seulement regardés ; rend leurs ids (leur production ne s'écrit pas non plus). */
export function retirerPosesVues(ctx: Ctx, zones: SerializedZone[], choixConception: unknown): Set<string> {
  const vues = new Set<string>();
  zones.forEach((zone, i) => {
    const a = ctx.areas[i];
    const vu = ctx.pansVus?.[a.id];
    if (!vu || a.geometrieEnregistree) return;
    if (a.id === ctx.activeAreaId) {
      const empreinte = empreinteDuPan(ctx, a, zone, choixConception);
      vu.empreinte ??= empreinte;
      vu.intact = vu.empreinte === empreinte;
    }
    if (!vu.intact) return;
    delete zone.geometry;
    vues.add(a.id);
  });
  return vues;
}

/** Le pan actif n'a-t-il été que regardé ? Le quitter n'a alors rien à écrire sur lui. */
export function panActifSeulementVu(ctx: Ctx, serialiser: () => unknown): boolean {
  if (!ctx.pansVus?.[ctx.activeAreaId]) return false;
  serialiser();
  return ctx.pansVus[ctx.activeAreaId].intact && !ctx.areas.find((a) => a.id === ctx.activeAreaId)?.geometrieEnregistree;
}

/** La pose de ce pan n'est-elle qu'une PROPOSITION ? Ce que l'écran compte comme posé est ce que le document émet : une
 *  proposition n'est ni comptée ni écrite. (`actifVu` : la réponse de `panActifSeulementVu` pour le pan actif.) */
export function poseSeulementProposee(ctx: Ctx, a: Pick<PanAuChoix, 'id' | 'geometrieEnregistree'>, actifVu: () => boolean): boolean {
  if (a.id === ctx.activeAreaId) return actifVu();
  return !!ctx.pansVus?.[a.id]?.intact && !a.geometrieEnregistree;
}

/** Quitter le pan actif : s'il n'a été que regardé, sa proposition s'efface (ni résultat, ni plan dessiné) et rien ne s'écrit. */
export function quitterPanVu(ctx: Ctx, serialiser: () => unknown): boolean {
  if (!panActifSeulementVu(ctx, serialiser)) return false;
  const a = ctx.areas.find((x) => x.id === ctx.activeAreaId);
  if (a) { a.result = null; a.renderPlan = null; }
  return true;
}

/** « Garder cette pose » : un geste — la proposition devient la pose du pan, comptée et enregistrée. */
export function garderPoseProposee(ctx: Ctx, id: string): void {
  const { [id]: _garde, ...autres } = ctx.pansVus ?? {};
  void _garde;
  ctx.pansVus = autres;
}
