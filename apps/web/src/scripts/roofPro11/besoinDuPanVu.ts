import { type Ctx } from './context';
import { type SerializedZone } from './prefill';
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

/** Fin de « Voir » : note le pan s'il est sans géométrie au document (`serialiser` relève aussitôt l'empreinte). */
export function noterPanVu(ctx: Ctx, id: string, serialiser: () => unknown): void {
  const lues = ctx.documentRelu?.zones;
  const lue = Array.isArray(lues) ? (lues as SerializedZone[]).find((z) => z?.id === id) : undefined;
  const { [id]: _ancien, ...autres } = ctx.pansVus ?? {};
  void _ancien;
  const sansPose = !!lue && !lue.geometry && lue.vertices?.length >= 3 && !ctx.areas.find((a) => a.id === id)?.geometrieEnregistree;
  ctx.pansVus = sansPose ? { ...autres, [id]: { empreinte: null, intact: true } } : autres;
  if (sansPose) serialiser();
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
