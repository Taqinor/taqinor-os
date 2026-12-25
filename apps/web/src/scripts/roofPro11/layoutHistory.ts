/**
 * PV26 — HISTORIQUE (annuler / rétablir) de la disposition personnalisée.
 *
 * Modèle par SNAPSHOT, pas par commande inverse : chaque action de l'éditeur (ajouter,
 * retirer, déplacer un panneau, un groupe, une rangée, remplir, réinitialiser…) est
 * précédée d'une PHOTO de l'occupation (`Set<number>` des cellules posées), copiée en
 * profondeur. Annuler = ré-appliquer la photo précédente. C'est le seul modèle sûr ici :
 * l'occupation est un petit ensemble d'entiers, et une commande inverse devrait connaître
 * la sémantique de chaque geste (un déplacement de groupe refusé, un re-snap après
 * recalcul…) — une source de bugs pour rien.
 *
 * Le tampon est CIRCULAIRE (`limit`, 50 par défaut) : au-delà, la photo la plus ANCIENNE
 * est oubliée — l'historique ne peut pas grossir indéfiniment pendant une longue session
 * d'édition. Une nouvelle action VIDE la pile « rétablir » (on repart de la nouvelle
 * branche, comportement universel des éditeurs).
 *
 * Module PUR : aucun DOM, aucune carte, aucun état global — testé hors navigateur.
 */

/** Photo d'une occupation : la liste TRIÉE des index de cellules posées (JSON-sûre). */
export type LayoutSnapshot = number[];

export interface LayoutHistory {
  /** Enregistre l'état AVANT une action (à appeler juste avant de muter). Vide le redo. */
  push: (occupied: ReadonlySet<number>) => void;
  /** Y a-t-il quelque chose à annuler / rétablir ? */
  canUndo: () => boolean;
  canRedo: () => boolean;
  /** Annule : renvoie l'occupation à ré-appliquer (et empile `current` côté redo), ou null. */
  undo: (current: ReadonlySet<number>) => LayoutSnapshot | null;
  /** Rétablit : renvoie l'occupation à ré-appliquer (et empile `current` côté undo), ou null. */
  redo: (current: ReadonlySet<number>) => LayoutSnapshot | null;
  /** PV29 — JETTE la dernière photo empilée SANS la rejouer et SANS toucher au « rétablir ».
   *  Sert exactement à un cas : l'action a été photographiée puis REFUSÉE (déplacement de
   *  groupe/rangée qui ne tient pas). Un geste refusé n'a rien changé, donc il n'a rien à
   *  annuler — sans ça, « annuler » consomme un pas pour ne rien faire et « rétablir »
   *  s'allume pour rien. Renvoie true si une photo a été jetée. */
  drop: () => boolean;
  /** Oublie tout (changement de toit / de zone / sortie du mode disposition). */
  clear: () => void;
  /** Profondeur des deux piles (diagnostic + tests). */
  size: () => { undo: number; redo: number };
}

/** Profondeur par défaut du tampon circulaire. */
export const LAYOUT_HISTORY_LIMIT = 50;

import { type LngLat } from '../../lib/roof';
import { type Obstacle } from '../../lib/obstacles';
import { type AreaRecord, type RoofType, OBSTACLE_TYPES } from './types';
import { type FreeLayoutState } from '../../lib/freeLayout';
import { type Ctx } from './context';
import { type EnvironmentObject } from './environment';
import { type ExclusionZone } from './zones';
import { type Measurement } from './mesureUi';
import { type PavagePose, type ReglagesPose, copierReglages, photoPavage, photoReglages } from './reglagesPose';

/**
 * PV30 — MÊME mécanique d'historique, pour un état qui n'est PAS une occupation de
 * cellules : le placement libre photographie une liste de positions continues. On garde
 * un seul modèle (photo + tampon circulaire + `drop`), paramétré par sa fonction de COPIE
 * profonde — plutôt que deux historiques divergents à maintenir.
 */
export interface ValueHistory<T> {
  /** Enregistre l'état AVANT une action. Vide le redo. */
  push: (value: T) => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  undo: (current: T) => T | null;
  redo: (current: T) => T | null;
  /** Jette la dernière photo (action finalement REFUSÉE) — cf. `LayoutHistory.drop`. */
  drop: () => boolean;
  clear: () => void;
  /** E110-11 — jette seulement le « Rétablir » (le toit est effacé) ; « Annuler » reste. */
  oublierRetablir: () => void;
  size: () => { undo: number; redo: number };
}

export function createValueHistory<T>(copy: (v: T) => T, limit: number = LAYOUT_HISTORY_LIMIT): ValueHistory<T> {
  const cap = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : LAYOUT_HISTORY_LIMIT;
  let undoStack: T[] = [];
  let redoStack: T[] = [];
  return {
    push(value) {
      undoStack.push(copy(value));
      if (undoStack.length > cap) undoStack = undoStack.slice(undoStack.length - cap);
      redoStack = [];
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    undo(current) {
      const prev = undoStack.pop();
      if (prev === undefined) return null;
      redoStack.push(copy(current));
      if (redoStack.length > cap) redoStack = redoStack.slice(redoStack.length - cap);
      return prev;
    },
    redo(current) {
      const next = redoStack.pop();
      if (next === undefined) return null;
      undoStack.push(copy(current));
      if (undoStack.length > cap) undoStack = undoStack.slice(undoStack.length - cap);
      return next;
    },
    drop: () => undoStack.pop() !== undefined,
    clear() {
      undoStack = [];
      redoStack = [];
    },
    oublierRetablir() { redoStack = []; },
    size: () => ({ undo: undoStack.length, redo: redoStack.length }),
  };
}

/** Copie PROFONDE d'une occupation (jamais une référence partagée avec l'état vivant). */
function snapshotOf(occupied: ReadonlySet<number>): LayoutSnapshot {
  return [...occupied].sort((a, b) => a - b);
}

// ═══════════ CAL100 — historique de TOUT l'atelier ═══════════
// L'annuler/rétablir ne couvrait que l'occupation de la disposition — effacer un obstacle
// ou une zone était irréversible. `createValueHistory` généralise DÉJÀ le mécanisme (photo +
// tampon circulaire + `drop`) à n'importe quel état, paramétré par sa fonction de COPIE — ce
// qui manquait, c'était un état qui couvre TOUT l'atelier (obstacles/zones/tracé/pose), pas
// un second mécanisme. `WorkshopSnapshot` + `createWorkshopHistory` ci-dessous ne sont QUE
// cette généralisation : même tampon circulaire (défaut LAYOUT_HISTORY_LIMIT), mêmes
// garanties (photos = copies profondes, `drop` pour un geste refusé).

/** Photo de TOUT l'atelier : tracé (sommets), obstacles, zones (« plusieurs zones »), et la
 *  pose/pente/face du pan ACTIF — mêmes types que `ctx` (LngLat/Obstacle/AreaRecord), aucune
 *  forme inventée. Le caller (layoutEditor.ts) construit/applique ces champs ; ce module ne
 *  connaît QUE la mécanique d'historique, jamais la sémantique métier de chaque champ. */
export interface WorkshopSnapshot {
  vertices: LngLat[];
  /** Z1 — le contour était-il fermé, et quelle géométrie la pose libre figeait : « Annuler » après « Effacer » les rend. */
  closed?: boolean;
  poseLibreFigee?: Ctx['poseLibreFigee'];
  obstacles: Obstacle[];
  areas: AreaRecord[];
  roofType: RoofType;
  pitchDeg: number;
  facingAzimuthDeg: number;
  /** Occupation de la disposition personnalisée (mode lattice) — absente en placement libre
   *  ou hors mode « Personnaliser ». Même liste TRIÉE que `LayoutSnapshot`. */
  layoutOccupied?: LayoutSnapshot;
  /** État du placement libre — absent en mode lattice. */
  freeState?: FreeLayoutState;
  /** Lot 64 (ACAL584) — la photo dit si la pose était libre : Ctrl+Z la remet en grille. */
  freeMode?: boolean;
  /** ACAL515 — objets d'environnement, zones d'exclusion et mesures : un geste de site
   *  (rotation) les déplace, l'annuler doit les rendre. Absents = `ctx` qui ne les porte pas. */
  environment?: EnvironmentObject[];
  exclusionZones?: ExclusionZone[];
  measurements?: Measurement[];
  /** Demande croisée — le pan ACTIF et les surfaces de pose : supprimer un pan (ou le remplacer par un champ au sol)
   *  se défait en rendant aussi ces deux-là. Absents = `ctx` qui ne les porte pas. */
  activeAreaId?: string;
  surfacesPose?: unknown[];
  /** P2 — la face réglée à la main et le besoin VIVES du pan actif : rendus quand annuler change de pan actif (un report lancé depuis
   *  un autre pan les laisse à ceux de la source). Absents = photo d'avant. */
  facingManual?: boolean;
  neededPanels?: number;
  neededAuto?: boolean;
  /** R105-12 — les RÉGLAGES de pose (sens, marge, inclinaison, retraits, débord, écarts, priorité…), copiés en profondeur, et la
   *  pose qu'ils ont donnée, gardée par référence (jamais modifiée en place). Absents = `ctx` qui ne les porte pas. */
  reglages?: ReglagesPose;
  pavage?: PavagePose;
}

const copieListe = <T>(l: readonly T[] | undefined): T[] | undefined => (l ? (JSON.parse(JSON.stringify(l)) as T[]) : undefined);

/** Les réglages PROPRES à un pan qui sont des objets : copiés, sinon une saisie sur le pan vivant changerait la photo. */
const REGLAGES_DU_PAN = ['pitchSource', 'edges', 'coupuresPavage', 'porteeEntrePieds', 'chassis', 'orientationChoisie', 'margeChoisie'] as const;
/** Copie des pans : contour, obstacles et réglages en profondeur ; résultat, plan de rendu et géométrie enregistrée par référence. */
export function copieAires(areas: readonly AreaRecord[]): AreaRecord[] {
  return areas.map((a) => {
    const c: AreaRecord = { ...a, vertices: a.vertices.map((v) => [v[0], v[1]] as LngLat), obstacles: a.obstacles.map((o) => ({ ...o })) };
    for (const k of REGLAGES_DU_PAN) if (c[k]) (c as unknown as Record<string, unknown>)[k] = JSON.parse(JSON.stringify(c[k]));
    return c;
  });
}

/** ACAL515 — photographie `ctx` (corps extrait de `layoutEditor.ts::snapshotWorkshop`). Un `ctx` de test/hôte
 *  antérieur peut ne PAS porter vertices/obstacles/areas : jamais lu en aveugle. */
export function photoAtelierDepuisCtx(ctx: Ctx): WorkshopSnapshot {
  return {
    vertices: Array.isArray(ctx.vertices) ? ctx.vertices.map((v) => [v[0], v[1]]) : [],
    closed: !!ctx.closed,
    poseLibreFigee: ctx.poseLibreFigee, // gardée par référence (jamais modifiée en place)
    obstacles: Array.isArray(ctx.obstacles) ? ctx.obstacles.map((o) => ({ ...o })) : [],
    areas: Array.isArray(ctx.areas) ? copieAires(ctx.areas) : [],
    roofType: ctx.roofType,
    pitchDeg: ctx.pitchDeg,
    facingAzimuthDeg: ctx.facingAzimuthDeg,
    layoutOccupied: ctx.layoutState ? [...ctx.layoutState.occupied].sort((a, b) => a - b) : undefined,
    freeState: ctx.freeState ? { panels: ctx.freeState.panels.map((p) => ({ ...p })) } : undefined,
    freeMode: !!ctx.freeMode,
    environment: copieListe(ctx.environment),
    exclusionZones: copieListe(ctx.exclusionZones),
    measurements: copieListe(ctx.measurements),
    activeAreaId: ctx.activeAreaId,
    surfacesPose: copieListe(ctx.surfacesPose),
    facingManual: ctx.facingManual,
    neededPanels: ctx.neededPanels,
    neededAuto: ctx.neededAuto,
    reglages: photoReglages(ctx),
    pavage: photoPavage(ctx),
  };
}

/** ACAL515 — réécrit EN PLACE (références stables) les trois listes que la photo porte. */
export function restaurerEnvZonesMesures(ctx: Ctx, s: WorkshopSnapshot): void {
  for (const k of ['environment', 'exclusionZones', 'measurements'] as const) {
    const cible = ctx[k] as unknown[] | undefined;
    if (cible && s[k]) cible.splice(0, cible.length, ...(copieListe(s[k] as unknown[]) ?? []));
  }
}

/** Demande croisée — rend le pan actif (s'il existe encore dans la photo) et les surfaces de pose, EN PLACE. */
export function restaurerPanEtSurfaces(ctx: Ctx, s: WorkshopSnapshot): void {
  if (s.activeAreaId !== undefined && s.areas.some((a) => a.id === s.activeAreaId)) {
    // P2 — le pan actif change : ses réglages vifs (face à la main, besoin) reviennent avec lui, jamais ceux du pan quitté.
    if (s.activeAreaId !== ctx.activeAreaId && s.facingManual !== undefined) { ctx.facingManual = s.facingManual; ctx.neededPanels = s.neededPanels ?? ctx.neededPanels; ctx.neededAuto = s.neededAuto ?? ctx.neededAuto; }
    ctx.activeAreaId = s.activeAreaId;
  }
  if (ctx.surfacesPose) ctx.surfacesPose.splice(0, ctx.surfacesPose.length, ...((copieListe(s.surfacesPose) ?? []) as typeof ctx.surfacesPose));
}

/** Copie PROFONDE d'un instantané d'atelier (jamais une référence partagée). */
export function copyWorkshopSnapshot(s: WorkshopSnapshot): WorkshopSnapshot {
  return {
    vertices: s.vertices.map((v) => [v[0], v[1]] as LngLat),
    closed: s.closed,
    poseLibreFigee: s.poseLibreFigee,
    obstacles: s.obstacles.map((o) => ({ ...o })),
    areas: copieAires(s.areas),
    roofType: s.roofType,
    pitchDeg: s.pitchDeg,
    facingAzimuthDeg: s.facingAzimuthDeg,
    layoutOccupied: s.layoutOccupied ? [...s.layoutOccupied] : undefined,
    freeState: s.freeState ? { panels: s.freeState.panels.map((p) => ({ ...p })) } : undefined,
    freeMode: s.freeMode,
    environment: copieListe(s.environment),
    exclusionZones: copieListe(s.exclusionZones),
    measurements: copieListe(s.measurements),
    activeAreaId: s.activeAreaId,
    surfacesPose: copieListe(s.surfacesPose),
    facingManual: s.facingManual,
    neededPanels: s.neededPanels,
    neededAuto: s.neededAuto,
    reglages: copierReglages(s.reglages),
    pavage: s.pavage,
  };
}

/** Lot 66 (Rejeu 31) — ce qu'un Ctrl+Z / Ctrl+Y vient de changer aux OBSTACLES, en clair : la pile défait le dernier geste
 *  RÉEL (un « Poser en série » sans effet n'y entre pas), et la hauteur d'une cheminée repassait de 8,0 m à « — » sans un mot.
 *  `null` = aucun obstacle touché (le message générique reste). */
export function decrireEcartObstacles(avant: WorkshopSnapshot, apres: WorkshopSnapshot): string | null {
  const tous = (s: WorkshopSnapshot): Map<string, Obstacle> => {
    const m = new Map<string, Obstacle>();
    for (const o of [...s.obstacles, ...s.areas.flatMap((a) => a.obstacles)]) if (!m.has(o.id)) m.set(o.id, o);
    return m;
  };
  const de = (o: Obstacle) => OBSTACLE_TYPES.find((t) => t.id === (o.type ?? 'autre'))?.de ?? 'de l’obstacle';
  const nom = (o: Obstacle) => OBSTACLE_TYPES.find((t) => t.id === (o.type ?? 'autre'))?.label.toLowerCase() ?? 'obstacle';
  const m1 = (v: number) => `${v.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
  const h = (v?: number) => (typeof v === 'number' && Number.isFinite(v) ? m1(v) : 'non renseignée');
  // N4 — tout le toit est parti ou revenu (« Effacer » annulé ou rétabli) : c'est LUI le geste, pas ses obstacles.
  const aToit = (s: WorkshopSnapshot): boolean => !!s.closed || s.areas.some((p) => p.id !== s.activeAreaId && p.vertices.length >= 3);
  if (aToit(avant) !== aToit(apres)) return aToit(apres) ? 'toit rétabli' : 'toit effacé';
  const [a, b] = [tous(avant), tous(apres)];
  const dits: string[] = [];
  for (const [id, o] of a) {
    const n = b.get(id);
    if (!n) { dits.push(`obstacle retiré (${nom(o)})`); continue; }
    if (o.heightM !== n.heightM) dits.push(`hauteur ${de(n)} ${h(o.heightM)} → ${h(n.heightM)}`);
    if (o.lengthM !== n.lengthM || o.widthM !== n.widthM) dits.push(`dimensions ${de(n)} ${m1(o.lengthM)} × ${m1(o.widthM)} → ${m1(n.lengthM)} × ${m1(n.widthM)}`);
    if ((o.type ?? 'autre') !== (n.type ?? 'autre')) dits.push(`type de l’obstacle ${nom(o)} → ${nom(n)}`);
  }
  for (const [id, n] of b) if (!a.has(id)) dits.push(`obstacle remis (${nom(n)})`);
  return dits.length ? dits.join(' ; ') : null;
}

/**
 * CAL100 — historique GÉNÉRALISÉ (tracé + obstacles + zones + pose), même mécanique que
 * `createLayoutHistory`/`createValueHistory` (photo + tampon circulaire + `drop`). Le caller
 * construit son propre `WorkshopSnapshot` depuis `ctx` avant/après chaque action et l'applique
 * en retour à `ctx` — ce module ne fait QUE se souvenir des photos.
 */
export function createWorkshopHistory(limit: number = LAYOUT_HISTORY_LIMIT): ValueHistory<WorkshopSnapshot> {
  return createValueHistory<WorkshopSnapshot>(copyWorkshopSnapshot, limit);
}

export function createLayoutHistory(limit: number = LAYOUT_HISTORY_LIMIT): LayoutHistory {
  const cap = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : LAYOUT_HISTORY_LIMIT;
  let undoStack: LayoutSnapshot[] = [];
  let redoStack: LayoutSnapshot[] = [];

  return {
    push(occupied) {
      undoStack.push(snapshotOf(occupied));
      // Tampon circulaire : au-delà de `cap`, la photo la PLUS ANCIENNE est oubliée.
      if (undoStack.length > cap) undoStack = undoStack.slice(undoStack.length - cap);
      // Une nouvelle action ouvre une nouvelle branche : plus rien à rétablir.
      redoStack = [];
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    undo(current) {
      const prev = undoStack.pop();
      if (!prev) return null;
      redoStack.push(snapshotOf(current));
      if (redoStack.length > cap) redoStack = redoStack.slice(redoStack.length - cap);
      return prev;
    },
    redo(current) {
      const next = redoStack.pop();
      if (!next) return null;
      undoStack.push(snapshotOf(current));
      if (undoStack.length > cap) undoStack = undoStack.slice(undoStack.length - cap);
      return next;
    },
    drop() {
      // On ne touche PAS à `redoStack` : `push` l'avait déjà vidé, et le geste refusé n'a
      // rien produit à rétablir. C'est toute la différence avec `undo`.
      return undoStack.pop() !== undefined;
    },
    clear() {
      undoStack = [];
      redoStack = [];
    },
    size: () => ({ undo: undoStack.length, redo: redoStack.length }),
  };
}
