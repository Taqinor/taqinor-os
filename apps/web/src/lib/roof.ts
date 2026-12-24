/**
 * WB22 — LABO SEULEMENT, PAS le moteur public : layout panneau générique 550 W,
 * ne jamais brancher ce fichier sur une page cliente (le chemin public pave
 * avec le vrai panneau catalogue via estimatorBrainV2.ts).
 *
 * Géométrie pure de l'estimateur de toiture (preview privé).
 *
 * Le visiteur trace son toit sur une carte satellite ; ce module convertit ce
 * tracé (sommets lng/lat) en une estimation INDICATIVE : aire géodésique,
 * pavage à l'échelle de panneaux réels (1,7 × 1,0 m, retrait de rive ~0,4 m),
 * puissance crête, production de repli et fourchette d'économies.
 *
 * Aucune dépendance, aucun DOM, aucune carte → testé unitairement
 * (tests/roof.test.ts). Toute la colle carte/tracé/saisie vit dans
 * src/scripts/roof-tool.ts (chargé paresseusement, hors de tout autre bundle).
 *
 * JAMAIS un devis : une fourchette préliminaire. Le chiffrage précis reste
 * l'étude technique (et le lead garde sa propre bande ROI, inchangée).
 */

import {
  FALLBACK_SPECIFIC_YIELD_KWH_PER_KWC,
  FALLBACK_SPECIFIC_YIELD_PVGIS14,
} from './productionEngine';

/** Coordonnée GeoJSON : [longitude, latitude]. */
export type LngLat = [number, number];

// — Hypothèses panneau (standard du marché, modifiables ici uniquement) —
export const PANEL_LENGTH_M = 1.7; // grand côté (paysage : le long de l'axe est-ouest)
export const PANEL_WIDTH_M = 1.0; // petit côté
// WJ69 — DÉPRÉCIÉ, LABO SEULEMENT (2026-07). Ce panneau générique 550 Wc n'est
// PLUS l'hypothèse du parcours public : le moteur d'estimation client
// (billEstimate.ts → estimatorBrainV2.ts) pave avec le VRAI panneau catalogue
// (Canadian Solar TOPBiHiKu7, 720 W — PANEL2_WATT de roofPro2.ts, réexporté
// par estimatorBrainV2.ts). `PANEL_WATT`/`layoutPanels` (ci-dessous) ne sont
// consommés QUE par les scripts de labo `roof-tool.ts`/`roof-tool-3d.ts`
// (aucun call-site public) — laissés intacts pour ce labo, ne pas leur ajouter
// de nouveau call-site public.
export const PANEL_WATT = 550; // Wc par panneau
export const SETBACK_M = 0.4; // retrait de rive (sécurité incendie / maintenance)
export const PANEL_GAP_M = 0.02; // jeu entre panneaux

// — Hypothèses énergie (Maroc) —
/**
 * Productible de repli (base 14 % / base 20 %) : RÉEXPORT de la constante unique
 * de productionEngine.ts (ACAL271) = productible du devis (1651), plus de 1600
 * propre. Servi au visiteur quand PVGIS est injoignable.
 */
export const KWH_PER_KWC_YEAR_PVGIS14 = FALLBACK_SPECIFIC_YIELD_PVGIS14;
export const KWH_PER_KWC_YEAR = FALLBACK_SPECIFIC_YIELD_KWH_PER_KWC;
/**
 * @deprecated Tarif moyen PLAT — ne plus l'utiliser pour valoriser des kWh.
 * ORDRE FONDATEUR (18/08) : « I want the new price per kWh to be used so the
 * savings are real ». Un tarif moyen ignore le barème progressif/sélectif ONEE :
 * un client à 700 kWh/mois paie 1,5958 MAD/kWh, et son RÉSIDUEL après solaire
 * (280 kWh/mois) retombe à 1,1676 MAD/kWh. La valorisation réelle se fait
 * facture AVANT − facture APRÈS via `billMAD`/`annualSavingsMad`
 * (estimatorBrainV2.ts), utilisés par /api/roof-estimate. Constante conservée
 * pour ne pas casser d'appelant tiers ; aucun chemin public ne s'en sert.
 */
export const TARIFF_MAD_PER_KWH = 1.4;
// WC9 (2026-07-05) — le wording client (nos-solutions.astro, index.astro)
// affiche désormais « 50–100 % de la facture couverte — selon batteries et
// usage jour/nuit », plus large que la fourchette 60–90 % ci-dessous. Le
// plafond `annualSavingsBandMad` (cap sur la facture annuelle) porte déjà
// `high` jusqu'à 100 % de la facture pour une toiture surdimensionnée — donc
// la borne haute réelle affichée peut déjà atteindre 100 %. Changer ces deux
// constantes déplacerait aussi les MAD affichés par l'estimateur (bandes de
// gain sur /devis/mon-toit, hors périmètre HOME) et casserait
// `tests/roof.test.ts` (bande 60–90 % verrouillée) — laissé tel quel ici ;
// seul le libellé % public a été élargi. Le fondateur peut resserrer ce
// commentaire ↔ ces constantes dans une tâche estimateur dédiée si besoin.
const SELF_CONSUMPTION_LOW = 0.6; // fourchette 60–90 % de la valeur produite
const SELF_CONSUMPTION_HIGH = 0.9;

import { WGS84_RADIUS } from './geo';
import { SURFACE_TOIT_MAX_M2 } from './surfaceToitMax';
const DEG2RAD = Math.PI / 180;
const DEG2M = DEG2RAD * WGS84_RADIUS;

/**
 * Aire d'un polygone WGS84 en m² (formule sphérique standard, identique à
 * @turf/area). Sens d'enroulement indifférent (valeur absolue). < 3 sommets → 0.
 */
export function geodesicAreaM2(ring: LngLat[]): number {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lng1, lat1] = ring[i];
    const [lng2, lat2] = ring[(i + 1) % ring.length];
    total += (lng2 - lng1) * DEG2RAD * (2 + Math.sin(lat1 * DEG2RAD) + Math.sin(lat2 * DEG2RAD));
  }
  return Math.abs((total * WGS84_RADIUS * WGS84_RADIUS) / 2);
}

/**
 * Périmètre géodésique (m) d'un anneau lng/lat : somme des longueurs d'arête en
 * mètres locaux (mise à l'échelle cos(lat) sur la longitude, latitude moyenne par
 * arête). PUR. Sert à élargir honnêtement la borne « Σ empreintes ≤ utile » de
 * l'anneau de débord autorisé (W108 — dilatation de Minkowski). < 3 sommets → 0.
 */
export function geodesicPerimeterM(ring: LngLat[]): number {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lng1, lat1] = ring[i];
    const [lng2, lat2] = ring[(i + 1) % ring.length];
    const midLat = ((lat1 + lat2) / 2) * DEG2RAD;
    const de = (lng2 - lng1) * DEG2RAD * Math.cos(midLat) * WGS84_RADIUS;
    const dn = (lat2 - lat1) * DEG2RAD * WGS84_RADIUS;
    total += Math.hypot(de, dn);
  }
  return total;
}

/**
 * Libellé à afficher pour la « surface du toit » tracée : aire géodésique BRUTE
 * du tracé (la forme dessinée, obstacles non déduits — ils n'affectent que le
 * pavage), arrondie au m² entier, au format FR (séparateur d'espace, unité
 * après), préfixée « ~ » car c'est une estimation lue sur une image satellite.
 * Tracé vide/dégénéré (< 3 sommets, aire nulle) → null pour effacer le readout.
 * Tracé au-delà de `SURFACE_TOIT_MAX_M2` → `MESSAGE_TOIT_DEMESURE` (D-ACAL-232), jamais l'aire.
 */
export function roofAreaLabel(ring: LngLat[]): string | null {
  const area = geodesicAreaM2(ring);
  if (!(area > 0)) return null;
  if (surfaceToitRefusee(area)) return MESSAGE_TOIT_DEMESURE;
  return `~${new Intl.NumberFormat('fr-FR').format(Math.round(area))} m²`;
}

/**
 * ACAL1749 / D-ACAL-232 (fondateur, 06/12/2026) — LE seuil au-delà duquel un tracé de toit n'est
 * plus un toit : un très grand site, ordre de grandeur dix hectares (100 000 m²). Cas réel : un
 * document dont les sommets sont des MÈTRES lus comme des degrés affichait « ~742 741 138 324 m² ».
 * Un vrai toit (même un grand entrepôt) reste en dessous ; au-delà, l'écran refuse en clair au lieu
 * d'afficher un chiffre faux. Seuil unique de l'atelier. Lot 22 (reprise chaleur3) — sa source est
 * `lib/surfaceToitMax.ts` (module sans dépendance, lu aussi par la route serveur du lead) ; ré-exporté ici.
 */
export { SURFACE_TOIT_MAX_M2 };

/**
 * Reprise R68 (D-ACAL-232) — LA décision, seule : une aire de toit au-delà de `SURFACE_TOIT_MAX_M2`
 * est REFUSÉE (jamais affichée). L'étiquette « Surface : », le tableau par pan et le tableau du site
 * passent tous par elle ; le seuil ne se relit nulle part ailleurs. Lot 22 (reprise restes) — `areaM2` est l'aire
 * TRACÉE (projetée au sol, `geodesicAreaM2`) pour l'écran. Lot 22 (reprise chaleur3) — le champ du formulaire, lui,
 * juge la valeur qu'il ÉCRIRAIT (surface inclinée arrondie, `ecrireSurfaceDuToit`) : c'est elle que le serveur borne.
 * Lot 22 (reprise finale) — UNE règle, la MÊME valeur partout : l'aire est jugée ARRONDIE au m², celle que l'étiquette
 * affiche et que le champ écrit (le serveur garde `<= SURFACE_TOIT_MAX_M2`). Avant, un toit plat tracé entre 100 000 et
 * 100 000,5 m² était dit « refusé » à l'écran pendant que le champ écrivait 100000, gardé par le serveur.
 */
export function surfaceToitRefusee(areaM2: number): boolean {
  return Math.round(areaM2) > SURFACE_TOIT_MAX_M2;
}

/** Le seuil dit en hectares dans les messages (tiré de `SURFACE_TOIT_MAX_M2`, jamais retapé). */
const SEUIL_HA = SURFACE_TOIT_MAX_M2 / 10_000;

/** Le refus dans un tableau (cellule ou motif de ligne) : ce qui ne va pas, quoi corriger. */
export const MOTIF_SURFACE_REFUSEE = `surface refusée : le tracé dépasse ${SEUIL_HA} hectares, ses points ne sont pas des positions `
  + 'sur la carte — redessinez le contour du toit';
/** La cellule « m² » du tableau par pan (colonne étroite) ; le motif complet en infobulle. */
export const CELLULE_SURFACE_REFUSEE = `refusée (> ${SEUIL_HA} ha)`;
/** Ce que dit le total d'un groupe qui laisse de côté des surfaces refusées. */
export const motifSurfacesRefusees = (n: number): string =>
  `${n} surface${n > 1 ? 's refusées' : ' refusée'} (tracé de plus de ${SEUIL_HA} hectares)`;

/** Lot 22 (reprise c62ee427c) — le refus dit DANS le champ « Surface de toiture disponible » du formulaire (invite du
 *  champ laissé vide) : court, pour tenir dans le champ ; le motif complet en infobulle (`MOTIF_SURFACE_REFUSEE`). */
export const INVITE_CHAMP_SURFACE_REFUSEE = `Tracé de plus de ${SEUIL_HA} ha : redessinez le toit ou saisissez la surface`;
/** Lot 22 (reprise finale) — l'invite du champ quand le TRACÉ passe (moins de 10 ha) mais que la surface du toit, pente
 *  comprise, dépasse la borne : « Tracé de plus de 10 ha » y serait faux. */
export const INVITE_CHAMP_SURFACE_INCLINEE_REFUSEE =
  `Surface de toit de plus de ${SEUIL_HA} ha avec la pente : redessinez le toit ou saisissez la surface`;
/** Lot 22 (reprise chaleur3) — l'infobulle du champ quand le TRACÉ passe mais que la surface INCLINÉE (pente comptée)
 *  dépasse la borne : le tracé est un vrai toit, seule sa surface dépasse ce que le formulaire peut transmettre. */
export const MOTIF_SURFACE_INCLINEE_REFUSEE = `Surface refusée : une fois la pente du toit comptée, elle dépasse ${SEUIL_HA} hectares, `
  + 'ce que le formulaire ne peut pas transmettre — redessinez le toit ou saisissez la surface.';

/** Le refus affiché à la place de la surface (après « Surface : ») : ce qui ne va pas, quoi corriger. */
export const MESSAGE_TOIT_DEMESURE =
  `refusée — le tracé dépasse ${SEUIL_HA} hectares : ses points ne sont pas des positions sur la carte. `
  + 'Redessinez le contour du toit (« Effacer », puis tracez-le sur la carte).';

/**
 * Vrai si deux segments [p1,p2] et [p3,p4] (coordonnées planes) se croisent
 * franchement (intersection PROPRE : on ignore le simple contact par une
 * extrémité partagée, ce qui rend les arêtes adjacentes d'un anneau non
 * croisantes). Test d'orientation standard par produits vectoriels.
 */
function segmentsProperlyIntersect(
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  p4: [number, number],
): boolean {
  const cross = (a: [number, number], b: [number, number], c: [number, number]): number =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  // Croisement PROPRE : les deux extrémités de chaque segment tombent de part et
  // d'autre de l'autre droite (signes strictement opposés). Les cas colinéaires /
  // contacts par extrémité (un d == 0) sont volontairement traités comme « non
  // croisants » : une arête qui ne fait que toucher un sommet voisin reste simple.
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

/**
 * Vrai si l'anneau (sommets lng/lat, traité comme FERMÉ : la dernière arête relie
 * le dernier sommet au premier) est un polygone SIMPLE — aucune paire d'arêtes
 * NON adjacentes ne se croise (pas de « nœud papillon »). < 3 sommets ⇒ true
 * (rien à croiser). Pur, sans DOM ni carte → testé (tests/roof.test.ts).
 *
 * Indispensable car geodesicAreaM2 sur un anneau croisé renvoie une aire FAUSSE
 * (la shoelace sphérique s'annule sur les lobes opposés) et le pavage remplirait
 * une forme aberrante.
 */
export function isSimplePolygon(ring: LngLat[]): boolean {
  if (!Array.isArray(ring) || ring.length < 4) return true;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a1 = ring[i];
    const a2 = ring[(i + 1) % n];
    // On compare l'arête i aux arêtes j > i+1 qui ne partagent pas de sommet avec
    // elle. Le `!(i === 0 && j === n - 1)` exclut la paire première/dernière arête,
    // adjacentes une fois l'anneau fermé.
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const b1 = ring[j];
      const b2 = ring[(j + 1) % n];
      if (segmentsProperlyIntersect(a1, a2, b1, b2)) return false;
    }
  }
  return true;
}

/** Boîte englobante (lng/lat) d'un anneau : [minLng, minLat, maxLng, maxLat]. */
export function ringBBox(ring: LngLat[]): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLng, minLat, maxLng, maxLat];
}

// W120 — bornes de zoom « atterrissage » d'un contour hydraté (lead/devis) sans
// recherche d'adresse préalable pour zoomer (voir roof-tool-pro11.ts,
// applyHydration/applyDevisHydration). FIT_ZOOM_MAX = le niveau « toit » déjà utilisé
// partout ailleurs (pin client, adresse, géolocalisation → zoom 19) : un petit contour
// ne zoome jamais plus près que ça. FIT_ZOOM_MIN borne le repli inverse (grand site) :
// jamais la vue Maroc entière du bug d'origine (zoom ~5).
export const FIT_ZOOM_MIN = 15;
const FIT_ZOOM_MAX = 19;
// Fenêtre utile assumée (px) pour cadrer le contour. Le conteneur RÉEL n'est pas fiable
// à l'hydratation (React peut ne pas avoir donné sa taille finale — W113), donc on vise
// une largeur/hauteur utile raisonnable plutôt que de lire le canvas.
const FIT_VIEWPORT_PX = 600;
const FIT_PADDING_PX = 60;

/**
 * Zoom (échelle « slippy map » standard, tuiles 256 px) qui montre l'anneau ENTIER avec
 * une marge confortable, à sa latitude moyenne. PUR (aucun DOM/carte) — sert à
 * l'hydratation (lead/devis) pour ne JAMAIS ouvrir la vue au zoom du boot (Maroc entier,
 * W120) : voir roof-tool-pro11.ts. Anneau vide/dégénéré (aire ~nulle) → FIT_ZOOM_MAX (le
 * niveau « toit » déjà utilisé pour un pin seul).
 */
export function zoomToFitRing(ring: LngLat[]): number {
  if (!Array.isArray(ring) || ring.length === 0) return FIT_ZOOM_MAX;
  const [minLng, minLat, maxLng, maxLat] = ringBBox(ring);
  const midLat = (minLat + maxLat) / 2;
  const spanLngM = Math.max(maxLng - minLng, 0) * DEG2M * Math.cos(midLat * DEG2RAD);
  const spanLatM = Math.max(maxLat - minLat, 0) * DEG2M;
  const spanM = Math.max(spanLngM, spanLatM, 1); // jamais 0 (contour dégénéré) → log fini
  const usablePx = FIT_VIEWPORT_PX - 2 * FIT_PADDING_PX;
  const metersPerPixel = spanM / usablePx;
  // Référence Web Mercator standard (tuiles 256 px) : mètres/pixel à zoom z, latitude φ.
  const zoom = Math.log2((156543.03392 * Math.cos(midLat * DEG2RAD)) / metersPerPixel);
  return Math.min(FIT_ZOOM_MAX, Math.max(FIT_ZOOM_MIN, zoom));
}

/** Cadrage d'un ensemble de pans dans une carte de `largeurPx` × `hauteurPx`. */
export interface OptionsCadrage {
  /** Part de la PLUS PETITE dimension de la carte occupée par la plus grande dimension du toit. */
  part?: number;
  /** Zoom maximal. Défaut = FIT_ZOOM_MAX (19), le plafond d'aujourd'hui ; l'atelier ERP le relève. */
  zoomMax?: number;
  /** ACAL2068 — chaque axe du toit prend `part` de SON axe de la zone (la fermeture de l'atelier) au lieu de la plus grande
   *  dimension du toit contre la plus petite de la zone : un toit de 9 × 7 m dans une zone de 948 × 489 px remplit la largeur. */
  parAxe?: boolean;
}

/**
 * Centre et zoom (échelle MapLibre, tuiles 512 px) qui montrent TOUS les anneaux, leur plus
 * grande dimension occupant `part` de la plus petite dimension de la carte. PUR. `null` sans
 * anneau d'au moins 3 sommets ou sans taille de carte (rien à cadrer, jamais une valeur inventée).
 */
export function cadrageAnneaux(
  anneaux: readonly LngLat[][],
  largeurPx: number,
  hauteurPx: number,
  { part = 0.42, zoomMax = FIT_ZOOM_MAX, parAxe = false }: OptionsCadrage = {},
): { center: LngLat; zoom: number } | null {
  const points = anneaux.filter((a) => Array.isArray(a) && a.length >= 3).flat();
  const cotePx = Math.min(largeurPx, hauteurPx);
  if (points.length === 0 || !(cotePx > 0)) return null;
  const [minLng, minLat, maxLng, maxLat] = ringBBox(points);
  const midLat = (minLat + maxLat) / 2;
  const cosLat = Math.cos(midLat * DEG2RAD);
  const spanX = (maxLng - minLng) * DEG2M * cosLat;
  const spanY = (maxLat - minLat) * DEG2M;
  const spanM = Math.max(spanX, spanY, 1);
  // Pixels de zone par mètre de toit : la plus petite dimension de la zone contre la plus grande du toit, ou axe par axe.
  const pxParMetre = parAxe ? Math.min(largeurPx / Math.max(spanX, 1), hauteurPx / Math.max(spanY, 1)) : cotePx / spanM;
  // MapLibre : mètres/pixel à zoom z = 2πR·cos φ / (512 · 2^z).
  const zoom = Math.log2((2 * Math.PI * WGS84_RADIUS * cosLat * part * pxParMetre) / 512);
  return {
    center: [(minLng + maxLng) / 2, midLat],
    zoom: Math.min(Math.max(zoomMax, FIT_ZOOM_MIN), Math.max(FIT_ZOOM_MIN, zoom)),
  };
}

/**
 * Coordonnée de texture (u, v) ∈ [0,1] d'un point lng/lat dans une image satellite
 * couvrant EXACTEMENT la bbox [minLng,minLat,maxLng,maxLat]. u suit la longitude
 * (ouest→est), v suit la latitude (sud→nord). Avec une THREE.Texture (flipY par
 * défaut), la première ligne de l'image (nord = maxLat) tombe à v=1 : l'image se
 * pose donc géographiquement alignée sur le toit (un climatiseur visible reste
 * sous l'emplacement où l'utilisateur posera sa boîte d'obstacle). */
export function lngLatToUV(lng: number, lat: number, bbox: [number, number, number, number]): [number, number] {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const u = (lng - minLng) / Math.max(1e-12, maxLng - minLng);
  const v = (lat - minLat) / Math.max(1e-12, maxLat - minLat);
  return [u, v];
}

/** Appartenance par lancer de rayon (anneau en coordonnées planes quelconques). */
export function pointInPolygon(pt: [number, number], ring: [number, number][]): boolean {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Distance d'un point au segment [a,b] (coordonnées planes). */
export function distToSegment(p: [number, number], a: [number, number], b: [number, number]): number {
  const [px, py] = p;
  const [ax, ay] = a;
  const [bx, by] = b;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/** Distance minimale d'un point à la frontière du polygone (toutes les arêtes). */
export function distToBoundary(p: [number, number], ring: [number, number][]): number {
  let min = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    min = Math.min(min, distToSegment(p, ring[j], ring[i]));
  }
  return min;
}

/** Orientation FR → azimut PVGIS (« aspect » : 0=Sud, -90=Est, 90=Ouest, 180=Nord). */
export function orientationToAspect(orientation: string): number {
  switch (orientation) {
    case 'sud-est':
      return -45;
    case 'sud-ouest':
      return 45;
    case 'est':
      return -90;
    case 'ouest':
      return 90;
    case 'nord':
      return 180;
    case 'sud':
    case 'inconnu':
    default:
      return 0; // hypothèse Sud (meilleur cas) quand l'orientation est inconnue
  }
}

/** Puissance crête (kWc) depuis le nombre de panneaux. */
export function kwcFromPanelCount(count: number, watt = PANEL_WATT): number {
  return (count * watt) / 1000;
}

/** Production annuelle de repli (kWh) quand PVGIS est injoignable. */
export function fallbackAnnualKwh(kwc: number, yieldPerKwc = KWH_PER_KWC_YEAR): number {
  return kwc * yieldPerKwc;
}

export interface SavingsBandOptions {
  /**
   * Facture annuelle estimée (MAD) — PLAFOND de l'économie modélisée. On ne
   * peut pas économiser plus que ce que l'on dépense réellement : sans ce
   * plafond, une petite toiture produisant plus que sa consommation affiche
   * une « économie » > facture, ce qui surévalue le ROI (ERR113). Omis ⇒ pas
   * de plafond (compatibilité ascendante : appel à un seul argument inchangé).
   */
  annualBillMad?: number;
}

/**
 * Fourchette d'économies annuelles (MAD) : 60–90 % de la valeur produite,
 * PLAFONNÉE à la facture annuelle estimée si elle est fournie (ERR113) — ce
 * plafond permet déjà à `high` d'atteindre 100 % de la facture (WC9 : le
 * wording public dit « 50–100 % », selon batteries/usage jour-nuit). Le
 * plafond garde l'estimation plausible : l'autoconsommation ne peut pas
 * dépasser la dépense réelle. La borne basse est plafonnée au plafond aussi
 * (jamais low > high), donc une toiture surdimensionnée affiche au plus
 * « 100 % de la facture » des deux côtés.
 */
export function annualSavingsBandMad(
  annualKwh: number,
  opts: SavingsBandOptions = {},
): { low: number; high: number } {
  const value = annualKwh * TARIFF_MAD_PER_KWH;
  let low = value * SELF_CONSUMPTION_LOW;
  let high = value * SELF_CONSUMPTION_HIGH;
  const cap = opts.annualBillMad;
  if (typeof cap === 'number' && Number.isFinite(cap) && cap >= 0) {
    low = Math.min(low, cap);
    high = Math.min(high, cap);
  }
  return { low, high };
}

export interface PanelLayoutOptions {
  /** Orientation du panneau dans le pavage. Paysage par défaut (grand côté E-O). */
  landscape?: boolean;
  wattPerPanel?: number;
}

export interface PanelLayout {
  /** Chaque panneau : anneau fermé à 5 sommets (lng/lat) prêt pour GeoJSON. */
  panels: LngLat[][];
  count: number;
  kwc: number;
  /** Aire géodésique du tracé (m²). */
  areaM2: number;
}

const MAX_GRID_CELLS = 200000; // garde-fou anti-pavage pathologique

/**
 * Pave le tracé d'une grille de panneaux à l'échelle, alignée nord-sud/est-ouest,
 * en retrait de la rive. Un panneau n'est retenu que si ses 4 coins sont à
 * l'intérieur du tracé ET à au moins SETBACK_M de la frontière — vrai retrait
 * sur n'importe quelle forme de toit, pas seulement les rectangles.
 */
export function layoutPanels(ring: LngLat[], opts: PanelLayoutOptions = {}): PanelLayout {
  const areaM2 = geodesicAreaM2(ring);
  const empty: PanelLayout = { panels: [], count: 0, kwc: 0, areaM2 };
  if (!Array.isArray(ring) || ring.length < 3) return empty;

  const watt = opts.wattPerPanel ?? PANEL_WATT;
  const landscape = opts.landscape ?? true;
  const panelW = landscape ? PANEL_LENGTH_M : PANEL_WIDTH_M; // le long de x (est-ouest)
  const panelH = landscape ? PANEL_WIDTH_M : PANEL_LENGTH_M; // le long de y (nord-sud)
  const cellW = panelW + PANEL_GAP_M;
  const cellH = panelH + PANEL_GAP_M;

  // Projection equirectangulaire locale (origine = premier sommet).
  const lng0 = ring[0][0];
  const lat0 = ring[0][1];
  const cosLat = Math.cos(lat0 * DEG2RAD);
  const toXY = ([lng, lat]: LngLat): [number, number] => [
    (lng - lng0) * DEG2M * cosLat,
    (lat - lat0) * DEG2M,
  ];
  const toLngLat = ([x, y]: [number, number]): LngLat => [
    lng0 + x / (DEG2M * cosLat),
    lat0 + y / DEG2M,
  ];

  const ringXY = ring.map(toXY);
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [x, y] of ringXY) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }

  const cols = Math.floor((maxX - minX) / cellW);
  const rows = Math.floor((maxY - minY) / cellH);
  if (cols <= 0 || rows <= 0 || (cols + 1) * (rows + 1) > MAX_GRID_CELLS) {
    if ((cols + 1) * (rows + 1) > MAX_GRID_CELLS) return empty; // garde-fou
    return empty;
  }

  const accepted = (corners: [number, number][]): boolean =>
    corners.every((c) => pointInPolygon(c, ringXY) && distToBoundary(c, ringXY) >= SETBACK_M);

  const panels: LngLat[][] = [];
  for (let r = 0; r < rows; r++) {
    const y0 = minY + r * cellH;
    const y1 = y0 + panelH;
    for (let c = 0; c < cols; c++) {
      const x0 = minX + c * cellW;
      const x1 = x0 + panelW;
      const corners: [number, number][] = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ];
      if (!accepted(corners)) continue;
      const rringXY: [number, number][] = [...corners, corners[0]];
      panels.push(rringXY.map(toLngLat));
    }
  }

  return {
    panels,
    count: panels.length,
    kwc: kwcFromPanelCount(panels.length, watt),
    areaM2,
  };
}
export { metresParDegre } from './geo';
