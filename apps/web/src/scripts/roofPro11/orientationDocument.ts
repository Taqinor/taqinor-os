/**
 * ACAL608 — la POSE des modules d'un pan (`geometry.panelOrientation`, et `panels[].orient` en pose
 * mixte) telle que l'atelier l'écrit dans le document : lue du pavage, jamais devinée. Fonction
 * pure ; `prefill.ts::serializeLayout` ne fait que l'appeler.
 */
import type { Ctx } from './context';
import type { AreaRecord, OrientMode } from './types';

export type PoseModule = 'portrait' | 'landscape';
export type PoseDuPan = PoseModule | 'mixed';

const estPose = (v: unknown): v is PoseModule => v === 'portrait' || v === 'landscape';

/**
 * `{ panelOrientation }` à émettre pour un pan, ou `{}` (clé omise) quand elle serait inventée :
 * pose absente ou inconnue, aucun module posé, pavage mixte dont un module n'a pas d'`orient`, ou
 * placement libre où un module porte une rotation propre non nulle (`angleDeg`, CALX113).
 * En `mixed`, l'appelant écrit `orient` sur CHAQUE module (`panelOrientation === 'mixed'`).
 * Quand CHAQUE module porte son `orient` (placement libre, pavage mixte), ce sont eux qui disent la pose : la
 * grille re-pavée par un réglage peut en annoncer une autre, que la planche dessinerait sur les modules tenus.
 */
export function orientationEmise(
  grille: { panelOrientation?: unknown } | null | undefined,
  panneaux: ReadonlyArray<{ orient?: unknown; angleDeg?: unknown }>,
): { panelOrientation?: PoseDuPan } {
  if (!panneaux.length) return {};
  if (panneaux.some((p) => typeof p.angleDeg === 'number' && Number.isFinite(p.angleDeg) && p.angleDeg !== 0)) return {};
  const tousOrientes = panneaux.every((p) => estPose(p.orient));
  const sens = new Set(panneaux.map((p) => p.orient));
  const pose = tousOrientes ? (sens.size === 1 ? panneaux[0].orient : 'mixed') : grille?.panelOrientation;
  if (estPose(pose)) return { panelOrientation: pose };
  if (pose === 'mixed' && tousOrientes) return { panelOrientation: 'mixed' };
  return {};
}

/** Lot 21 — l'état de l'atelier qui porte le sens de pose : toit plat `sel.orient` + épingle, pente `pitchedLocks.layout`. */
type EtatSens = Pick<Ctx, 'roofType' | 'sel' | 'pinned' | 'pitchedLocks' | 'activeArea'>;
const estSens = (v: unknown): v is PoseDuPan => estPose(v) || v === 'mixed';

/** Lot 21 — `{ orientationChoisie }` d'un pan (écriture comme relecture), ou `{}` : jamais choisi, ou valeur inconnue. */
export const emettreSensChoisi = (v: unknown): { orientationChoisie?: PoseDuPan } => (estSens(v) ? { orientationChoisie: v } : {});

/** P102-02 — la marge de rive CHOISIE d'un pan en pente (« Garder » / « Pleine rive ») : elle suit son pan et son
 *  document comme le sens. Sans elle, la réouverture relançait la recherche libre et la puce disait « Pleine rive »
 *  d'un pan enregistré avec ses marges. Le pan ACTIF d'un toit plat garde la sienne dans `choixConception`, commun au
 *  document ; en le quittant, elle va sur sa fiche (O106-6), sinon le pan ouvert ensuite héritait de la marge d'un autre. */
export type MargeDuPan = 'keep' | 'remove';
const estMarge = (v: unknown): v is MargeDuPan => v === 'keep' || v === 'remove';
export const emettreMargeChoisie = (v: unknown): { margeChoisie?: MargeDuPan } => (estMarge(v) ? { margeChoisie: v } : {});
export const margeEpinglee = (ctx: Partial<EtatSens>): MargeDuPan | undefined => (ctx.roofType === 'pitched' ? ctx.pitchedLocks?.margin : undefined);
/** Repose la marge choisie du pan ouvert ; un pan jamais choisi revient à la recherche libre. `relacher` faux : au
 *  chargement, la marge d'un toit plat relue de `choixConception` reste. */
function reposerMarge(ctx: EtatSens, pan: AreaRecord, relacher = true): void {
  if (pan.roofType === 'flat') {
    if (estMarge(pan.margeChoisie)) {
      ctx.pinned.add('margin');
      ctx.sel = { ...ctx.sel, margin: pan.margeChoisie };
    } else if (relacher) ctx.pinned.delete('margin');
  }
  if (estMarge(pan.margeChoisie)) ctx.pitchedLocks.margin = pan.margeChoisie;
  else delete ctx.pitchedLocks.margin;
}

/** Lot 21 — le sens que l'utilisateur a ÉPINGLÉ sur le pan actif ; `undefined` = résolution automatique. */
export function sensEpingle(ctx: Partial<EtatSens>): PoseDuPan | undefined {
  const v = ctx.roofType === 'pitched' ? ctx.pitchedLocks?.layout : ctx.pinned?.has('orient') ? ctx.sel?.orient : undefined;
  return estSens(v) ? v : undefined;
}

/** Lot 21 — écrit (ou retire) le sens épinglé sur la fiche du pan, pour qu'il revienne à sa réouverture. */
export function memoriserSensDuPan(pan: AreaRecord | null | undefined, ctx: Partial<EtatSens>): void {
  if (!pan) return;
  const s = sensEpingle(ctx);
  if (s) pan.orientationChoisie = s;
  else delete pan.orientationChoisie;
  const m = ctx.roofType === 'flat' ? (ctx.pinned?.has('margin') ? ctx.sel?.margin : undefined) : margeEpinglee(ctx);
  if (m) pan.margeChoisie = m;
  else delete pan.margeChoisie;
}

/** Lot 21 — à l'ouverture d'un pan : repose SON sens choisi ; un pan jamais choisi revient à la résolution automatique. */
export function reposerSensDuPan(ctx: EtatSens, pan: AreaRecord, relacherMarge = true): void {
  const s = pan.orientationChoisie;
  if (estSens(s)) {
    ctx.pinned.add('orient');
    ctx.sel = { ...ctx.sel, orient: s };
  } else ctx.pinned.delete('orient');
  if (estPose(s)) ctx.pitchedLocks.layout = s;
  else delete ctx.pitchedLocks.layout;
  reposerMarge(ctx, pan, relacherMarge);
}

/** Lot 21 (O3) — nouveau tracé (« + Ajouter une zone », « Effacer » : `clearEditorState`) : sélections par
 *  défaut et AUCUNE épingle (lot 22 : plus seulement celle du sens) ni sens choisi — ni épingle de toit plat, ni verrou de pente (sens comme marge, critique (c))
 *  hérité du pan précédent — tant que l'utilisateur n'a pas cliqué une puce. */
export function repartirSansSensChoisi(ctx: EtatSens): void {
  ctx.sel = { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' };
  ctx.pinned.clear(); // lot 22 — les cinq épingles (famille, inclinaison, azimut, marge, sens) : `optimizer.ts` les lit toutes ; le jeu de réglages du pan neuf se repose APRÈS (`poserValeursJeuVives`)
  delete ctx.pitchedLocks.layout;
  delete ctx.pitchedLocks.margin;
}

/** Lot 21 (C1) — au chargement du document : le sens choisi du pan ACTIF relu (même choix que le boot :
 *  `activeAreaId`, sinon le premier pan) revient avant le premier pavage, sinon le premier « Enregistrer »
 *  l'effaçait. Un pan relu sans sens choisi ne touche à rien (document d'avant le lot 21 : démarrage inchangé). */
export function reposerSensDuPanRelu(ctx: EtatSens, zones: readonly AreaRecord[] | null | undefined, actifId: string | null | undefined): void {
  const pan = zones?.find((z) => z.id === actifId) ?? zones?.[0];
  if (pan && estSens(pan.orientationChoisie)) reposerSensDuPan(ctx, pan, false);
  else if (pan && estMarge(pan.margeChoisie)) reposerMarge(ctx, pan, false); // P102-02
}

/** Lot 21 — clic sur une puce de sens (W35) : « Auto » ou re-clic → automatique, sinon épinglé ; le choix est mémorisé sur le pan. */
export function basculerSensDePose(ctx: EtatSens, o: OrientMode): void {
  if (ctx.roofType === 'pitched') {
    if (o === 'auto' || ctx.pitchedLocks.layout === o) delete ctx.pitchedLocks.layout;
    else if (estPose(o)) ctx.pitchedLocks.layout = o;
  } else if (o === 'auto' || (ctx.pinned.has('orient') && ctx.sel.orient === o)) ctx.pinned.delete('orient');
  else {
    ctx.pinned.add('orient');
    ctx.sel = { ...ctx.sel, orient: o };
  }
  memoriserSensDuPan(ctx.activeArea(), ctx);
}

/** Lot 21 — message VISIBLE (ligne d'état) quand l'utilisateur refuse de perdre son placement manuel en changeant le sens. */
export const SENS_NON_CHANGE = 'Orientation non changée : vous avez gardé votre placement manuel.';

/**
 * Lot 21 — clic sur une puce de sens : demande d'abord (`permis`), puis bascule. Un refus laisse
 * tout intact et le DIT sur la ligne d'état visible (la note du panneau de disposition est masquée).
 * Renvoie true si le sens a changé.
 */
export function changerSensSiPermis(ctx: EtatSens, o: OrientMode, permis: () => boolean, dire: (msg: string) => void): boolean {
  if (!permis()) {
    dire(SENS_NON_CHANGE);
    return false;
  }
  basculerSensDePose(ctx, o);
  return true;
}
