// ACAL551 — silhouette du panneau (ou du lot) glissé, peinte à la position visée : rouge quand une
// contrainte DURE l'interdit, ambre quand seule une marge réglable (retrait, écart) est franchie.
// La cause reste écrite en toutes lettres dans la note (jamais la couleur seule). Aperçu de geste :
// rien n'est enregistré, rien ne bouge ; la silhouette disparaît au relâchement.
import {
  geomDe, panelCornersUV, toENU, toUV,
  type FreeCheck, type FreeGeom, type FreePanel, type FreeViolation,
} from '../../lib/freeLayout';
import { enuToLngLat } from './viewerOnly';
import { GOLD, OBSTACLE_RED } from './constants';
import type { LngLat } from '../../lib/roof';
import { borneMarge, margesCarte, type MargesCouvertes } from './zoneLibre'; // ACAL551 (reprise)
import { ID_INFO_BULLE_OMBRAGE } from './infoBulleOmbrage'; // E110-13

export type NatureSilhouette = 'dur' | 'relachable';
export type SilhouetteFeature = {
  type: 'Feature';
  properties: { nature: NatureSilhouette };
  geometry: { type: 'Polygon'; coordinates: number[][][] };
};

const SOURCE = 'rp9-glisse-silhouette';
const COUCHE = 'rp9-glisse-silhouette';
const ROUGE = OBSTACLE_RED; // comme les obstacles — jetons de l'atelier (`constants.ts`), aucune couleur en dur
const AMBRE = GOLD;

/** Libellé FR d'une contrainte violée — on NOMME ce qui bloque, jamais « impossible ». */
export function violationLabel(v: FreeViolation): string {
  switch (v) {
    case 'outline':
      return 'le panneau sortirait du toit';
    case 'overlap':
      return 'il chevaucherait un autre panneau';
    case 'obstacle':
      return 'il tomberait sur un obstacle (ou son dégagement)';
    case 'pan':
      return 'un autre pan occupe déjà cet endroit';
    case 'setback':
      return 'il passerait sous le retrait de rive que vous avez fixé';
    case 'gap':
      return 'il passerait sous l’écart entre panneaux que vous avez fixé';
    default:
      return 'placement invalide';
  }
}

export const cm = (m: number): string => `${Math.round(m * 100)} cm`;

/** Le texte des distances MESURÉES (rive / voisin) et de ce qui bloque. */
export function texteDeMesure(chk: FreeCheck): string {
  const edge = Number.isFinite(chk.edgeM) ? cm(chk.edgeM) : '—';
  const near = chk.panelM === null ? '—' : cm(chk.panelM);
  const verdict = chk.ok ? '' : ` — ${chk.violations.map(violationLabel).join(', ')}`;
  return `Rive : ${edge} · Voisin : ${near}${verdict}`;
}

// ACAL551 (relevé 06/12) — la cause du refus d'un glissé s'écrivait seulement dans la note du panneau d'édition, sous le pli
// (y ≈ 1592 pour une fenêtre de 900 px). Elle s'écrit aussi DANS la vue, près du curseur, bornée à la partie VISIBLE de la carte.
export type ZoneVisible = { x0: number; y0: number; x1: number; y1: number };

/** La partie de la carte (repère de la carte) qui tient réellement dans la fenêtre. */
export function zoneVisibleDe(
  rect: { left: number; top: number; width: number; height: number },
  fenetre: { w: number; h: number },
): ZoneVisible {
  return {
    x0: Math.max(0, -rect.left),
    y0: Math.max(0, -rect.top),
    x1: Math.min(rect.width, fenetre.w - rect.left),
    y1: Math.min(rect.height, fenetre.h - rect.top),
  };
}

/** ACAL551 (reprise) — la partie visible de la carte que les pièces flottantes (bandeau, rail, panneau de droite, barre du bas)
 *  ne couvrent PAS : les marges mesurées par l'hôte, bornées comme pour le cadrage du toit (`zoneLibre.ts::borneMarge`).
 *  Sans marges, ou si la zone libre disparaît, la zone visible. */
export function zoneLibreDe(
  rect: { left: number; top: number; width: number; height: number },
  fenetre: { w: number; h: number },
  marges?: MargesCouvertes,
): ZoneVisible {
  const visible = zoneVisibleDe(rect, fenetre);
  if (!marges) return visible;
  const libre = {
    x0: Math.max(visible.x0, borneMarge(marges.gauche, rect.width)),
    y0: Math.max(visible.y0, borneMarge(marges.haut, rect.height)),
    x1: Math.min(visible.x1, rect.width - borneMarge(marges.droite, rect.width)),
    y1: Math.min(visible.y1, rect.height - borneMarge(marges.bas, rect.height)),
  };
  return libre.x1 > libre.x0 && libre.y1 > libre.y0 ? libre : visible;
}

/** Le niveau de la bulle : au-dessus des pièces posées sur la carte (`.cal-coque-sur-carte` +10, `.cal-coque-statut` +11),
 *  sous les menus déroulants (≥ 1000) et les dialogues (1300). */
export const Z_CAUSE_GLISSE = 'calc(var(--z-base, 0) + 12)';

/** Coin haut-gauche de la bulle : à droite et sous le curseur ; retournée de l'autre côté quand la place manque ; toujours
 *  bornée à la zone (marge `marge`). Une bulle plus grande que la zone s'aligne sur son bord haut-gauche. */
export function placerBulleCause(
  curseur: { x: number; y: number },
  bulle: { w: number; h: number },
  zone: ZoneVisible,
  decalage = 16,
  marge = 8,
): { left: number; top: number } {
  let left = curseur.x + decalage;
  let top = curseur.y + decalage;
  if (left + bulle.w > zone.x1 - marge) left = curseur.x - decalage - bulle.w;
  if (top + bulle.h > zone.y1 - marge) top = curseur.y - decalage - bulle.h;
  return {
    left: Math.max(zone.x0 + marge, Math.min(left, zone.x1 - marge - bulle.w)),
    top: Math.max(zone.y0 + marge, Math.min(top, zone.y1 - marge - bulle.h)),
  };
}

const ID_CAUSE = 'rp9-glisse-cause';

/** E110-13 — vrai tant que la bulle qui dit la cause d'un refus est affichée dans la vue de CETTE carte. */
export function causeGlisseAffichee(map: unknown): boolean {
  const hote = (map as { getContainer?: () => HTMLElement | null } | null)?.getContainer?.();
  return !!hote?.querySelector(`#${ID_CAUSE}:not([hidden])`);
}

/** Écrit (`texte`) ou cache (`null`) la cause du refus dans la vue, près de `curseur` (repère de la carte). Ne plante jamais
 *  sur une carte sans conteneur. Aucune couleur en dur : les jetons de l'atelier (`rp9-*`) portent l'aspect. */
export function afficherCauseGlisse(map: unknown, texte: string | null, curseur?: { x: number; y: number }): void {
  const hote = (map as { getContainer?: () => HTMLElement | null } | null)?.getContainer?.();
  if (!hote || typeof document === 'undefined') return;
  let bulle = hote.querySelector<HTMLElement>(`#${ID_CAUSE}`);
  if (!texte || !curseur) {
    if (bulle) bulle.hidden = true;
    return;
  }
  if (!bulle) {
    bulle = document.createElement('div');
    bulle.id = ID_CAUSE;
    bulle.className = 'rp9-glisse-cause';
    bulle.setAttribute('role', 'status');
    bulle.setAttribute('aria-live', 'polite');
    // Jetons de l'hôte ERP (`--rp-*`) puis de la page publique (`--color-*`) : aucune couleur écrite en dur.
    bulle.style.cssText = 'position:absolute;pointer-events:none;max-width:22rem;padding:0.375rem 0.625rem;font-size:0.8125rem;line-height:1.25;border-radius:var(--cal-rayon-champ,0.5rem);border:1px solid var(--rp-brass-300,var(--color-brass-300));background:color-mix(in srgb,var(--rp-nuit-900,var(--color-nuit)) 92%,transparent);color:var(--rp-lune-soft,var(--color-lune))';
    bulle.style.zIndex = Z_CAUSE_GLISSE;
    hote.appendChild(bulle);
    // La carte démontée (`map.remove()` émet « remove ») : la bulle part avec elle, jamais orpheline dans la page.
    const posee = bulle;
    (map as { once?: (type: string, f: () => void) => unknown }).once?.('remove', () => posee.remove());
  }
  bulle.hidden = false;
  bulle.textContent = texte;
  // E110-13 — la bulle de survol d'un module (fixe, z-50) ne se pose jamais sur la cause, même quand aucun survol ne suit.
  const survol = document.getElementById(ID_INFO_BULLE_OMBRAGE);
  if (survol) survol.hidden = true;
  bulle.style.left = '0px';
  bulle.style.top = '0px';
  const rect = hote.getBoundingClientRect();
  // ACAL551 (reprise) — bornée à la zone LIBRE (mêmes marges mesurées que le cadrage du toit), plus seulement à la fenêtre.
  const zone = zoneLibreDe(rect, { w: window.innerWidth, h: window.innerHeight }, margesCarte(map));
  const taille = { w: bulle.offsetWidth || Math.min(352, texte.length * 7 + 20), h: bulle.offsetHeight || 44 };
  const { left, top } = placerBulleCause(curseur, taille, zone);
  bulle.style.left = `${Math.round(left)}px`;
  bulle.style.top = `${Math.round(top)}px`;
}

/** Contrainte dure ⇒ `dur` (rouge) ; seule une marge réglable franchie ⇒ `relachable` (ambre) ; valide ⇒ rien. */
export function natureSilhouette(check: FreeCheck | null | undefined): NatureSilhouette | null {
  if (!check || check.ok) return null;
  if (check.hard) return 'dur';
  return check.violations.some((v) => v === 'setback' || v === 'gap') ? 'relachable' : null;
}

/** Une silhouette par membre du lot : ses 4 coins (ENU → lng/lat), anneau fermé. */
export function silhouetteGeoJSON(
  coins: readonly (readonly [number, number][])[],
  origine: LngLat,
  nature: NatureSilhouette,
): SilhouetteFeature[] {
  return coins.map((c) => {
    const anneau = c.map(([x, y]) => enuToLngLat(x, y, [origine[0], origine[1]]));
    return { type: 'Feature', properties: { nature }, geometry: { type: 'Polygon', coordinates: [[...anneau, anneau[0]]] } };
  });
}

/** Les silhouettes du lot glissé à (dx, dy) : `null` si la position est valide ou si rien ne se dessine. */
export function silhouetteDuLot(
  g: FreeGeom,
  panels: readonly FreePanel[],
  membres: readonly { index: number; cx: number; cy: number }[],
  dx: number,
  dy: number,
  check: FreeCheck | null | undefined,
  origine: LngLat | null | undefined,
): SilhouetteFeature[] | null {
  const nature = natureSilhouette(check);
  if (!nature || !origine) return null;
  const coins = membres.map((m) => {
    const [cu, cv] = toUV(g, m.cx + dx, m.cy + dy);
    return panelCornersUV(geomDe(g, panels[m.index] ?? {}), cu, cv, panels[m.index]?.angleDeg ?? 0).map(([u, v]) => toENU(g, u, v));
  });
  return silhouetteGeoJSON(coins, origine, nature);
}

interface CarteSilhouette {
  getSource?: (id: string) => unknown;
  addSource?: (id: string, spec: unknown) => void;
  addLayer?: (spec: unknown) => void;
}

/** Peint (ou efface, `null`) les silhouettes : source et couche créées à la demande ; ne plante jamais
 *  sur une carte sans `getSource` ni sur un style pas encore chargé. */
export function peindreSilhouette(map: unknown, features: SilhouetteFeature[] | null): void {
  const carte = map as CarteSilhouette | null;
  if (!carte || typeof carte.getSource !== 'function') return;
  const data = { type: 'FeatureCollection', features: features ?? [] };
  try {
    const src = carte.getSource(SOURCE) as { setData?: (d: unknown) => void } | undefined;
    if (src?.setData) {
      src.setData(data);
      return;
    }
    if (!features || typeof carte.addSource !== 'function' || typeof carte.addLayer !== 'function') return;
    carte.addSource(SOURCE, { type: 'geojson', data });
    carte.addLayer({
      id: COUCHE,
      type: 'fill',
      source: SOURCE,
      paint: { 'fill-color': ['match', ['get', 'nature'], 'dur', ROUGE, AMBRE], 'fill-opacity': 0.45 },
    });
  } catch {
    // style pas chargé : l'aperçu est un confort, jamais une erreur visible
  }
}
