/**
 * PV30 — PONT entre le pavage de l'optimiseur et le module PUR `lib/freeLayout.ts`.
 *
 * Rien de géométrique n'est décidé ici : on se contente de LIRE le plan gagnant (axes,
 * dimensions du panneau, contour, obstacles) et de le traduire dans la forme qu'attend
 * le module pur. Aucune dimension n'est ré-inventée — la largeur vient de
 * `grid.rowWidthM`, la profondeur au sol de `footprintPerPanelM2 / rowWidthM` (le
 * L·cos β que le pavage a réellement utilisé), les axes de `pack.azimuthDeg`.
 */
import { PERIMETER_SETBACK_M } from '../../lib/roofPro2';
import type { Obstacle } from '../../lib/obstacles';
import { anneauObstacle, degagementObstacle, type LayoutPlan, type ObstacleEtendu } from './types';
import { DEG2M, DEG2RAD } from './constants';
import {
  checkRect,
  geomAxes,
  freeStateFrom,
  rectAt,
  toENU,
  toUV,
  type FreeGeom,
  type FreeMargins,
  type FreeLayoutState,
  type FreePanel,
  type Vec2,
} from '../../lib/freeLayout';

/**
 * ÉCART par défaut entre deux panneaux (m) — le jeu de pose d'une rangée du pavage
 * (2 cm). C'est la valeur de l'ÉTUDE, pas un chiffre de confort : le mode libre démarre
 * exactement là où l'optimiseur s'était arrêté, et c'est l'utilisateur qui décide ensuite
 * de la réduire (ou non).
 */
export const FREE_PANEL_GAP_M = 0.02;

/** Marges de départ du placement libre = celles de l'étude (retrait de rive 0,50 m,
 *  écart entre panneaux 2 cm). Baissables par l'utilisateur, jamais en douce. */
export const DEFAULT_FREE_MARGINS: FreeMargins = {
  setbackM: PERIMETER_SETBACK_M,
  gapM: FREE_PANEL_GAP_M,
};

/* ACAL549 — les marges du placement libre (retrait de rive, écart entre panneaux) voyagent avec le document : saisies
   seules, elles ne changeaient rien de sérialisé (ni « Enregistrer », ni « Modifications non enregistrées » dans l'ERP)
   et se perdaient au rechargement. Aux valeurs de l'étude, rien n'est écrit (document d'avant identique). */
const margeLisible = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** La clé racine `freeMargins` du document, absente aux marges de l'étude ou illisibles. */
export function emettreMargesLibres(m: FreeMargins | null | undefined): { freeMargins?: FreeMargins } {
  if (!m || !margeLisible(m.setbackM) || !margeLisible(m.gapM)) return {};
  if (m.setbackM === DEFAULT_FREE_MARGINS.setbackM && m.gapM === DEFAULT_FREE_MARGINS.gapM) return {};
  return { freeMargins: { setbackM: m.setbackM, gapM: m.gapM } };
}

/** Relit `freeMargins` ; absente ou illisible (l'une des deux valeurs) ⇒ `null`, jamais une valeur devinée. */
export function lireMargesLibres(doc: unknown): FreeMargins | null {
  const brut = (doc as { freeMargins?: unknown } | null | undefined)?.freeMargins;
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const { setbackM, gapM } = brut as Record<string, unknown>;
  return margeLisible(setbackM) && margeLisible(gapM) ? { setbackM, gapM } : null;
}

/** Pas de STABILITÉ du glissé libre (m) : 1 cm. Assez fin pour « gagner un panneau »,
 *  assez grossier pour que deux glissés identiques donnent le même chiffre (et que le
 *  JSON enregistré ne porte pas 14 décimales de bruit). Ce n'est PAS une lattice : le
 *  panneau n'est contraint à aucune position pré-calculée. */
export const FREE_STEP_M = 0.01;

/** Quantifie une coordonnée sur le pas de stabilité. */
export function quantizeFree(v: number): number {
  return Math.round(v / FREE_STEP_M) * FREE_STEP_M;
}

/** Premier centre où un panneau de plus respecte TOUT (`checkRect`), ou `null`. */
function premierePlace(st: FreeLayoutState, g: FreeGeom, m: FreeMargins): { cx: number; cy: number } | null {
  const uv = g.ringENU.map(([x, y]) => toUV(g, x, y));
  if (uv.length < 3) return null;
  // Sur chaque axe : collé à un voisin ou à son alignement (le trou d'un panneau retiré), au ras du retrait, puis un
  // balayage au pas de 10 cm. Le seul balayage ratait une place juste : son point tombait sur la limite, hors de la grille.
  const axe = (k: 0 | 1, dim: number): number[] => {
    const lo = Math.min(...uv.map((p) => p[k])) + dim / 2;
    const hi = Math.max(...uv.map((p) => p[k])) - dim / 2;
    const out = st.panels.flatMap((p) => { const c = toUV(g, p.cx, p.cy)[k]; return [c, c - dim - m.gapM, c + dim + m.gapM]; });
    out.push(lo + m.setbackM, hi - m.setbackM);
    const pas = Math.max(0.1, (hi - lo) / 400);
    for (let v = lo; v <= hi; v += pas) out.push(v);
    return [...new Set(out)];
  };
  const libre = (cx: number, cy: number) => checkRect(st, g, rectAt(g, ...toUV(g, cx, cy)), m).ok;
  const us = axe(0, g.widthM);
  for (const v of axe(1, g.depthM)) {
    for (const u of us) {
      if (!checkRect(st, g, rectAt(g, u, v), m).ok) continue;
      const [x, y] = toENU(g, u, v);
      // Au centimètre quand l'arrondi reste dans les clous, sinon la position juste telle quelle.
      for (const dx of [0, -FREE_STEP_M, FREE_STEP_M]) {
        for (const dy of [0, -FREE_STEP_M, FREE_STEP_M]) {
          const cx = quantizeFree(x + dx);
          const cy = quantizeFree(y + dy);
          if (libre(cx, cy)) return { cx, cy };
        }
      }
      return { cx: x, cy: y };
    }
  }
  return null;
}

/** E110-12 — la place du bouton « + » en pose libre, ou la CAUSE réelle du refus, dite en clair. */
export function chercherPlaceLibre(st: FreeLayoutState, g: FreeGeom, m: FreeMargins): { cx: number; cy: number } | { cause: string } {
  const place = premierePlace(st, g, m);
  if (place) return place;
  const sansMarges: FreeMargins = { setbackM: 0, gapM: 0 };
  const nu: FreeGeom = { ...g, obstacles: [] };
  if (!premierePlace({ panels: [] }, nu, sansMarges)) return { cause: 'Aucune place : un panneau ne tient pas dans le contour de ce toit.' };
  if (premierePlace(st, g, sansMarges)) return { cause: 'Plus de place avec le retrait de rive et l’écart choisis. Réduisez l’un des deux pour ajouter un panneau.' };
  if (premierePlace(st, nu, sansMarges)) return { cause: 'Plus de place : les obstacles et leur dégagement occupent les derniers endroits libres.' };
  return { cause: 'Plus de place : aucun endroit libre du toit n’est assez grand pour un panneau.' };
}

/** lng/lat → ENU (m) dans le repère d'origine donné — la même projection que partout
 *  ailleurs dans l'outil (screenToENU, hydrateLayout…). */
function toEnu(lng: number, lat: number, origin: readonly [number, number]): Vec2 {
  const cosLat = Math.cos(origin[1] * DEG2RAD);
  return [(lng - origin[0]) * DEG2M * cosLat, (lat - origin[1]) * DEG2M];
}

/**
 * Contexte géométrique du placement libre pour le plan courant. `null` si le plan n'a
 * pas de quoi décrire un panneau (pavage vide) — l'appelant reste alors en lattice.
 */
export function freeGeomFrom(plan: LayoutPlan | null, obstacles: readonly Obstacle[]): FreeGeom | null {
  if (!plan) return null;
  const { grid, pack } = plan;
  const widthM = Number.isFinite(grid.rowWidthM) && grid.rowWidthM > 0 ? grid.rowWidthM : 0;
  // Profondeur AU SOL réellement employée par le pavage (L·cos β), relue de l'empreinte
  // plutôt que re-calculée : aucune trigonométrie dupliquée, donc aucune divergence.
  const depthM =
    widthM > 0 && Number.isFinite(grid.footprintPerPanelM2) && grid.footprintPerPanelM2 > 0
      ? grid.footprintPerPanelM2 / widthM
      : grid.slopeLenM * Math.cos((plan.tiltDeg || 0) * DEG2RAD);
  if (!(widthM > 0) || !(depthM > 0)) return null;
  const { u, s } = geomAxes(pack.azimuthDeg);
  const ringENU: Vec2[] = (pack.ringENU ?? []).map(([x, y]) => [x, y] as Vec2);
  const origin = pack.origin;
  // Critique lot 25 (k) B2 — LA règle du pavage (`anneauxObstruction` + `obstructionClearancesFor`) : la forme RÉELLE de
  // l'obstacle (contour, disque ; la boîte en repli) et SON dégagement s'il en porte un (gabarit société), sinon celui de
  // son type. Le départage, l'alignement des rangées et la pose libre lisent ainsi les mêmes obstacles que le pavage.
  const obs = obstacles.map((o) => ({
    ring: anneauObstacle(o as ObstacleEtendu).map(([lng, lat]) => toEnu(lng, lat, origin)),
    clearanceM: degagementObstacle(o as ObstacleEtendu),
  }));
  // Lot 69 — le module tourné d'un quart : largeur et longueur échangées, même cos β.
  const long = grid.slopeLenM;
  const autrePose = long > 0 ? { orient: long >= widthM ? ('landscape' as const) : ('portrait' as const), widthM: long, depthM: widthM * (depthM / long) } : undefined;
  const cosPente = long > 0 ? Math.min(1, depthM / long) : Math.cos((plan.tiltDeg || 0) * DEG2RAD);
  return { u, s, widthM, depthM, cosPente, ringENU, obstacles: obs, ...(autrePose ? { autrePose } : {}) };
}

/**
 * ACAL1528 — la géométrie FIGÉE d'une pose libre : le sens des modules et l'inclinaison de pose avec lesquels les
 * panneaux libres ont été posés (ou enregistrés). Les centres libres sont gardés tels quels ; leur EMPREINTE, elle, se
 * relit du plan courant (`freeGeomFrom`). Sans cette géométrie figée, un re-pavage (réouverture, obstacle ajouté,
 * contour retouché) re-choisissait le sens automatiquement (paysage au lieu de portrait) : les mêmes centres
 * recevaient l'autre empreinte — panneaux chevauchés, rangée haute hors du pan.
 */
export interface PoseLibreFigee {
  /** Le pan dont la pose libre est figée (jamais appliquée à un autre pan). */
  areaId: string | null;
  /** Sens des modules de la pose (omis s'il n'est pas lisible : rien d'inventé). */
  sens?: 'portrait' | 'landscape' | 'mixed';
  /** Inclinaison de pose (°) — tenue sur toit plat seulement (sur un pan en pente, c'est la pente). */
  tiltDeg?: number;
}

const sensLisible = (v: unknown): v is 'portrait' | 'landscape' | 'mixed' => v === 'portrait' || v === 'landscape' || v === 'mixed';
const inclinaisonLisible = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Lot 22 (reprise pose libre) — `affleurante` : la pose suit un pan EN PENTE, son inclinaison est la pente du toit, pas un
 *  choix de pose. Elle n'est donc jamais figée : la figer imposait la pente quittée au toit plat (puce « Toit plat »). */
function figee(areaId: string | null, sens: unknown, tiltDeg: unknown, affleurante = false): PoseLibreFigee | null {
  const s = sensLisible(sens) ? sens : undefined;
  const t = !affleurante && inclinaisonLisible(tiltDeg) ? tiltDeg : undefined;
  if (s === undefined && t === undefined) return null;
  return { areaId, ...(s ? { sens: s } : {}), ...(t !== undefined ? { tiltDeg: t } : {}) };
}

/** La géométrie de la pose libre telle que le plan COURANT la dessine (entrée en mode libre, pose libre retouchée). */
export function poseLibreDuPlan(plan: LayoutPlan | null | undefined, areaId: string | null): PoseLibreFigee | null {
  if (!plan) return null;
  return figee(areaId, plan.grid?.panelOrientation, plan.tiltDeg, plan.flush === true);
}

/** La géométrie ENREGISTRÉE avec une pose libre (`geometry.mode === 'free'`) ; `null` pour une pose réseau. */
export function poseLibreEnregistree(
  geo: { mode?: unknown; panelOrientation?: unknown; tiltDeg?: unknown; flush?: unknown } | null | undefined,
  areaId: string | null,
): PoseLibreFigee | null {
  if (!geo || geo.mode !== 'free') return null;
  return figee(areaId, geo.panelOrientation, geo.tiltDeg, geo.flush === true);
}

const NOM_DU_SENS = { portrait: 'portrait', landscape: 'paysage', mixed: 'mixte' } as const;
const degres = (v: number) => `${String(Math.round(v * 10) / 10).replace('.', ',')}°`;

/**
 * Lot 22 (reprise pose libre) — ce que le passage au toit plat / en pente change au placement libre du pan actif, dit en
 * clair : le sens des panneaux (gardé ou non) et leur inclinaison (la pente quittée ou imposée). `avant` / `apres` sont
 * les plans dessinés avant et après le re-pavage. `null` quand aucun des deux n'est lisible (rien d'inventé).
 */
export function phraseToitPoseLibre(
  avant: Pick<LayoutPlan, 'grid' | 'tiltDeg' | 'flush'> | null | undefined,
  apres: Pick<LayoutPlan, 'grid' | 'tiltDeg' | 'flush'> | null | undefined,
  toit: 'flat' | 'pitched',
): string | null {
  if (!avant || !apres) return null;
  const parts: string[] = [];
  const sa = avant.grid?.panelOrientation, sb = apres.grid?.panelOrientation;
  if (sensLisible(sa) && sensLisible(sb)) {
    parts.push(sa === sb ? `les panneaux du placement libre restent en ${NOM_DU_SENS[sb]}` : `les panneaux du placement libre passent de ${NOM_DU_SENS[sa]} à ${NOM_DU_SENS[sb]}`);
  }
  const ta = avant.tiltDeg, tb = apres.tiltDeg;
  if (inclinaisonLisible(ta) && inclinaisonLisible(tb)) {
    const de = `${degres(ta)}${avant.flush ? ' (la pente du toit quitté)' : ''}`, a = `${degres(tb)}${apres.flush ? ' (la pente du toit)' : ''}`;
    parts.push(degres(ta) === degres(tb) ? `leur inclinaison reste ${a}` : `leur inclinaison passe de ${de} à ${a}`);
  }
  if (!parts.length) return null;
  return `Passage au toit ${toit === 'flat' ? 'plat' : 'en pente'} : ${parts.join(' ; ')}.`;
}

/**
 * Un clic sur une puce de sens reprend la main sur le sens FIGÉ (l'inclinaison reste) : sans cela « Auto »
 * repavait dans le sens de la puce précédente au lieu de chercher l'optimum. Nouvel objet : l'historique tient l'ancien.
 */
export function relacherSensFige(ctx: { poseLibreFigee?: PoseLibreFigee | null }): void {
  const pin = ctx.poseLibreFigee;
  if (pin?.sens) ctx.poseLibreFigee = { areaId: pin.areaId, tiltDeg: pin.tiltDeg };
}

/**
 * Les verrous que la pose libre FIGÉE impose au re-pavage du pan actif (sens, inclinaison sur toit plat). Vides sans
 * pose libre figée ou pour un autre pan. Le mode libre n'est PAS exigé : à la réouverture, la géométrie enregistrée est
 * posée AVANT le premier pavage (qui précède la reprise des panneaux libres). Elle est effacée en revenant aux
 * emplacements calculés et à toute reprise d'une pose réseau. Un verrou EXPLICITE de l'utilisateur passe avant
 * (l'appelant ne complète que ce qui est libre).
 */
export function verrousPoseLibre(ctx: {
  activeAreaId?: string | null;
  poseLibreFigee?: PoseLibreFigee | null;
}): { layout?: 'portrait' | 'landscape' | 'mixed'; tiltDeg?: number } {
  const pin = ctx.poseLibreFigee;
  if (!pin || pin.areaId !== (ctx.activeAreaId ?? null)) return {};
  return { ...(pin.sens ? { layout: pin.sens } : {}), ...(pin.tiltDeg !== undefined ? { tiltDeg: pin.tiltDeg } : {}) };
}

/** Bascule LATTICE → LIBRE : les panneaux posés gardent EXACTEMENT leur position (aucun
 *  re-snap, aucun recalcul) ; seule la règle qui les gouverne change. */
export function freeStateFromCenters(centers: readonly FreePanel[]): FreeLayoutState {
  return freeStateFrom(centers);
}

/** Lot 69 — les cellules occupées devenues panneaux libres : centre, face et, sur un pan à pose MIXTE, la pose de CHACUNE
 *  (la lattice ne la porte pas : elle se relit du plan, au même rang). */
export function panneauxDesCellules(plan: LayoutPlan, cellules: readonly { index: number; cx: number; cy: number; face?: 'E' | 'W' }[]) {
  const mixte = plan.grid.panelOrientation === 'mixed';
  return cellules.map((c) => {
    const orient = mixte ? plan.grid.panels[c.index]?.orient : undefined;
    return { cx: c.cx, cy: c.cy, ...(c.face ? { face: c.face } : {}), ...(orient ? { orient } : {}) };
  });
}

/** Lot 69 — relecture d'un document : la pose propre d'un panneau, si elle est lisible. */
export function orientLu(c: { orient?: unknown }): { orient?: 'portrait' | 'landscape' } {
  return c.orient === 'portrait' || c.orient === 'landscape' ? { orient: c.orient } : {};
}

/** Lot 69 — un sens choisi EXPLICITEMENT au sélecteur l'emporte sur les poses par panneau : elles sont retirées. */
export function auSensChoisi(etat: FreeLayoutState, sens: string | undefined): FreeLayoutState {
  return sens === 'portrait' || sens === 'landscape' ? { panels: etat.panels.map(({ orient: _orient, ...p }) => p) } : etat;
}

