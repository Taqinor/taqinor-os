/**
 * Tracé du contour + recherche d'adresse (géocodage) du builder pro-11. Extrait
 * de roof-tool-pro11.ts (split modulaire 2026-06-20) — comportement INCHANGÉ.
 *
 * Contient : `redrawTrace`/`addVertex` (placement des sommets avec le garde W76
 * d'auto-intersection), et `geocode` (recherche d'adresse MapTiler) avec le
 * garde anti-course W75 INTACT (jeton `geoToken` + `AbortController` + débounce
 * ~300 ms de la soumission). La construction de la carte, le boot `map.on('load')`
 * (qui ajoute la couche WebGL de la scène 3D) et l'orchestration `close()` restent
 * dans l'entrée car ils sont indissociables de la scène 3D / du pipeline de calcul.
 */
import * as maplibregl from 'maplibre-gl';
import type { LngLat } from '../../lib/roof';
import { refusCoin } from './traceValide';
import {
  availableOptionalLayers, FOND_SANS_IMAGERIE_CLAIR, FOND_SANS_IMAGERIE_SOMBRE, getOptionalLayer, imageryDisclosure, optionalLayerSourceSpec, resolveImageryProvider,
} from '../../lib/roofConfig';
import { $ } from './dom';
import { consigneFermeture, consigneOuverture } from './etatVide';
import {
  coordonneesNues, lireCoordonneesCollees, libelleCoordonnees, libelleEchange, proposerEchange,
  type CoordonneesCollees,
} from './coordonneesCollees'; // ACAL506 / ACAL507
import { type Ctx } from './context';
import { signalerPansSuperposes } from './panneauxEnDouble'; // P102-01
import { aimanterAuxZones, contraindreAngle, metresParPixel, pointDepuisCap, PAS_ANGLE_DEG } from './snap';
import {
  calagePourDocument,
  coucheAvantPourFond,
  deplacerCalage,
  lireUnderlay,
  peintureFondSelonTheme,
  placementDuFond,
  specCoucheFond,
  specSourceFond,
  tournerCalage,
  UNDERLAY_PHOTO_LAYER_ID,
  UNDERLAY_PLAN_LAYER_ID,
  type CalageDeuxPoints,
  type ChampCalage,
  type DocumentUnderlay,
  type RessourceFond,
} from './underlay';
import {
  aideClavier,
  aideGestesSouris,
  createClavier,
  deplacerCurseur,
  pasCurseurM,
  type Clavier,
  type GestesAtelier,
  type LigneAide,
  type ModeClavier,
  type VerdictGeste,
} from './clavier';
import { DEG2M, DEG2RAD, VERTEX_GRAB_PX } from './constants';
import { monterAtelierPose } from './poseSurfaces'; // CALX123
import { suivreAlt } from './altTracker';
import { activerSuiviSite, localiserSite, localiserSiTraceVisible, etatSite } from './provenanceEpingle'; // T4-U4-013
import { dateImageCapturee, lireImageCapture, noterSaisieRefusee, poserImageCapture } from './imageCapture'; // ACAL509
import { atelierEnLectureSeule } from './lectureSeule';
import { compte } from './accord';

/**
 * WJ41 — libellés/messages de statut de la carte/géocodeur, tous LOCALISABLES.
 * Définis ici (module feuille, sans dépendance vers captureBoot.ts — évite un
 * import circulaire) et réexportés par captureBoot.ts qui les consomme aussi.
 * Le boot complet (non-capture) reste inchangé : `opts.strings` est optionnel
 * et absent → replis FR ci-dessous (CAPTURE_STRINGS_FR), comportement identique
 * à avant WJ41 pour la page FR.
 */
export interface CaptureStrings {
  searchAddressThenPin: string;
  pinPlaced: string;
  outlineTraced: string;
  traceOutline: string;
  outlineCrosses: string;
  pointWouldCross: string;
  doubleClickToClose: string;
  cornerPlaced: (n: number) => string;
  lastPointUndone: (n: number) => string;
  /** Message initial du builder COMPLET (non-capture) : « cliquez les coins…
   *  double-cliquez pour fermer et lancer le calcul » (distinct du message
   *  capture-only `searchAddressThenPin`). */
  clickCornersToClose: string;
  searchingAddress: string;
  addressNotFound: string;
  chooseFromList: string;
  searchUnavailable: string;
}

/** Replis FR — texte OCTET POUR OCTET identique au comportement pré-WJ41. */
export const CAPTURE_STRINGS_FR: CaptureStrings = {
  searchAddressThenPin: 'Cherchez votre adresse, puis posez un repère sur votre toit.',
  pinPlaced: 'Repère posé. Vous pouvez l’ajuster, ou tracer le contour (facultatif), puis remplir vos coordonnées.',
  outlineTraced: 'Contour tracé. Remplissez vos coordonnées ci-dessous, puis envoyez.',
  traceOutline: 'Tracez le contour de votre toit. Double-cliquez pour fermer (facultatif).',
  outlineCrosses: 'Votre tracé se croise — corrigez-le (« Effacer ») avant de fermer.',
  pointWouldCross: 'Ce point croiserait votre tracé — placez-le ailleurs pour garder un contour simple.',
  doubleClickToClose: 'Double-cliquez (ou « Terminer ») pour fermer le toit et lancer le calcul.',
  cornerPlaced: (n) => `Coin ${n} placé — continuez à tracer le contour.`,
  lastPointUndone: (n) => `Dernier point annulé — ${compte(n, 'coin restant')}. Continuez le tracé.`,
  clickCornersToClose: 'Cliquez les coins de votre toit. Double-cliquez pour fermer et lancer le calcul.',
  searchingAddress: 'Recherche de l’adresse…',
  addressNotFound: 'Adresse introuvable. Précisez la ville ou déplacez la carte à la main.',
  chooseFromList: 'Choisissez votre adresse dans la liste, puis indiquez les coins de votre toit.',
  searchUnavailable: 'Recherche indisponible. Déplacez la carte à la main pour trouver votre toit.',
};


// ————————————————————————————————————————————————————————————————————————
// CAL49 — GÉOCODAGE DANS LE PAYS DU PROJET
//
// Les deux appels MapTiler forçaient `&country=ma` : une adresse française était
// mécaniquement introuvable. Le pays vient désormais du contexte (CAL47, section
// `imagerie` des réglages société) ; `ma` reste le REPLI quand le contexte est muet,
// donc le comportement marocain d'aujourd'hui est byte-identique. Le pays filtré est
// affiché à côté du champ de recherche, pour qu'un « adresse introuvable » soit
// compréhensible. Les gardes anti-course W75 (jeton + AbortController) sont intacts.
// ————————————————————————————————————————————————————————————————————————

/** Rejeu 33 — la liste d'adresses, un toit étant déjà tracé : ses coins ne sont pas redemandés. */
export const CHOISIR_SANS_COINS = 'Choisissez l’adresse dans la liste — votre toit dessiné ne bougera pas.';
/** Pays de géocodage par DÉFAUT, historique du builder (contexte muet). */
/** Lot 69 — « Localiser » sur un champ vide : la ligne d'état dit quoi faire (jamais un clic muet). */
export const ADRESSE_VIDE = 'Saisissez l’adresse du toit ou collez un lien Google Maps, puis « Localiser ».';
export const GEOCODE_DEFAULT_COUNTRY = 'ma';

/** Code pays ISO 3166-1 alpha-2 normalisé (minuscules), ou le repli `ma`. */
export function geocodeCountry(pays?: string | null): string {
  const c = (pays ?? '').trim().toLowerCase();
  return /^[a-z]{2}$/.test(c) ? c : GEOCODE_DEFAULT_COUNTRY;
}

/** URL de RECHERCHE d'adresse MapTiler, bornée au pays du projet. */
export function geocodeSearchUrl(query: string, key: string, pays?: string | null): string {
  return (
    `https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json` +
    `?key=${encodeURIComponent(key)}&country=${geocodeCountry(pays)}&limit=5&language=fr`
  );
}

/** URL de géocodage INVERSE MapTiler, bornée au même pays. */
export function geocodeReverseUrl(lng: number, lat: number, key: string, pays?: string | null): string {
  return (
    `https://api.maptiler.com/geocoding/${encodeURIComponent(lng)},${encodeURIComponent(lat)}.json` +
    `?key=${encodeURIComponent(key)}&language=fr&country=${geocodeCountry(pays)}`
  );
}

/** ACAL507 — le géocodage inverse rend-il un lieu dans le pays du projet ? `true` / `false`,
 *  ou `null` (réseau en échec, coordonnées hors bornes) : jamais une réponse inventée.
 *  Même URL que `reverseGeocode`, SANS son jeton partagé (deux appels de front). */
export async function lieuDansLePays(
  lng: number, lat: number, key: string, pays: string | null | undefined, signal?: AbortSignal,
): Promise<boolean | null> {
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  try {
    const res = await fetch(geocodeReverseUrl(lng, lat, key, pays), { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { features?: unknown[] };
    return (data.features ?? []).length > 0; // la requête est bornée au pays (`country=`)
  } catch {
    return null;
  }
}

/** Mention affichée à côté du champ de recherche : « Recherche limitée au pays : FR ». */
export function geocodeCountryNote(pays?: string | null): string {
  return `Recherche limitée au pays : ${geocodeCountry(pays).toUpperCase()}`;
}


// ————————————————————————————————————————————————————————————————————————
// CAL103 — CALQUES EXPLICITES, ORDRE DE SUPERPOSITION DÉTERMINÉ
//
// Les couches s'allumaient par des bascules dispersées et l'ordre de rendu n'était
// que l'ordre d'ajout. `ORDRE_RENDU_CALQUES` fige la superposition, du FOND vers le
// DESSUS, et `MAPLIBRE_LAYERS_PAR_CALQUE` dit quelles couches MapLibre chaque calque
// pilote. Un calque dont aucune couche n'existe sur la carte est un no-op silencieux
// (mode capture, aperçu…), jamais une exception.
//
// Le panneau d'écran (`features/calepinage/PanneauCalques.jsx`) est la SEULE source
// d'intention ; ici on ne fait qu'appliquer. Les bascules historiques (tracé client,
// photo calée, carte d'accès solaire) continuent de fonctionner : elles pilotent les
// mêmes couches par leurs propres chemins.
// ————————————————————————————————————————————————————————————————————————

/** Identifiants de calques, DU FOND VERS LE DESSUS. Ordre = contrat, testé. */
export const ORDRE_RENDU_CALQUES: readonly string[] = [
  'imagerie',
  'cadastre',
  'photo',
  'plan',
  'trace_client',
  'obstacles',
  'zones',
  'panneaux',
  'ombres',
  'mesures',
];

/** Couches MapLibre pilotées par chaque calque. Les calques rendus hors MapLibre
 *  (panneaux et ombres vivent dans la couche WebGL de la scène 3D) n'en listent
 *  aucune : l'hôte les pilote par la scène, pas par la carte. */
export const MAPLIBRE_LAYERS_PAR_CALQUE: Readonly<Record<string, readonly string[]>> = {
  imagerie: [],
  cadastre: ['rp9-opt-cadastre'],
  // CALX107 — les deux calques de FOND pilotent enfin de vraies couches MapLibre : la
  // photo de site calée à quatre coins (CAL53) et le plan importé calé à deux points
  // (CALX86/CALX108). Tant qu'aucun fond n'est posé, la couche n'existe pas sur la carte
  // et `setLayerState` reste le no-op silencieux d'aujourd'hui.
  photo: [UNDERLAY_PHOTO_LAYER_ID],
  plan: [UNDERLAY_PLAN_LAYER_ID],
  trace_client: ['rp9-ref-contour-fill', 'rp9-ref-contour-line'],
  obstacles: ['rp9-obs', 'rp9-obs-outline', 'rp9-obs-label', 'rp9-obs-degagement'],
  zones: ['rp9-zones', 'rp9-zones-outline', 'rp9-zones-label'],
  panneaux: [],
  ombres: [],
  mesures: ['rp9-mesure-line', 'rp9-mesure-label'],
};

/** Propriété d'opacité MapLibre selon le type de couche — `fill-opacity` sur un
 *  remplissage, `line-opacity` sur une ligne, etc. `null` = pas d'opacité pilotable. */
export function opacityPropFor(
  type: string | undefined,
): 'fill-opacity' | 'line-opacity' | 'text-opacity' | 'raster-opacity' | 'circle-opacity' | null {
  switch (type) {
    case 'fill':
      return 'fill-opacity';
    case 'line':
      return 'line-opacity';
    case 'symbol':
      return 'text-opacity';
    case 'raster':
      return 'raster-opacity';
    case 'circle':
      return 'circle-opacity';
    default:
      return null;
  }
}

// ————————————————————————————————————————————————————————————————————————
// CALX90 — SAISIE CLAVIER DE LA LONGUEUR ET DE L'ANGLE DU SEGMENT EN COURS
//
// Aucune entrée clavier ne posait ni ne cotait un sommet : `addVertex` n'était appelé que
// depuis le clic/tap de la carte, et la mesure n'existait qu'APRÈS coup (`mesureUi.ts`).
// Parité HelioScope (dimensions exactes tapées au clavier sur un Field Segment).
//
// RÈGLE DURE : les DEUX valeurs sont saisies, jamais l'une supposée à partir de l'autre.
// Un champ vide REFUSE la pose en NOMMANT le champ fautif (règle fondateur : l'erreur
// désigne le champ, jamais un « non enregistré » générique).
// ————————————————————————————————————————————————————————————————————————

/** Champ d'une saisie de segment — celui que l'erreur doit désigner. */
export type ChampSegment = 'longueur' | 'angle';

export type SaisieSegment =
  | { ok: true; distanceM: number; capDeg: number }
  | { ok: false; champ: ChampSegment; motif: string };

/** Nombre à la française (virgule décimale, espaces insécables tolérés). */
function nombreSaisi(s: string | null | undefined): number {
  return Number.parseFloat((s ?? '').replace(/\s/g, '').replace(',', '.'));
}

/**
 * CALX90 — lit le couple « longueur (m) / angle (° depuis le nord) ». Ne pose RIEN tant que
 * les deux ne sont pas saisis et valides : jamais un angle supposé, jamais une longueur de
 * repli. Le refus nomme le champ fautif ET donne le motif en clair.
 */
export function lireSaisieSegment(longueurBrute: string, angleBrut: string): SaisieSegment {
  if (!(longueurBrute ?? '').trim()) {
    return { ok: false, champ: 'longueur', motif: 'Longueur manquante — saisissez la longueur du côté, en mètres.' };
  }
  const distanceM = nombreSaisi(longueurBrute);
  if (!Number.isFinite(distanceM) || distanceM <= 0) {
    return { ok: false, champ: 'longueur', motif: 'Longueur invalide — saisissez un nombre de mètres supérieur à 0.' };
  }
  if (!(angleBrut ?? '').trim()) {
    return { ok: false, champ: 'angle', motif: 'Angle manquant — saisissez le cap du côté en degrés (0 = nord, 90 = est).' };
  }
  const capDeg = nombreSaisi(angleBrut);
  if (!Number.isFinite(capDeg)) {
    return { ok: false, champ: 'angle', motif: 'Angle invalide — saisissez un cap en degrés (0 = nord, 90 = est).' };
  }
  return { ok: true, distanceM, capDeg };
}

// ————————————————————————————————————————————————————————————————————————
// CALX117 — GRILLE MÉTRIQUE DE REPÈRE AU PAS SAISI
//
// La seule « grille » du module était le pas du pavage servant à caler un glissé
// (`layoutEditor.ts`) : rien n'affichait de trame métrique sur la carte pour aider au tracé.
// Parité PV*SOL (section de carte à l'échelle vraie, qui restitue les distances réelles).
//
// LA GRILLE EST PUREMENT VISUELLE : elle n'entre dans AUCUN calcul. Elle ne touche ni
// `ctx.vertices`, ni les obstacles, ni le pavage — c'est une couche de lignes de plus sur
// la carte, et son identifiant `rp9-grille` n'appartient à aucun calque de
// `ORDRE_RENDU_CALQUES` (donc `setLayerState` ne peut pas la mêler à une entrée de calcul).
// ————————————————————————————————————————————————————————————————————————

/** Identifiant de la source ET de la couche MapLibre de la grille. */
export const GRILLE_LAYER_ID = 'rp9-grille';

/**
 * Nombre MAXIMAL de lignes dessinées. CONVENTION DE RENDU (pas un seuil métier) : au-delà,
 * une trame est illisible à l'œil et coûteuse à peindre — on n'en dessine alors AUCUNE et on
 * le dit, plutôt que d'afficher une bouillie.
 */
export const MAX_LIGNES_GRILLE = 400;

export interface OptionsGrille {
  /** Point autour duquel la trame est bâtie (centroïde du tracé, ou centre de la vue). */
  centre: LngLat;
  /** Pas SAISI, en mètres. ≤ 0 ⇒ aucune ligne (puce éteinte). */
  pasM: number;
  /** Demi-étendue couverte, en mètres — DÉRIVÉE de la vue par l'appelant, jamais inventée. */
  demiEtendueM: number;
  /** Orientation de la trame (° depuis le nord vrai). Absente/0 ⇒ nord vrai. */
  azimutDeg?: number;
}

/** Une trame, au format GeoJSON que MapLibre consomme directement. */
export interface TrameGeoJSON {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    geometry: { type: 'LineString'; coordinates: LngLat[] };
    properties: { axe: 'u' | 'v'; rang: number };
  }>;
}

const TRAME_VIDE: TrameGeoJSON = { type: 'FeatureCollection', features: [] };

/**
 * CALX117 — construit la trame métrique. PURE : elle ne lit ni ne modifie aucun état du
 * builder, et un pas nul/absent (puce éteinte) rend une trame VIDE — donc aucune source
 * n'est peuplée et rien n'est ajouté à la carte.
 *
 * Les lignes sont espacées du pas SAISI en distance réelle (plan tangent local au centre),
 * quelle que soit la latitude : 5 m saisis = 5 m mesurés entre deux lignes voisines.
 */
export function grilleMetrique(opts: OptionsGrille): TrameGeoJSON {
  const { centre, pasM, demiEtendueM } = opts ?? ({} as OptionsGrille);
  if (!Array.isArray(centre) || centre.length !== 2) return TRAME_VIDE;
  if (!Number.isFinite(centre[0]) || !Number.isFinite(centre[1])) return TRAME_VIDE;
  if (!Number.isFinite(pasM) || pasM <= 0) return TRAME_VIDE; // puce éteinte : rien à dessiner
  if (!Number.isFinite(demiEtendueM) || demiEtendueM <= 0) return TRAME_VIDE;
  const rangs = Math.floor(demiEtendueM / pasM);
  // 2 axes × (2·rangs + 1) lignes : au-delà du plafond de rendu, on ne dessine rien.
  if (2 * (2 * rangs + 1) > MAX_LIGNES_GRILLE) return TRAME_VIDE;
  const azimut = Number.isFinite(opts.azimutDeg) ? (opts.azimutDeg as number) : 0;
  const a = azimut * DEG2RAD;
  // u = direction de l'azimut (est, nord) ; v = sa perpendiculaire (azimut + 90°).
  const u: [number, number] = [Math.sin(a), Math.cos(a)];
  const v: [number, number] = [Math.cos(a), -Math.sin(a)];
  const cosLat = Math.max(1e-6, Math.cos(centre[1] * DEG2RAD));
  const versLngLat = (est: number, nord: number): LngLat => [
    centre[0] + est / (DEG2M * cosLat),
    centre[1] + nord / DEG2M,
  ];
  const features: TrameGeoJSON['features'] = [];
  for (let k = -rangs; k <= rangs; k++) {
    const d = k * pasM;
    // Ligne parallèle à u, décalée de d le long de v.
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          versLngLat(d * v[0] - demiEtendueM * u[0], d * v[1] - demiEtendueM * u[1]),
          versLngLat(d * v[0] + demiEtendueM * u[0], d * v[1] + demiEtendueM * u[1]),
        ],
      },
      properties: { axe: 'u', rang: k },
    });
    // Ligne parallèle à v, décalée de d le long de u.
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          versLngLat(d * u[0] - demiEtendueM * v[0], d * u[1] - demiEtendueM * v[1]),
          versLngLat(d * u[0] + demiEtendueM * v[0], d * u[1] + demiEtendueM * v[1]),
        ],
      },
      properties: { axe: 'v', rang: k },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Dépendances injectées (carte + bandeau de statut + re-lecture d'aire + bouton finir). */
export interface MapDrawDeps {
  /** La carte MapLibre (sources GeoJSON du tracé + flyTo/jumpTo de la recherche). */
  map: maplibregl.Map;
  /** Affiche un message dans le bandeau de statut. */
  setStatus: (msg: string) => void;
  /** Met à jour l'étiquette d'aire du toit (lecture des sommets). */
  updateAreaReadout: () => void;
}

export interface MapDraw {
  redrawTrace: () => void;
  /** CAL54 — allume/éteint un calque optionnel (cadastre…). PUREMENT VISUEL : aucune
   *  entrée de calcul n'est touchée. Renvoie false si le calque n'est pas proposable
   *  (non déclaré, ou hors de son pays). */
  setOptionalLayer: (id: string, visible: boolean) => boolean;
  /** CAL54 — identifiants des calques optionnels actuellement proposables. */
  optionalLayerIds: () => string[];
  /** CAL103 — applique visibilité + opacité d'un calque. Renvoie false si le calque
   *  n'existe pas dans l'ordre de rendu. Un calque sans couche MapLibre est un no-op. */
  setLayerState: (id: string, state: { visible: boolean; opacite?: number }) => boolean;
  /** CALX107 — pose (ou retire) le CALQUE DE FOND calé : un plan importé, ou une photo de
   *  site. `fond = null` retire tout fond et ne laisse RIEN sur la carte. Renvoie le motif
   *  du refus quand rien n'a pu être placé (fichier absent, plan non calé, photo non
   *  calée…) — jamais un fond posé « au jugé ». */
  setFond: (fond: DocumentUnderlay | null, ressource?: RessourceFond) => { ok: boolean; motif?: string };
  /** CALX107 — le fond actuellement porté par l'atelier (celui qui voyage par le document
   *  via `underlayPourDocument`), ou `null`. */
  fond: () => DocumentUnderlay | null;
  /** CALX108 — entre (ou sort) du mode « caler le fond ». Ouvre la saisie de la distance
   *  réelle et attend les DEUX paires de points. */
  demarrerCalageFond: () => boolean;
  /** CALX108 — vrai tant que le mode « caler le fond » est actif. */
  modeCalageFond: () => boolean;
  /** CALX108 — enregistre UNE paire (point cliqué sur l'image, point correspondant sur la
   *  carte). Renvoie le nombre de paires posées ; au-delà de deux, la plus ancienne sort. */
  pointCalageFond: (pointImage: readonly [number, number], ancre: LngLat) => number;
  /** CALX108 — lit la distance réelle SAISIE + sa source et écrit `underlay.calage`, puis
   *  replace le fond. Refuse en NOMMANT le champ fautif, et n'écrit alors RIEN. */
  validerCalageFond: () => { ok: boolean; champ?: ChampCalage; motif?: string };
  /** CALX108 — abandonne le calage en cours SANS rien écrire. */
  annulerCalageFond: () => void;
  /** CALX108 — glissé (translation, m) et molette (rotation, °) du fond déjà calé. Ne
   *  touche ni `distanceReelleM` ni le facteur d'échelle : la mesure saisie fait foi. */
  ajusterFond: (ajust: { estM?: number; nordM?: number; rotationDeg?: number }) => boolean;
  /** CALX128 — le routeur clavier de l'atelier (plan déclaratif + zone `aria-live`). */
  clavier: Clavier;
  /** CALX128 — position courante du curseur de pose au clavier, ou `null` tant que la
   *  carte n'a pas de centre lisible. Les gestes souris ne le consultent JAMAIS. */
  curseurClavier: () => LngLat | null;
  /** CALX128 — les gestes clavier du TRACÉ, pour que l'hôte les compose avec ceux des
   *  autres modes (mesure, obstacles, zones) sans réécrire le routage. */
  gestesTrace: () => GestesAtelier;
  /** CALX128 — l'aide-mémoire affichable des raccourcis du mode courant. */
  aideRaccourcis: () => LigneAide[];
  /** CALX128 — mode clavier courant, et son réglage par l'hôte (mesure, obstacles, zones). */
  modeClavier: () => ModeClavier;
  setModeClavier: (mode: ModeClavier) => void;
  /** CALX128 — branche les gestes clavier d'un AUTRE mode (ex. `gestesMesure(...)` de
   *  `mesureUi.ts`) sans que ce module ait à connaître ce mode. Un mode sans gestes
   *  enregistrés annonce, touche par touche, que le geste n'y est pas disponible. */
  enregistrerGestesClavier: (mode: ModeClavier, gestes: GestesAtelier) => void;
  /** `pointEcran` : le point ÉCRAN du clic qui pose ce coin (T4-B4-005 — un clic sur la pastille du 1ᵉʳ coin ferme
   *  le tracé). Absent (clavier, appel programmatique) : le coin est posé, jamais une fermeture. */
  addVertex: (v: LngLat, pointEcran?: { x: number; y: number } | null) => void;
  /** W92 — retire le dernier sommet posé (pendant le tracé, avant fermeture). */
  undoLastPoint: () => void;
  /** CALX90 — pose le sommet coté au clavier (longueur + cap depuis le sommet précédent).
   *  Retourne false et n'ajoute RIEN quand un champ manque/est invalide, ou quand aucun
   *  sommet précédent n'existe : l'erreur est affichée sous le champ fautif. */
  poserSegmentSaisi: () => boolean;
  /** W93 — `autoSelect` (programmatique, ex. initialQuery) vole directement au 1ᵉʳ
   *  résultat ; sinon la liste de suggestions est peuplée et on attend la sélection. */
  geocode: (query: string, autoSelect?: boolean) => Promise<void>;
  /** W2 — géocodage INVERSE : du couple (lng, lat) du repère vers le libellé d'adresse
   *  le plus pertinent (`place_name`). Retourne `null` si rien n'est trouvé ou si la
   *  requête échoue/est annulée. Même clé MapTiler + même garde anti-course (jeton +
   *  AbortController) que `geocode`. */
  reverseGeocode: (lng: number, lat: number, opts?: { signal?: AbortSignal }) => Promise<string | null>;
  /** ACAL1405 — remet « Date de la photo » et sa source sur la date relue du document (réouverture). */
  relireImageCapture: () => void;
}

export function createMapDraw(ctx: Ctx, deps: MapDrawDeps): MapDraw {
  const { map, setStatus, updateAreaReadout } = deps;
  const opts = ctx.opts;
  // T4-U4-013 — la page hôte (calepinage de l'ERP) suit la localisation du site.
  if (opts.suiviSite) activerSuiviSite(ctx, opts.suiviSite.initial, opts.suiviSite.ecouter);
  const zoomCourant = (): number => (typeof map.getZoom === 'function' ? map.getZoom() : Number.NaN);
  // WJ41 — `opts.strings` n'existe pas sur `InitOptions` (types.ts, hors
  // périmètre) : lu via cast local. Absent → CAPTURE_STRINGS_FR (rendu FR
  // inchangé, comportement pré-WJ41).
  const t = (opts as { strings?: CaptureStrings }).strings ?? CAPTURE_STRINGS_FR;

  const srcOf = (id: string) => map.getSource(id) as maplibregl.GeoJSONSource | undefined;

  const finishBtn = $<HTMLButtonElement>('rp9-finish');
  // W92 — bouton « Annuler le dernier point » : visible pendant le tracé (≥1 coin, non fermé).
  const undoPointBtn = $<HTMLButtonElement>('rp9-undo-point');
  const searchForm = $<HTMLFormElement>('rp9-search');
  const addressEl = $<HTMLInputElement>('rp9-address');
  // W93 — liste de suggestions (combobox). Peut être null (harness jsdom partiel).
  const suggestionsEl = $<HTMLUListElement>('rp9-suggestions');

  // CAL49 — pays du projet (réglages société CAL47) ; muet ⇒ repli `ma` historique.
  const projectCountry = (): string => geocodeCountry(opts.imagery?.pays);
  // CAL49 — le pays filtré est AFFICHÉ à côté du champ : « adresse introuvable » devient
  // lisible. La note est créée à côté du champ si l'hôte n'en fournit pas déjà une.
  ensureCountryNote();
  function ensureCountryNote() {
    if (!addressEl || typeof document.createElement !== 'function') return;
    let note = $('rp9-geocode-country');
    if (!note) {
      note = document.createElement('span');
      note.id = 'rp9-geocode-country';
      note.className = 'rp9-geocode-country text-xs opacity-70';
      addressEl.parentElement?.appendChild(note);
    }
    note.textContent = geocodeCountryNote(opts.imagery?.pays);
  }
  // ACAL508 — d'où vient l'image : fournisseur actif + résolution PUBLIÉE (ou « non annoncées »).
  ensureImageSourceNote();
  function ensureImageSourceNote() {
    if (!addressEl || !opts.imagery || typeof document.createElement !== 'function') return;
    const provider = resolveImageryProvider(opts.imagery, { maptilerKey: opts.maptilerKey, mapboxToken: opts.mapboxToken });
    let note = $('rp9-image-source');
    if (!note) {
      note = document.createElement('span');
      note.id = 'rp9-image-source';
      note.className = 'rp9-image-source text-xs text-lune-faint'; // ACAL508 — 12 px, couleur du jeton ERP (`--rp-lune-faint` ⇒ `--muted-foreground`)
      addressEl.parentElement?.appendChild(note);
    }
    note.textContent = imageryDisclosure(provider);
  }
  // ACAL509 — « Date de la photo » (AAAA-MM-JJ) + source, sous la ligne d'origine de l'image.
  // Saisie seule, aucune date proposée ; un refus s'affiche sous le champ fautif.
  ensureImageCaptureFields();
  function ensureImageCaptureFields() {
    if (!addressEl || $('rp9-image-date') || typeof document.createElement !== 'function') return;
    const champ = (id: string, label: string, valeur: string) => {
      const l = document.createElement('label');
      l.className = 'rp9-image-capture text-xs block';
      l.textContent = `${label} `;
      const i = document.createElement('input');
      i.id = id;
      i.type = 'text';
      i.value = valeur;
      i.className = 'rp9-image-capture-input';
      l.appendChild(i);
      const e = document.createElement('span');
      e.id = `${id}-erreur`;
      e.className = 'rp9-image-capture-erreur text-xs block';
      l.appendChild(e);
      addressEl.parentElement?.appendChild(l);
      return { i, e };
    };
    const deja = dateImageCapturee();
    const d = champ('rp9-image-date', 'Date de la photo (AAAA-MM-JJ)', deja?.date ?? '');
    const s = champ('rp9-image-date-source', 'Source de cette date', deja?.source ?? '');
    const valider = () => {
      d.e.textContent = '';
      s.e.textContent = '';
      if (!d.i.value.trim() && !s.i.value.trim()) return poserImageCapture(null);
      const lu = lireImageCapture(d.i.value, s.i.value);
      if (lu.ok) return poserImageCapture(lu.valeur);
      poserImageCapture(null); // refusée : l'ancienne date ne reste pas en mémoire (ombre datée, enregistrement)
      noterSaisieRefusee(d.i.value, s.i.value); // D1 — le refus d'ombre nomme le champ qui manque, pas « date et heure »
      (lu.champ === 'date' ? d.e : s.e).textContent = lu.motif;
    };
    d.i.addEventListener('change', valider);
    s.i.addEventListener('change', valider);
  }
  /** ACAL1405 — les champs sont montés AVANT la graine du document : on les relit après elle. */
  function relireImageCapture() {
    const lu = dateImageCapturee();
    for (const [id, v] of [['rp9-image-date', lu?.date], ['rp9-image-date-source', lu?.source]] as const) {
      const el = $<HTMLInputElement>(id);
      if (el && document.activeElement !== el) el.value = v ?? '';
    }
  }

  // CAL54 — CALQUES OPTIONNELS. Superposition raster PURE : on ajoute une source et une
  // couche raster au-dessus du fond, et rien d'autre. Aucun `ctx` n'est lu ni écrit, donc
  // ni le compte de modules ni la production ne peuvent bouger.
  const OPTIONAL_LAYER_PREFIX = 'rp9-opt-';
  function optionalLayerIds(): string[] {
    return availableOptionalLayers(opts.imagery).map((l) => l.id);
  }
  function setOptionalLayer(id: string, visible: boolean): boolean {
    const layer = getOptionalLayer(id);
    if (!layer) return false;
    if (!optionalLayerIds().includes(id)) return false;
    const key = `${OPTIONAL_LAYER_PREFIX}${id}`;
    if (!visible) {
      if (map.getLayer?.(key)) map.removeLayer(key);
      if (map.getSource?.(key)) map.removeSource(key);
      return true;
    }
    if (!map.getSource?.(key)) map.addSource(key, optionalLayerSourceSpec(layer) as never);
    if (!map.getLayer?.(key)) map.addLayer({ id: key, type: 'raster', source: key } as never);
    return true;
  }

  // CAL103 — application de l'état d'un calque sur la carte. Tout est défensif : une
  // couche absente (mode capture, style pas encore chargé) ne fait rien.
  function setLayerState(id: string, state: { visible: boolean; opacite?: number }): boolean {
    if (!ORDRE_RENDU_CALQUES.includes(id)) return false;
    for (const layerId of MAPLIBRE_LAYERS_PAR_CALQUE[id] ?? []) {
      const layer = map.getLayer?.(layerId) as { type?: string } | undefined;
      if (!layer) continue;
      try {
        map.setLayoutProperty(layerId, 'visibility', state.visible ? 'visible' : 'none');
        const prop = opacityPropFor(layer.type);
        if (prop && typeof state.opacite === 'number') map.setPaintProperty(layerId, prop, state.opacite);
      } catch {
        /* couche pas encore prête : rien à faire, l'appel suivant la trouvera */
      }
    }
    return true;
  }

  // ————————————————————————————————————————————————————————————————————————
  // CALX107 — LE CALQUE DE FOND CALÉ (plan importé / photo de site)
  //
  // Les calques `photo` et `plan` du panneau pilotaient une liste VIDE : les bascules
  // existaient sans rien à montrer. Le fond est désormais une vraie source `image`
  // géo-référencée par ses QUATRE coins, insérée AU RANG prévu par `ORDRE_RENDU_CALQUES`
  // (sous le tracé, au-dessus de l'imagerie), et son opacité suit le panneau de calques.
  //
  // AUCUNE ÉCHELLE N'EST DEVINÉE (contrat CALX86) : la photo lit son calage à quatre coins
  // (CAL53), le plan attend son calage à deux points + sa distance réelle SAISIE. Rien de
  // calé ⇒ rien de posé, et le motif est affiché.
  //
  // Le fond n'entre dans AUCUN calcul : il ne touche ni `ctx.vertices`, ni les obstacles,
  // ni le pavage. Il se peint, c'est tout.
  // ————————————————————————————————————————————————————————————————————————

  /** Le fond porté par l'atelier — lu par `serializeLayout` (`underlayPourDocument`). */
  const ctxFond = ctx as unknown as { underlay?: DocumentUnderlay | null };

  /** Retire la couche ET la source d'un fond : rien ne reste sur la carte. */
  function retirerFond(layerId: string) {
    try {
      if (map.getLayer?.(layerId)) map.removeLayer(layerId);
      if (map.getSource?.(layerId)) map.removeSource(layerId);
    } catch {
      /* style pas prêt : rien à retirer */
    }
  }

  function retirerTousLesFonds() {
    retirerFond(UNDERLAY_PLAN_LAYER_ID);
    retirerFond(UNDERLAY_PHOTO_LAYER_ID);
  }

  /** ACAL1828 — thème sombre de l'atelier = `html.dark` ; le fond posé suit la bascule sans être reposé. */
  function themeSombre(): boolean {
    return typeof document !== 'undefined' && document.documentElement?.classList?.contains('dark') === true;
  }
  /** ACAL1828 (correcteur) — l'imagerie aérienne du style (couches raster hors calques optionnels transparents)
   *  suit le même réglage que le fond importé : la maquette v2 montre la vue aérienne « assombrie pour la nuit ». */
  function couchesImagerie(): string[] {
    try {
      const couches = (map.getStyle?.()?.layers ?? []) as { id: string; type?: string }[];
      return couches.filter((c) => c.type === 'raster' && !c.id.startsWith(OPTIONAL_LAYER_PREFIX)).map((c) => c.id);
    } catch {
      return []; /* style pas prêt */
    }
  }
  function peindreFondSelonTheme() {
    for (const id of new Set([UNDERLAY_PLAN_LAYER_ID, UNDERLAY_PHOTO_LAYER_ID, ...couchesImagerie()])) {
      try {
        if (!map.getLayer?.(id)) continue;
        for (const [prop, val] of Object.entries(peintureFondSelonTheme(themeSombre()))) map.setPaintProperty(id, prop as never, val as never);
      } catch {
        /* style pas prêt : le fond sera posé avec la bonne peinture */
      }
    }
  }
  /** ACAL1828 (revue) — le « fond neutre sans photo » (calque `background`, pas raster) suit le même interrupteur de thème. */
  function peindreFondNeutreSelonTheme() {
    try {
      if (map.getLayer?.('fond-sans-imagerie')) {
        map.setPaintProperty('fond-sans-imagerie', 'background-color', themeSombre() ? FOND_SANS_IMAGERIE_SOMBRE : FOND_SANS_IMAGERIE_CLAIR);
      }
    } catch {
      /* style pas prêt */
    }
  }
  // ACAL1828 (revue) — l'observateur est GARDÉ et débranché au retrait de la carte (sinon un de plus par montage de l'atelier, chacun tenant une carte morte).
  let observateurTheme: MutationObserver | null = null;
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.documentElement) {
    observateurTheme = new MutationObserver(() => {
      peindreFondSelonTheme();
      peindreFondNeutreSelonTheme();
    });
    observateurTheme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    // Ouvert déjà en sombre : l'imagerie est assombrie dès le chargement du style (aucune bascule n'arrivera).
    map.on?.('load', () => { if (themeSombre()) peindreFondSelonTheme(); });
    map.on?.('remove', () => {
      observateurTheme?.disconnect();
      observateurTheme = null;
    });
  }

  /** CALX108 — la ressource d'affichage du fond courant (URL pré-signée, calage photo,
   *  taille du fichier), mémorisée pour pouvoir REPLACER le fond après un calage ou un
   *  ajustement sans que l'hôte ait à la redonner. */
  let ressourceFond: RessourceFond = {};

  function setFond(fond: DocumentUnderlay | null, ressource: RessourceFond = {}): { ok: boolean; motif?: string } {
    ressourceFond = ressource;
    if (fond == null) {
      // Un seul fond à la fois (contrat CALX86) : on efface les DEUX couches possibles.
      retirerTousLesFonds();
      ctxFond.underlay = null;
      return { ok: true };
    }
    const lu = lireUnderlay(fond);
    if (!lu.ok) {
      setStatus(lu.motif);
      return { ok: false, motif: lu.motif };
    }
    return poserFond(lu.fond);
  }

  /** Pose (ou repose) un fond DÉJÀ validé, avec la ressource mémorisée. */
  function poserFond(fond: DocumentUnderlay): { ok: boolean; motif?: string } {
    // ACAL68 — le fond est porté par le document AVANT toute pose graphique : une carte pas
    // encore prête (addSource qui lève) ne l'efface plus jamais du prochain « Enregistrer ».
    ctxFond.underlay = fond;
    const placement = placementDuFond(fond, ressourceFond);
    if (!placement.ok) {
      // Le fond RESTE porté par le document (il est valide : c'est son affichage qui
      // manque d'un calage ou d'un fichier), mais rien n'est peint « au jugé ».
      ctxFond.underlay = fond;
      retirerTousLesFonds();
      setStatus(placement.motif);
      return { ok: false, motif: placement.motif };
    }
    // Un seul fond à la fois : l'autre genre est retiré avant de poser celui-ci.
    retirerTousLesFonds();
    try {
      map.addSource(placement.layerId, specSourceFond(placement) as never);
      const avant = coucheAvantPourFond(
        placement.calque,
        ORDRE_RENDU_CALQUES,
        MAPLIBRE_LAYERS_PAR_CALQUE,
        (id) => Boolean(map.getLayer?.(id)),
      );
      map.addLayer(specCoucheFond(placement, themeSombre()) as never, avant as never);
    } catch {
      // ACAL68 — style pas encore chargé : le fond (déjà porté par le document) est REPOSÉ
      // au chargement du style, s'il est toujours celui du document à ce moment-là.
      map.once?.('load', () => {
        if (ctxFond.underlay === fond) poserFond(fond);
      });
      return { ok: false, motif: 'Fond non affiché : la carte n’est pas encore prête — il sera posé à son chargement.' };
    }
    return { ok: true };
  }

  function fondCourant(): DocumentUnderlay | null {
    return ctxFond.underlay ?? null;
  }

  function redrawTrace() {
    srcOf('rp9-line')?.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: ctx.vertices }, properties: {} } as never);
    // W92 — chaque sommet porte son index `idx` : le hit-test du glissé-sommet sait quel
    // `ctx.vertices[i]` déplacer (parité avec le glissé d'obstacle).
    srcOf('rp9-pts')?.setData({ type: 'FeatureCollection', features: ctx.vertices.map((v, idx) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: v }, properties: { idx } })) } as never);
    if (finishBtn) finishBtn.disabled = ctx.vertices.length < 3 || ctx.closed;
    // W92 — « Annuler le dernier point » : seulement pendant le tracé (au moins un coin posé).
    if (undoPointBtn) undoPointBtn.hidden = ctx.closed || ctx.vertices.length < 1;
    syncCoteBox(); // CALX90 — la saisie cotée suit les mêmes conditions d'affichage
    updateAreaReadout();
    signalerPansSuperposes(ctx, map); // P102-01 — dit dès le tracé
  }

  // ————————————————————————————————————————————————————————————————————————
  // CALX89 — AIDES AU TRACÉ : puce « Angles droits » (magnétisme angulaire)
  //
  // Le constructeur crée LUI-MÊME ses contrôles quand la page hôte ne les fournit pas
  // (patron `obstaclesUi.ts` `ensureTypePicker` / `zones.ts` `ensureStatsTable`) : aucune
  // page n'a à être modifiée. La puce est ÉTEINTE par défaut — tant qu'on ne l'allume pas,
  // `appliquerAidesTrace` rend le point cliqué tel quel et le tracé est celui d'aujourd'hui,
  // point pour point. Alt maintenue désactive l'aide LE TEMPS D'UN POINT (échappatoire
  // standard des outils de dessin).
  // ————————————————————————————————————————————————————————————————————————
  const traceChipsEl = ensureTraceChips();
  function ensureTraceChips(): HTMLElement | null {
    const existing = $('rp9-trace-chips');
    if (existing) return existing;
    const anchor = finishBtn?.parentElement ?? undoPointBtn?.parentElement ?? searchForm?.parentElement ?? null;
    if (!anchor || typeof document.createElement !== 'function') return null;
    const box = document.createElement('div');
    box.id = 'rp9-trace-chips';
    box.className = 'rp9-trace-chips mt-2 flex flex-wrap items-center gap-2 text-xs';
    // R2-09 — quand « Terminer le tracé » flotte SUR la carte (bandeau absolu de l'atelier ERP), les puces ne s'y empilent pas :
    // elles recouvraient le toit. Elles vont en flux, juste sous la carte.
    const enveloppe = anchor.closest('.absolute')?.parentElement ?? null; // R3-03 — le bandeau absolu peut être un ANCÊTRE du parent de « Terminer »
    if (enveloppe?.parentElement) {
      box.className += ' px-4';
      enveloppe.insertAdjacentElement('afterend', box);
      return box;
    }
    anchor.appendChild(box);
    return box;
  }

  /** CALX89 — la puce et son pas, créés dans le bandeau d'aides. */
  const angleChipEl = ensureAngleChip();
  const anglePasEl = $<HTMLSelectElement>('rp9-snap-angle-pas');
  function ensureAngleChip(): HTMLButtonElement | null {
    const existing = $<HTMLButtonElement>('rp9-snap-angle');
    if (existing) return existing;
    if (!traceChipsEl || typeof document.createElement !== 'function') return null;
    const wrap = document.createElement('span');
    wrap.className = 'rp9-snap-angle-row inline-flex items-center gap-1';
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.id = 'rp9-snap-angle';
    chip.className = 'rp9-btn';
    chip.textContent = 'Angles droits';
    chip.setAttribute('aria-pressed', 'false'); // ÉTEINTE par défaut
    chip.title = 'Cale chaque côté sur un multiple d’angle. Alt maintenue : un point libre.';
    const select = document.createElement('select');
    select.id = 'rp9-snap-angle-pas';
    select.className = 'rp9-input';
    select.setAttribute('aria-label', 'Pas d’angle');
    for (const pas of PAS_ANGLE_DEG) {
      const opt = document.createElement('option');
      opt.value = String(pas);
      opt.textContent = `${pas}°`;
      select.appendChild(opt);
    }
    wrap.appendChild(chip);
    wrap.appendChild(select);
    traceChipsEl.appendChild(wrap);
    return chip;
  }

  /** Alt maintenue : suspend l'aide le temps d'un point (jamais mémorisé). */
  const altEtat = suivreAlt();
  angleChipEl?.addEventListener('click', () => {
    const on = angleChipEl.getAttribute('aria-pressed') === 'true';
    angleChipEl.setAttribute('aria-pressed', String(!on));
    setStatus(
      !on
        ? `Angles droits : chaque côté se cale au multiple de ${pasAngleDeg() || 90}°. Maintenez Alt pour un point libre.`
        : 'Angles droits désactivés — les points se posent exactement où vous cliquez.',
    );
  });

  /** Pas d'angle ACTIF (°), ou 0 quand la puce est éteinte / Alt maintenue — 0 = aide neutre. */
  function pasAngleDeg(): number {
    if (angleChipEl?.getAttribute('aria-pressed') !== 'true') return 0;
    if (altEtat.enfoncee) return 0;
    const v = Number.parseFloat(anglePasEl?.value ?? '');
    return Number.isFinite(v) && v > 0 ? v : 0;
  }

  // ————————————————————————————————————————————————————————————————————————
  // CALX92 — puce « Aimanter aux pans » : accrochage aux SOMMETS et aux ARÊTES des pans
  // déjà tracés. Éteinte par défaut. La tolérance est SAISIE dans la puce ; laissée vide,
  // elle vaut le rayon de saisie de sommet déjà en place (`VERTEX_GRAB_PX`, convention de
  // dessin) converti en mètres au zoom courant — jamais une distance inventée.
  // ————————————————————————————————————————————————————————————————————————
  const aimantChipEl = ensureAimantChip();
  const aimantTolEl = $<HTMLInputElement>('rp9-snap-zones-tol');
  function ensureAimantChip(): HTMLButtonElement | null {
    const existing = $<HTMLButtonElement>('rp9-snap-zones');
    if (existing) return existing;
    if (!traceChipsEl || typeof document.createElement !== 'function') return null;
    const wrap = document.createElement('span');
    wrap.className = 'rp9-snap-zones-row inline-flex items-center gap-1';
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.id = 'rp9-snap-zones';
    chip.className = 'rp9-btn';
    chip.textContent = 'Aimanter aux pans';
    chip.setAttribute('aria-pressed', 'false'); // ÉTEINTE par défaut
    chip.title = 'Colle le sommet au sommet ou au côté le plus proche d’un pan déjà tracé.';
    const tol = document.createElement('input');
    tol.type = 'text';
    tol.id = 'rp9-snap-zones-tol';
    tol.className = 'rp9-input w-20';
    tol.inputMode = 'decimal';
    tol.placeholder = 'tolérance m';
    tol.setAttribute('aria-label', 'Tolérance d’aimantation (m)');
    wrap.appendChild(chip);
    wrap.appendChild(tol);
    traceChipsEl.appendChild(wrap);
    return chip;
  }
  aimantChipEl?.addEventListener('click', () => {
    const on = aimantChipEl.getAttribute('aria-pressed') === 'true';
    aimantChipEl.setAttribute('aria-pressed', String(!on));
    setStatus(
      !on
        ? 'Aimantation aux pans active — les sommets se collent aux pans déjà tracés.'
        : 'Aimantation aux pans désactivée — les points se posent exactement où vous cliquez.',
    );
  });

  /** Tolérance d'aimantation ACTIVE (m), ou 0 quand la puce est éteinte / Alt maintenue. */
  function toleranceAimantM(lat: number): number {
    if (aimantChipEl?.getAttribute('aria-pressed') !== 'true') return 0;
    if (altEtat.enfoncee) return 0;
    const saisie = Number.parseFloat((aimantTolEl?.value ?? '').replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(saisie) && saisie > 0) return saisie;
    // Repli : le rayon de saisie d'un sommet, lu en mètres au zoom courant.
    const zoom = typeof map.getZoom === 'function' ? map.getZoom() : Number.NaN;
    if (!Number.isFinite(zoom)) return 0;
    return VERTEX_GRAB_PX * metresParPixel(lat, zoom);
  }

  /** Contours des pans DÉJÀ tracés (hors pan actif, qui est celui qu'on dessine). */
  function anneauxDesAutresPans(): LngLat[][] {
    return (ctx.areas ?? [])
      .filter((a) => a.id !== ctx.activeAreaId && Array.isArray(a.vertices) && a.vertices.length >= 3)
      .map((a) => a.vertices);
  }

  /**
   * CALX89/CALX92 — applique les aides au tracé au point cliqué. Toute aide éteinte ⇒ `v` est
   * rendu TEL QUEL (même référence), donc le tracé reste celui d'aujourd'hui.
   *
   * ORDRE : l'aimantation à un pan voisin l'emporte sur le magnétisme angulaire. Un sommet
   * accroché est un sommet COMMUN exact (c'est tout l'intérêt : une faîtière partagée) ;
   * lui réappliquer un angle le décollerait aussitôt.
   */
  function appliquerAidesTrace(v: LngLat): LngLat {
    const aimante = aimanterAuxZones(v, anneauxDesAutresPans(), toleranceAimantM(v[1]));
    if (aimante !== v) return aimante;
    const n = ctx.vertices.length;
    return contraindreAngle(ctx.vertices[n - 1], ctx.vertices[n - 2], v, pasAngleDeg());
  }

  /** T4-B4-005 — un CLIC (il porte son point écran `pt`) tombe-t-il sur la pastille du PREMIER coin ? Même rayon que
   *  la poignée de sommet que l'utilisateur voit (`VERTEX_GRAB_PX`), converti en mètres au zoom courant (convention
   *  de `aimantTolM` / snap.ts). Sans point écran (clavier, appel programmatique) ou sans zoom lisible : jamais une
   *  fermeture — un coin se pose comme avant. */
  /** L94 (W1) — au-delà, deux appuis sont deux coins, même s'ils se touchent à l'écran (carte dézoomée : 14 px y font des mètres). */
  const COIN_DOUBLE_MAX_M = 1.5;
  const clicSurLePremierCoin = (p: LngLat, pt: { x: number; y: number } | null | undefined) => clicSurLeCoin(ctx.vertices[0], p, pt);
  function clicSurLeCoin(premier: LngLat | undefined, p: LngLat, pt: { x: number; y: number } | null | undefined, maxM = Infinity): boolean {
    if (!premier || !pt) return false;
    const zoom = typeof map.getZoom === 'function' ? map.getZoom() : Number.NaN;
    if (!Number.isFinite(zoom)) return false;
    const rayonM = VERTEX_GRAB_PX * metresParPixel(premier[1], zoom);
    const dx = (p[0] - premier[0]) * DEG2M * Math.cos(premier[1] * DEG2RAD);
    const dy = (p[1] - premier[1]) * DEG2M;
    return Math.hypot(dx, dy) <= Math.min(rayonM, maxM);
  }

  let dernierRefusCoin: string | null = null; // E110-2 — le motif du dernier coin refusé
  function addVertex(v: LngLat, pointEcran?: { x: number; y: number } | null) {
    if (ctx.closed) return;
    // T4-B4-005 — recliquer le premier coin FERME le tracé : aucun sommet en double (le pan gardait 5 sommets pour
    // 4 coins, et la saisie Longueur/Largeur — réservée aux pans à 4 côtés — restait désactivée). Seul un CLIC sur
    // la pastille du 1ᵉʳ coin ferme (à partir de 3 coins), par le bouton « Terminer » — donc avec TOUTES ses
    // validations (contour croisé refusé…). Un point voisin, un appel sans point écran, le clavier : un coin, comme avant.
    if (ctx.vertices.length >= 3 && clicSurLePremierCoin(v, pointEcran)) {
      if (finishBtn && !finishBtn.disabled) finishBtn.click();
      return;
    }
    // L94 (W1, ACAL1346) — un second appui sur un coin déjà posé (sur sa pastille : VERTEX_GRAB_PX = 14 px d'écran), au doigt comme à la
    // souris, n'ajoute rien : le coin double, invisible, faisait refuser l'enregistrement (« nœud papillon »).
    if (ctx.vertices.some((coin) => clicSurLeCoin(coin, v, pointEcran, COIN_DOUBLE_MAX_M))) {
      setStatus('Ce coin est déjà posé : touchez le coin suivant du toit.');
      return;
    }
    // CALX89 — le point cliqué passe d'abord par les AIDES AU TRACÉ (magnétisme angulaire).
    // Puce éteinte (ou Alt maintenue) ⇒ `v` revient tel quel, donc le tracé est identique à
    // celui d'aujourd'hui, point pour point.
    const p = appliquerAidesTrace(v);
    // W76 · E110-2 — refuse un point dont le côté croiserait le tracé (`traceValide.ts`).
    const refus = refusCoin(ctx.vertices, p);
    dernierRefusCoin = refus && (t === CAPTURE_STRINGS_FR ? refus : t.pointWouldCross);
    if (dernierRefusCoin) {
      setStatus(dernierRefusCoin);
      return;
    }
    ctx.vertices.push(p);
    localiserSiTraceVisible(ctx, zoomCourant()); // T4-U4-013 — un coin posé sur le toit VU localise le site
    redrawTrace();
    if (ctx.vertices.length >= 3) setStatus(consigneFermeture(t.doubleClickToClose));
    else setStatus(t.cornerPlaced(ctx.vertices.length));
  }

  // ————————————————————————————————————————————————————————————————————————
  // CALX117 — puce « Grille » + son pas SAISI et son orientation (nord vrai, ou l'azimut
  // d'un pan désigné). Éteinte par défaut : tant qu'elle l'est, AUCUNE source n'est ajoutée
  // à la carte. La trame est purement visuelle et n'entre dans aucun calcul.
  // ————————————————————————————————————————————————————————————————————————
  const grilleChipEl = ensureGrilleChip();
  const grillePasEl = $<HTMLInputElement>('rp9-grille-pas');
  const grilleAxeEl = $<HTMLSelectElement>('rp9-grille-axe');
  function ensureGrilleChip(): HTMLButtonElement | null {
    const existing = $<HTMLButtonElement>('rp9-grille-chip');
    if (existing) return existing;
    if (!traceChipsEl || typeof document.createElement !== 'function') return null;
    const wrap = document.createElement('span');
    wrap.className = 'rp9-grille-row inline-flex items-center gap-1';
    wrap.innerHTML =
      `<button type="button" id="rp9-grille-chip" class="rp9-btn" aria-pressed="false" ` +
      `title="Trame métrique de repère. Purement visuelle : elle ne change aucun calcul.">Grille</button>` +
      `<input type="text" id="rp9-grille-pas" class="rp9-input w-20" inputmode="decimal" ` +
      `placeholder="pas m" aria-label="Pas de la grille (m)" />` +
      `<select id="rp9-grille-axe" class="rp9-input" aria-label="Orientation de la grille"></select>`;
    traceChipsEl.appendChild(wrap);
    return $<HTMLButtonElement>('rp9-grille-chip');
  }

  /** Remplit le choix d'orientation : nord vrai, ou l'azimut d'un pan déjà tracé. */
  function syncGrilleAxe() {
    if (!grilleAxeEl || typeof document.createElement !== 'function') return;
    const choisi = grilleAxeEl.value;
    grilleAxeEl.innerHTML = '';
    const nord = document.createElement('option');
    nord.value = '';
    nord.textContent = 'Nord vrai';
    grilleAxeEl.appendChild(nord);
    // Fold lot 2 : un contexte hôte sans `areas` (tests W2, boot minimal) ne doit pas faire lever
    // la synchronisation de la grille — aucune zone, aucune puce (CALX117).
    (ctx.areas ?? []).forEach((a, i) => {
      if (!Array.isArray(a.vertices) || a.vertices.length < 3) return;
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = `Azimut du pan ${i + 1}`;
      grilleAxeEl.appendChild(opt);
    });
    grilleAxeEl.value = choisi;
    if (grilleAxeEl.selectedIndex < 0) grilleAxeEl.value = '';
  }

  /** Azimut de la trame : 0 (nord vrai) ou l'azimut SAISI du pan désigné — jamais déduit. */
  function azimutGrilleDeg(): number {
    const id = grilleAxeEl?.value ?? '';
    if (!id) return 0;
    const pan = (ctx.areas ?? []).find((a) => a.id === id);
    const az = pan?.facingAzimuthDeg;
    return Number.isFinite(az) ? (az as number) : 0;
  }

  /** Demi-étendue de la trame, DÉRIVÉE de la vue (jamais un nombre inventé). */
  function demiEtendueGrilleM(lat: number): number {
    const zoom = typeof map.getZoom === 'function' ? map.getZoom() : Number.NaN;
    if (!Number.isFinite(zoom)) return 0;
    const canvas = typeof map.getCanvas === 'function' ? map.getCanvas() : null;
    const cote = Math.max(canvas?.clientWidth ?? 0, canvas?.clientHeight ?? 0);
    if (!(cote > 0)) return 0;
    return (cote / 2) * metresParPixel(lat, zoom);
  }

  function grilleAllumee(): boolean {
    return grilleChipEl?.getAttribute('aria-pressed') === 'true';
  }

  /** Retire la couche ET la source de la grille : éteinte, elle ne laisse RIEN sur la carte. */
  function retirerGrille() {
    try {
      if (map.getLayer?.(GRILLE_LAYER_ID)) map.removeLayer(GRILLE_LAYER_ID);
      if (map.getSource?.(GRILLE_LAYER_ID)) map.removeSource(GRILLE_LAYER_ID);
    } catch {
      /* style pas prêt : rien à retirer */
    }
  }

  /** (Re)dessine la trame. Puce éteinte ⇒ la couche est retirée, aucune source n'est ajoutée. */
  function redrawGrille() {
    if (!grilleAllumee()) {
      retirerGrille();
      return;
    }
    const centre = ctx.closed && ctx.vertices.length >= 3 ? ctx.centroid : (map.getCenter?.() ? ([map.getCenter().lng, map.getCenter().lat] as LngLat) : null);
    if (!centre) return;
    const pasM = Number.parseFloat((grillePasEl?.value ?? '').replace(/\s/g, '').replace(',', '.'));
    const trame = grilleMetrique({
      centre,
      pasM,
      demiEtendueM: demiEtendueGrilleM(centre[1]),
      azimutDeg: azimutGrilleDeg(),
    });
    if (trame.features.length === 0) {
      retirerGrille();
      setStatus(
        Number.isFinite(pasM) && pasM > 0
          ? 'Grille non affichée : le pas saisi est trop fin pour la vue actuelle — zoomez, ou saisissez un pas plus grand.'
          : 'Saisissez le pas de la grille, en mètres.',
      );
      return;
    }
    try {
      if (!map.getSource?.(GRILLE_LAYER_ID)) {
        map.addSource(GRILLE_LAYER_ID, { type: 'geojson', data: trame } as never);
      } else {
        (map.getSource(GRILLE_LAYER_ID) as maplibregl.GeoJSONSource | undefined)?.setData(trame as never);
      }
      if (!map.getLayer?.(GRILLE_LAYER_ID)) {
        map.addLayer({
          id: GRILLE_LAYER_ID,
          type: 'line',
          source: GRILLE_LAYER_ID,
          paint: { 'line-color': '#ffffff', 'line-opacity': 0.25, 'line-width': 1 },
        } as never);
      }
    } catch {
      /* style pas encore chargé : le prochain appel retrouvera la carte */
    }
  }

  grilleChipEl?.addEventListener('click', () => {
    const on = grilleAllumee();
    grilleChipEl.setAttribute('aria-pressed', String(!on));
    syncGrilleAxe();
    redrawGrille();
    if (on) setStatus('Grille masquée.');
  });
  grillePasEl?.addEventListener('change', redrawGrille);
  grilleAxeEl?.addEventListener('change', redrawGrille);
  map.on?.('moveend', () => {
    if (grilleAllumee()) redrawGrille();
  });
  syncGrilleAxe();

  // ————————————————————————————————————————————————————————————————————————
  // CALX90 — la saisie « longueur (m) / angle (°) », créée par le module s'il faut.
  // Visible seulement pendant le TRACÉ et dès qu'un sommet existe (il faut une origine) ;
  // Échap la ferme sans rien poser. Le refus s'affiche SOUS le champ fautif.
  // ————————————————————————————————————————————————————————————————————————
  const coteBoxEl = ensureCoteBox();
  function ensureCoteBox(): HTMLElement | null {
    const existing = $('rp9-cote');
    if (existing) return existing;
    if (!traceChipsEl || typeof document.createElement !== 'function') return null;
    const box = document.createElement('span');
    box.id = 'rp9-cote';
    box.className = 'rp9-cote inline-flex flex-wrap items-center gap-1';
    box.hidden = true;
    box.innerHTML =
      `<label class="inline-flex items-center gap-1" for="rp9-cote-longueur">Longueur (m)` +
      `<input type="text" id="rp9-cote-longueur" class="rp9-input w-20" inputmode="decimal" /></label>` +
      `<label class="inline-flex items-center gap-1" for="rp9-cote-angle">Angle (° / nord)` +
      `<input type="text" id="rp9-cote-angle" class="rp9-input w-20" inputmode="decimal" /></label>` +
      `<button type="button" id="rp9-cote-poser" class="rp9-btn">Poser le point</button>` +
      `<span id="rp9-cote-erreur" class="rp9-cote-erreur text-alert-300" role="alert" hidden></span>`;
    traceChipsEl.appendChild(box);
    return box;
  }
  const coteLongueurEl = $<HTMLInputElement>('rp9-cote-longueur');
  const coteAngleEl = $<HTMLInputElement>('rp9-cote-angle');
  const cotePoserBtn = $<HTMLButtonElement>('rp9-cote-poser');
  const coteErreurEl = $('rp9-cote-erreur');

  /** Affiche (ou efface) le refus SOUS le champ fautif et met le focus dessus. */
  function montrerRefusCote(refus: { champ: ChampSegment; motif: string } | null) {
    const champEl = refus?.champ === 'angle' ? coteAngleEl : coteLongueurEl;
    for (const el of [coteLongueurEl, coteAngleEl]) el?.removeAttribute('aria-invalid');
    if (!coteErreurEl) return;
    if (!refus) {
      coteErreurEl.textContent = '';
      coteErreurEl.hidden = true;
      return;
    }
    coteErreurEl.textContent = refus.motif;
    coteErreurEl.hidden = false;
    champEl?.setAttribute('aria-invalid', 'true');
    champEl?.focus?.();
  }

  /** Montre la saisie seulement quand elle a un sens (tracé ouvert, au moins un sommet). */
  function syncCoteBox() {
    if (coteBoxEl) coteBoxEl.hidden = ctx.closed || ctx.vertices.length < 1;
  }

  function poserSegmentSaisi(): boolean {
    const origine = ctx.vertices[ctx.vertices.length - 1];
    if (ctx.closed || !origine) {
      montrerRefusCote({ champ: 'longueur', motif: 'Posez d’abord un premier coin : la cote part du sommet précédent.' });
      return false;
    }
    const lu = lireSaisieSegment(coteLongueurEl?.value ?? '', coteAngleEl?.value ?? '');
    if (!lu.ok) {
      montrerRefusCote(lu);
      return false;
    }
    montrerRefusCote(null);
    const avant = ctx.vertices.length;
    // Un sommet coté au clavier est EXACT : il ne repasse pas par le magnétisme angulaire
    // (qui corrigerait la direction que l'utilisateur vient justement de taper).
    const p = pointDepuisCap(origine, lu.capDeg, lu.distanceM);
    const refus = refusCoin(ctx.vertices, p);
    if (refus) {
      montrerRefusCote({ champ: 'angle', motif: t === CAPTURE_STRINGS_FR ? refus : t.pointWouldCross });
      return false;
    }
    ctx.vertices.push(p);
    redrawTrace();
    if (ctx.vertices.length >= 3) setStatus(consigneFermeture(t.doubleClickToClose));
    else setStatus(t.cornerPlaced(ctx.vertices.length));
    if (coteLongueurEl) coteLongueurEl.value = '';
    if (coteAngleEl) coteAngleEl.value = '';
    coteLongueurEl?.focus?.();
    return ctx.vertices.length > avant;
  }

  cotePoserBtn?.addEventListener('click', () => {
    poserSegmentSaisi();
  });
  for (const el of [coteLongueurEl, coteAngleEl]) {
    el?.addEventListener('keydown', (e) => {
      const key = (e as KeyboardEvent).key;
      if (key === 'Enter') {
        e.preventDefault();
        poserSegmentSaisi();
      } else if (key === 'Escape') {
        // Échap ferme la saisie SANS RIEN POSER.
        e.preventDefault();
        if (coteLongueurEl) coteLongueurEl.value = '';
        if (coteAngleEl) coteAngleEl.value = '';
        montrerRefusCote(null);
        if (coteBoxEl) coteBoxEl.hidden = true;
        el.blur?.();
      }
    });
  }

  // ————————————————————————————————————————————————————————————————————————
  // CALX108 — MODE « CALER LE FOND » : deux points + une distance réelle SAISIE
  //
  // L'échelle venait EXCLUSIVEMENT de la projection géodésique, et `import_plan.py` le
  // disait : un DXF sans `$INSUNITS` ou un PDF rend `unite='inconnu'` et « c'est la
  // calibration de l'atelier qui donne l'échelle ». Cette calibration existe désormais.
  //
  // Deux paires (point cliqué SUR LE PLAN, point correspondant SUR LA CARTE), la distance
  // réelle SAISIE entre elles, et sa SOURCE : `caleDeuxPoints` en tire l'échelle, la
  // rotation et la translation. Sans distance saisie, RIEN n'est écrit dans
  // `underlay.calage` et le motif s'affiche SOUS le champ fautif. Aucune échelle n'est
  // jamais lue dans le fichier.
  //
  // CROCHET ATTENDU — `roof-tool-pro11.ts` : router le clic carte vers
  // `mapDraw.pointCalageFond(pointImage, [lng, lat])` tant que `modeCalageFond()` est vrai,
  // et le glissé/la molette sur le fond vers `mapDraw.ajusterFond(...)`.
  // ————————————————————————————————————————————————————————————————————————

  /** Les paires (point image, ancre carte) posées pendant le calage — deux au maximum. */
  let pairesCalage: Array<{ image: [number, number]; ancre: LngLat }> = [];
  let calageActif = false;

  const calageBoxEl = ensureCalageBox();
  function ensureCalageBox(): HTMLElement | null {
    const existing = $('rp9-fond-calage');
    if (existing) return existing;
    if (!traceChipsEl || typeof document.createElement !== 'function') return null;
    const box = document.createElement('span');
    box.id = 'rp9-fond-calage';
    box.className = 'rp9-fond-calage inline-flex flex-wrap items-center gap-1';
    box.hidden = true;
    box.innerHTML =
      `<span id="rp9-fond-calage-etat" class="text-xs opacity-70" role="status"></span>` +
      `<label class="inline-flex items-center gap-1" for="rp9-fond-distance">Distance réelle (m)` +
      `<input type="text" id="rp9-fond-distance" class="rp9-input w-20" inputmode="decimal" /></label>` +
      `<label class="inline-flex items-center gap-1" for="rp9-fond-source">Source de la mesure` +
      `<input type="text" id="rp9-fond-source" class="rp9-input w-40" ` +
      `placeholder="mesurée au télémètre…" /></label>` +
      `<button type="button" id="rp9-fond-valider" class="rp9-btn">Caler le fond</button>` +
      `<span id="rp9-fond-erreur" class="rp9-fond-erreur text-alert-300" role="alert" hidden></span>`;
    traceChipsEl.appendChild(box);
    return box;
  }
  const calageChipEl = ensureCalageChip();
  function ensureCalageChip(): HTMLButtonElement | null {
    const existing = $<HTMLButtonElement>('rp9-fond-chip');
    if (existing) return existing;
    if (!traceChipsEl || typeof document.createElement !== 'function') return null;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.id = 'rp9-fond-chip';
    chip.className = 'rp9-btn';
    chip.textContent = 'Caler le fond';
    chip.setAttribute('aria-pressed', 'false'); // ÉTEINT par défaut
    chip.title = 'Cliquez deux points du plan, puis saisissez la distance réelle qui les sépare.';
    traceChipsEl.insertBefore(chip, calageBoxEl);
    return chip;
  }
  const calageDistanceEl = $<HTMLInputElement>('rp9-fond-distance');
  const calageSourceEl = $<HTMLInputElement>('rp9-fond-source');
  const calageValiderBtn = $<HTMLButtonElement>('rp9-fond-valider');
  const calageErreurEl = $('rp9-fond-erreur');
  const calageEtatEl = $('rp9-fond-calage-etat');

  /** Affiche (ou efface) le refus SOUS le champ fautif et met le focus dessus. */
  function montrerRefusCalage(refus: { champ: ChampCalage; motif: string } | null) {
    for (const el of [calageDistanceEl, calageSourceEl]) el?.removeAttribute('aria-invalid');
    if (!calageErreurEl) return;
    if (!refus) {
      calageErreurEl.textContent = '';
      calageErreurEl.hidden = true;
      return;
    }
    calageErreurEl.textContent = refus.motif;
    calageErreurEl.hidden = false;
    const champEl = refus.champ === 'source' ? calageSourceEl : refus.champ === 'distanceReelleM' ? calageDistanceEl : null;
    champEl?.setAttribute('aria-invalid', 'true');
    champEl?.focus?.();
  }

  /** Dit combien de points sont posés — jamais « en attente » sans dire de quoi. */
  function syncEtatCalage() {
    if (!calageEtatEl) return;
    calageEtatEl.textContent =
      pairesCalage.length === 0
        ? 'Cliquez le premier point repérable du plan, puis le même point sur la carte.'
        : pairesCalage.length === 1
          ? 'Premier point posé. Cliquez maintenant le second point, sur le plan puis sur la carte.'
          : 'Deux points posés. Saisissez la distance réelle qui les sépare, et d’où elle vient.';
  }

  function modeCalageFond(): boolean {
    return calageActif;
  }

  function demarrerCalageFond(): boolean {
    const fond = fondCourant();
    if (!fond || fond.kind !== 'plan') {
      const motif =
        'Le calage à deux points ne concerne que les plans importés — une photo de site est déjà calée à quatre coins.';
      setStatus(motif);
      return false;
    }
    calageActif = true;
    pairesCalage = [];
    calageChipEl?.setAttribute('aria-pressed', 'true');
    if (calageBoxEl) calageBoxEl.hidden = false;
    montrerRefusCalage(null);
    syncEtatCalage();
    setStatus('Calage du fond : cliquez deux points repérables du plan, puis saisissez la distance réelle entre eux.');
    return true;
  }

  function annulerCalageFond() {
    calageActif = false;
    pairesCalage = [];
    calageChipEl?.setAttribute('aria-pressed', 'false');
    if (calageBoxEl) calageBoxEl.hidden = true;
    montrerRefusCalage(null);
  }

  function pointCalageFond(pointImage: readonly [number, number], ancre: LngLat): number {
    if (!calageActif) return pairesCalage.length;
    if (!Array.isArray(pointImage) || pointImage.length !== 2) return pairesCalage.length;
    if (!Array.isArray(ancre) || ancre.length !== 2) return pairesCalage.length;
    pairesCalage.push({ image: [pointImage[0], pointImage[1]], ancre: [ancre[0], ancre[1]] });
    // Au-delà de deux, la plus ancienne sort : le dernier couple cliqué fait foi.
    if (pairesCalage.length > 2) pairesCalage = pairesCalage.slice(-2);
    syncEtatCalage();
    return pairesCalage.length;
  }

  function validerCalageFond(): { ok: boolean; champ?: ChampCalage; motif?: string } {
    const fond = fondCourant();
    if (!fond || fond.kind !== 'plan') {
      return { ok: false, motif: 'Aucun plan de fond à caler.' };
    }
    if (pairesCalage.length < 2) {
      const refus = {
        champ: 'pointsImage' as ChampCalage,
        motif: 'Calage incomplet : posez DEUX points repérables du plan avant de saisir la distance.',
      };
      montrerRefusCalage(refus);
      setStatus(refus.motif);
      return { ok: false, ...refus };
    }
    const distance = Number.parseFloat((calageDistanceEl?.value ?? '').replace(/\s/g, '').replace(',', '.'));
    const verdict = calagePourDocument(
      pairesCalage.map((p) => p.image),
      pairesCalage.map((p) => p.ancre),
      Number.isFinite(distance) ? distance : undefined,
      calageSourceEl?.value ?? '',
    );
    if (!verdict.ok) {
      // RIEN n'est écrit : `underlay.calage` reste exactement ce qu'il était.
      montrerRefusCalage(verdict);
      setStatus(verdict.motif);
      return { ok: false, champ: verdict.champ, motif: verdict.motif };
    }
    montrerRefusCalage(null);
    const cale: DocumentUnderlay = { ...fond, calage: verdict.calage };
    const pose = poserFond(cale);
    annulerCalageFond();
    if (pose.ok) {
      setStatus(
        `Fond calé : ${verdict.calibration.echelleMParPx.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} m par unité du plan ` +
          `(distance saisie : ${verdict.calage.distanceReelleM.toLocaleString('fr-FR', { maximumFractionDigits: 3 })} m — ${verdict.calage.source}).`,
      );
    }
    return { ok: pose.ok, motif: pose.motif };
  }

  function ajusterFond(ajust: { estM?: number; nordM?: number; rotationDeg?: number }): boolean {
    const fond = fondCourant();
    const calage = fond?.calage as CalageDeuxPoints | undefined | null;
    if (!fond || fond.kind !== 'plan' || !calage) return false;
    let suivant = calage;
    const estM = Number.isFinite(ajust?.estM) ? (ajust.estM as number) : 0;
    const nordM = Number.isFinite(ajust?.nordM) ? (ajust.nordM as number) : 0;
    if (estM !== 0 || nordM !== 0) suivant = deplacerCalage(suivant, estM, nordM);
    if (Number.isFinite(ajust?.rotationDeg) && ajust.rotationDeg !== 0) {
      suivant = tournerCalage(suivant, ajust.rotationDeg as number);
    }
    if (suivant === calage) return false; // rien à ajuster : aucun repaint inutile
    return poserFond({ ...fond, calage: suivant }).ok;
  }

  calageChipEl?.addEventListener('click', () => {
    if (calageActif) annulerCalageFond();
    else demarrerCalageFond();
  });
  calageValiderBtn?.addEventListener('click', () => {
    validerCalageFond();
  });
  for (const el of [calageDistanceEl, calageSourceEl]) {
    el?.addEventListener('keydown', (e) => {
      const key = (e as KeyboardEvent).key;
      if (key === 'Enter') {
        e.preventDefault();
        validerCalageFond();
      } else if (key === 'Escape') {
        // Échap sort du mode SANS rien écrire.
        e.preventDefault();
        annulerCalageFond();
        el.blur?.();
      }
    });
  }

  // W92 — retire le DERNIER sommet posé pendant le tracé (avant fermeture). N'agit pas une
  // fois le toit fermé (le glissé-sommet édite alors les coins). Re-dessine + remet à jour
  // le statut/les boutons via redrawTrace.
  function undoLastPoint() {
    if (ctx.closed || ctx.vertices.length === 0) return;
    ctx.vertices.pop();
    redrawTrace();
    if (ctx.vertices.length === 0) setStatus(consigneOuverture(t.clickCornersToClose));
    else if (ctx.vertices.length >= 3) setStatus(consigneFermeture(t.doubleClickToClose));
    else setStatus(t.lastPointUndone(ctx.vertices.length));
  }
  undoPointBtn?.addEventListener('click', undoLastPoint);

  // ————————————————————————————————————————————————————————————————————————
  // CALX128 — L'ATELIER AU CLAVIER, ET SES ANNONCES
  //
  // Les raccourcis n'existaient QUE dans le panneau de disposition (`layoutEditor.ts`,
  // gardé par `if (!ctx.layoutMode …) return;`) : le tracé n'avait AUCUNE entrée clavier.
  // Parité Scanifly (la saisie terrain reste utilisable sans souris).
  //
  // Le plan est DÉCLARATIF (`clavier.ts::PLAN_CLAVIER`) et affichable ; chaque geste rend
  // un VERDICT annoncé dans la zone `aria-live` — un refus NOMME sa raison. Les gestes
  // souris/tactile ne sont pas touchés : ce bloc n'ajoute qu'une seconde porte d'entrée,
  // et il s'efface dès que le focus est dans un champ de saisie (sans quoi la cote CALX90
  // et le calage CALX108 deviendraient intapables).
  //
  // CROCHET ATTENDU — `roof-tool-pro11.ts` : appeler `setModeClavier('mesure'|'obstacle'|
  // 'zone')` au changement d'outil et `enregistrerGestesClavier(mode, gestes)` avec
  // `mesureUi.gestesMesure(mesure, curseurClavier)` / les gestes d'obstacles et de zones.
  // ————————————————————————————————————————————————————————————————————————

  /** Le curseur de pose au clavier. `null` tant qu'aucune position n'est lisible. */
  let curseur: LngLat | null = null;

  /** Position de DÉPART du curseur : le dernier sommet posé (on continue le contour), à
   *  défaut le centre de la vue. Jamais une coordonnée inventée. */
  function curseurClavier(): LngLat | null {
    if (curseur) return curseur;
    const dernier = ctx.vertices[ctx.vertices.length - 1];
    if (dernier) {
      curseur = [dernier[0], dernier[1]];
      return curseur;
    }
    const centre = typeof map.getCenter === 'function' ? map.getCenter() : null;
    if (centre && Number.isFinite(centre.lng) && Number.isFinite(centre.lat)) {
      curseur = [centre.lng, centre.lat];
      return curseur;
    }
    return null;
  }

  /** Le pas du curseur, DÉRIVÉ du zoom courant (jamais une distance en mètres inventée). */
  function pasCourantM(lat: number, rapide: boolean): number {
    const zoom = typeof map.getZoom === 'function' ? map.getZoom() : Number.NaN;
    return pasCurseurM(lat, zoom, rapide);
  }

  /** Les quatre points cardinaux, en français, pour l'annonce du déplacement. */
  const DIRECTION_ANNONCEE: Readonly<Record<string, string>> = {
    'curseur-nord': 'nord',
    'curseur-sud': 'sud',
    'curseur-est': 'est',
    'curseur-ouest': 'ouest',
  };

  function deplacementClavier(action: string, rapide: boolean): VerdictGeste {
    const depart = curseurClavier();
    if (!depart) {
      return { ok: false, motif: 'Déplacement impossible : la carte n’a pas encore de position lisible.' };
    }
    const pasM = pasCourantM(depart[1], rapide);
    if (!(pasM > 0)) {
      return { ok: false, motif: 'Déplacement impossible : le zoom de la carte n’est pas encore lisible.' };
    }
    const arrivee = deplacerCurseur(depart, action as never, pasM);
    if (arrivee === depart) {
      return { ok: false, motif: 'Déplacement impossible : cette touche ne déplace pas le curseur.' };
    }
    curseur = [arrivee[0], arrivee[1]];
    const pas = pasM.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    return { ok: true, texte: `Curseur déplacé de ${pas} m vers le ${DIRECTION_ANNONCEE[action] ?? 'nord'}.` };
  }

  /** CALX128 — les gestes clavier du TRACÉ. Chacun sait POURQUOI il refuse. */
  function gestesTrace(): GestesAtelier {
    const poser = (): VerdictGeste => {
      if (ctx.closed) {
        return { ok: false, motif: 'Contour déjà fermé — aucun coin ne peut plus être posé. Échap pour sortir du mode.' };
      }
      const p = curseurClavier();
      if (!p) {
        return { ok: false, motif: 'Coin non posé : le curseur de pose n’a pas encore de position sur la carte.' };
      }
      const avant = ctx.vertices.length;
      addVertex([p[0], p[1]]);
      if (ctx.vertices.length === avant) {
        // Seule cause possible ici (le contour n'est pas fermé) : le garde W76.
        return { ok: false, motif: dernierRefusCoin ?? t.pointWouldCross };
      }
      // Le sommet réellement posé peut avoir été aimanté/contraint : le curseur le suit,
      // sinon la frappe suivante repartirait d'un point qui n'existe pas sur le tracé.
      const pose = ctx.vertices[ctx.vertices.length - 1];
      curseur = [pose[0], pose[1]];
      return { ok: true, texte: t.cornerPlaced(ctx.vertices.length) };
    };
    const annuler = (): VerdictGeste => {
      if (ctx.closed) {
        return { ok: false, motif: 'Contour déjà fermé — « Annuler le dernier point » ne s’applique qu’au tracé en cours.' };
      }
      if (ctx.vertices.length === 0) {
        return { ok: false, motif: 'Rien à annuler : aucun coin n’est posé.' };
      }
      undoLastPoint();
      const dernier = ctx.vertices[ctx.vertices.length - 1];
      curseur = dernier ? [dernier[0], dernier[1]] : curseur;
      return { ok: true, texte: t.lastPointUndone(ctx.vertices.length) };
    };
    return {
      'curseur-nord': () => deplacementClavier('curseur-nord', false),
      'curseur-sud': () => deplacementClavier('curseur-sud', false),
      'curseur-est': () => deplacementClavier('curseur-est', false),
      'curseur-ouest': () => deplacementClavier('curseur-ouest', false),
      poser,
      'annuler-dernier': annuler,
      // Le seul élément « sélectionné » du tracé est le dernier coin, tant que le tracé est EN COURS. Contour fermé,
      // Suppr n'est plus au tracé (D5) : elle supprime l'objet sélectionné (panneaux, obstacle) — côté éditeur / écran.
      supprimer: () => (ctx.closed ? null : annuler()),
      terminer: () => {
        if (ctx.closed) return { ok: false, motif: 'Contour déjà fermé.' };
        if (ctx.vertices.length < 3) {
          return {
            ok: false,
            motif: `Contour non fermé : il faut au moins 3 coins (${compte(ctx.vertices.length, 'posé')}). Continuez à tracer.`,
          };
        }
        if (!finishBtn || finishBtn.disabled) {
          return { ok: false, motif: 'Fermeture indisponible : le bouton « Terminer » n’est pas actif.' };
        }
        finishBtn.click();
        return { ok: true, texte: `Contour fermé sur ${ctx.vertices.length} coins.` };
      },
      sortir: () => {
        if (calageActif) {
          annulerCalageFond();
          return { ok: true, texte: 'Calage du fond abandonné — rien n’a été enregistré.' };
        }
        // En pose, Échap est à l'éditeur de pose (effacer la sélection, désarmer l'ajout) : le tracé décline.
        if (modeClavierEffectif() === 'pose') return null;
        curseur = null;
        return { ok: true, texte: 'Curseur de pose relâché — le tracé en cours est conservé.' };
      },
      aide: () => {
        const lignes = aideRaccourcis();
        return { ok: true, texte: `${lignes.length} raccourcis disponibles : ${lignes.map((l) => `${l.touches} ${l.libelle}`).join(' ; ')}.` };
      },
    };
  }

  /** Le mode clavier courant, et les gestes enregistrés par mode. */
  let modeClavierCourant: ModeClavier = 'trace';
  const gestesParMode = new Map<ModeClavier, GestesAtelier>();

  /** Lot 25 (D5) — le mode que le clavier lit RÉELLEMENT : contour fermé et pose ouverte (`ctx.layoutMode`), le
   *  clavier appartient à l'éditeur de pose ; le tracé n'y réclame que l'aide. `modeClavier()` garde le mode déclaré. */
  function modeClavierEffectif(): ModeClavier {
    return modeClavierCourant === 'trace' && ctx.layoutMode ? 'pose' : modeClavierCourant;
  }

  function aideRaccourcis(): LigneAide[] {
    // CALX108 — les gestes souris à modificateur (Alt + glissé/molette sur le fond) sont
    // invisibles sans l'aide : ils y entrent par leur propre table (`clavier.ts`).
    return aideClavier(modeClavierEffectif()).concat(aideGestesSouris(modeClavierCourant));
  }

  const clavier = createClavier({
    mode: modeClavierEffectif,
    // Le mode `trace` est SERVI PAR CE MODULE ; les autres modes viennent de
    // `enregistrerGestesClavier` (mesure, obstacles, zones), sinon ils annoncent
    // proprement que le geste n'y est pas disponible.
    gestes: () => (modeClavierCourant === 'trace' ? gestesTrace() : gestesParMode.get(modeClavierCourant) ?? {}), // en 'pose', seule l'aide est résolue : `gestesTrace().aide`
  });

  // Le plan clavier vit sur le document : il s'efface de lui-même dès que le focus est
  // dans un champ de saisie (`estChampDeSaisie`), donc aucune saisie existante ne change.
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' && atelierEnLectureSeule()) return;
      clavier.frappe(e as unknown as Parameters<Clavier['frappe']>[0]);
    });
    // Lot 25 (F1) — en pose, un calage en cours prend Échap AVANT l'éditeur de pose (qui écoute le même `document`,
    // et qui est monté le premier) : phase de capture, et la frappe s'arrête là — une touche, un seul propriétaire.
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || !calageActif || modeClavierEffectif() !== 'pose') return;
        if (clavier.frappe(e as unknown as Parameters<Clavier['frappe']>[0])) e.stopPropagation();
      },
      true,
    );
  }
  // ═══════════ W93 — AUTOCOMPLÉTION D'ADRESSE (combobox WAI-ARIA) ═══════════
  // Une suggestion MapTiler retenue (libellé affiché + coordonnées de vol).
  interface GeoSuggestion {
    label: string;
    center: [number, number];
    /** Lot 64 — texte laissé dans le champ une fois choisie (les coordonnées nues) ; à défaut, le libellé. */
    valeur?: string;
  }
  let suggestions: GeoSuggestion[] = [];
  let activeIdx = -1; // index survolé au clavier (aria-activedescendant)

  /** Vole vers une adresse (sélection) — respecte reduced-motion. */
  /** R72 D5 — un toit est déjà dessiné (contour en cours, fermé, ou un pan de la liste). */
  const toitDessine = () => ctx.closed || ctx.vertices.length > 0 || (ctx.areas ?? []).some((a) => a.vertices.length >= 3);
  function flyToCenter(center: [number, number]) {
    // Rejeu 33 — avec un toit dessiné, la vue garde le toit ET le point choisi (jamais le seul point au zoom 19).
    const points = toitDessine() ? [center, ...ctx.vertices, ...(ctx.areas ?? []).flatMap((a) => a.vertices)] : [];
    if (points.length > 1) {
      const [lngs, lats] = [points.map((p) => p[0]), points.map((p) => p[1])];
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 80, maxZoom: 19, pitch: 0, duration: opts.reducedMotion ? 0 : 900 });
    } else {
      const target = { center, zoom: 19, pitch: 0 } as const;
      if (opts.reducedMotion) map.jumpTo(target);
      else map.flyTo({ ...target, essential: true });
    }
    // R72 D5 — la consigne de tracé n'est vraie que sans toit : un toit déjà dessiné n'est pas redemandé.
    setStatus(toitDessine() ? 'Carte recentrée sur l’adresse — votre toit dessiné n’a pas bougé.' : consigneOuverture(t.clickCornersToClose));
  }

  /** Ferme la liste de suggestions et réinitialise l'état combobox/aria. */
  function closeSuggestions() {
    suggestions = [];
    activeIdx = -1;
    if (suggestionsEl) {
      suggestionsEl.innerHTML = '';
      suggestionsEl.hidden = true;
    }
    addressEl?.setAttribute('aria-expanded', 'false');
    addressEl?.removeAttribute('aria-activedescendant');
  }

  /** Sélectionne la suggestion `i` : vole à son centre, remplit le champ, ferme la liste. */
  function selectSuggestion(i: number) {
    const s = suggestions[i];
    if (!s) return;
    if (addressEl) addressEl.value = s.valeur ?? s.label;
    flyToCenter(s.center);
    if (!toitDessine() || !etatSite(ctx)) localiserSite(ctx, 'adresse'); // T4-U4-013 — adresse retenue ; Rejeu 33 — toit tracé ET site déjà localisé : rien ne change
    closeSuggestions();
    rendreLaMainALaCarte();
  }

  /**
   * ACAL1904 — position posée : le focus quitte « Adresse ». Tant qu'il y restait, la carte d'adresse gardait
   * dépliés la mention du pays et les champs « Date de la photo » / « Source de cette date » (CSS
   * `:has(#rp9-address:focus)`), qui couvraient la carte : le premier clic de tracé tombait dans un champ.
   */
  function rendreLaMainALaCarte() {
    if (typeof document === 'undefined' || !addressEl || document.activeElement !== addressEl) return;
    const toile = (map as { getCanvas?: () => unknown }).getCanvas?.() as HTMLElement | undefined;
    if (toile && typeof toile.focus === 'function') toile.focus({ preventScroll: true });
    if (document.activeElement === addressEl) addressEl.blur();
  }

  /** (Re)peint la liste + met à jour la sélection clavier (aria-activedescendant). */
  function renderSuggestions() {
    if (!suggestionsEl) return;
    if (suggestions.length === 0) {
      closeSuggestions();
      return;
    }
    suggestionsEl.innerHTML = '';
    suggestions.forEach((s, i) => {
      const li = document.createElement('li');
      li.id = `rp9-suggestion-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === activeIdx));
      li.textContent = s.label;
      li.className =
        'cursor-pointer px-3 py-2.5 text-sm text-lune-soft' +
        (i === activeIdx ? ' bg-brass-400/20 text-white' : ' hover:bg-white/10');
      // mousedown (pas click) : se déclenche AVANT le blur du champ → la liste ne se
      // ferme pas avant la sélection.
      li.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        selectSuggestion(i);
      });
      suggestionsEl.appendChild(li);
    });
    suggestionsEl.hidden = false;
    addressEl?.setAttribute('aria-expanded', 'true');
    if (activeIdx >= 0) addressEl?.setAttribute('aria-activedescendant', `rp9-suggestion-${activeIdx}`);
    else addressEl?.removeAttribute('aria-activedescendant');
  }

  // W75 — jeton + AbortController anti-course : deux recherches concurrentes ne peuvent
  // plus « gagner » dans le désordre. Chaque appel incrémente geoToken, annule la requête
  // précédente, et ignore sa réponse si un appel plus récent est parti entre-temps.
  let geoToken = 0;
  let geoAbort: AbortController | null = null;
  /** ACAL506 — une ligne « Coordonnées collées » ; ACAL507 — puis, si besoin, la proposition
   *  d'échange (jamais appliquée sans le choix de l'utilisateur). */
  async function proposerCoordonnees(c: CoordonneesCollees, autoSelect: boolean, myToken: number, signal: AbortSignal) {
    suggestions = [{ label: libelleCoordonnees(c), center: [c.longitude, c.latitude], valeur: coordonneesNues(c) }];
    activeIdx = -1;
    if (autoSelect) { selectSuggestion(0); return; }
    renderSuggestions();
    setStatus(toitDessine() ? CHOISIR_SANS_COINS : t.chooseFromList); // Rejeu 33 — un toit tracé : on ne redemande pas ses coins
    const lieu = (lng: number, lat: number) => lieuDansLePays(lng, lat, opts.maptilerKey, opts.imagery?.pays, signal);
    const echange = proposerEchange(c, ...(await Promise.all([lieu(c.longitude, c.latitude), lieu(c.latitude, c.longitude)])));
    if (!echange || myToken !== geoToken || suggestions.length === 0) return;
    suggestions.push({
      label: libelleEchange(echange), center: [echange.longitude, echange.latitude], valeur: coordonneesNues(echange),
    });
    renderSuggestions();
  }
  // W93 — geocode RÉCUPÈRE jusqu'à 5 suggestions et peuple la liste ; il ne VOLE plus de
  // lui-même (sauf `autoSelect`, utilisé pour l'`initialQuery` programmatique). Le vol n'a
  // lieu QUE sur sélection (clic / Entrée), garde anti-course W75 conservée.
  async function geocode(query: string, autoSelect = false) {
    const myToken = ++geoToken;
    geoAbort?.abort();
    const ctrl = new AbortController();
    geoAbort = ctrl;
    const coll = lireCoordonneesCollees(query); // ACAL506 : couple collé, aucun appel au géocodeur
    if (coll) {
      if ('refus' in coll) { closeSuggestions(); setStatus(coll.refus); } else void proposerCoordonnees(coll, autoSelect, myToken, ctrl.signal);
      return;
    }
    setStatus(t.searchingAddress);
    try {
      // WJ41 — `language=fr` stays fixed regardless of page locale: Moroccan
      // addresses are indexed best in French in MapTiler/OSM, and changing the
      // returned address TEXT is a data-quality decision outside WJ41's scope
      // (system messages + placeholders), not a hardcoded UI string.
      const url = geocodeSearchUrl(query, opts.maptilerKey, projectCountry());
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error('geocode');
      const data = (await res.json()) as {
        features?: Array<{ center?: [number, number]; place_name?: string; text?: string }>;
      };
      if (myToken !== geoToken) return; // une recherche plus récente l'a emporté
      suggestions = (data.features ?? [])
        .filter((f): f is { center: [number, number]; place_name?: string; text?: string } => Array.isArray(f.center) && f.center.length === 2)
        .slice(0, 5)
        .map((f) => ({ label: f.place_name || f.text || query, center: f.center }));
      activeIdx = -1;
      if (suggestions.length === 0) {
        closeSuggestions();
        setStatus(t.addressNotFound);
        return;
      }
      if (autoSelect) {
        // appel programmatique (initialQuery) : on vole directement au 1ᵉʳ résultat.
        selectSuggestion(0);
        return;
      }
      renderSuggestions();
      setStatus(toitDessine() ? CHOISIR_SANS_COINS : t.chooseFromList); // Rejeu 33 — un toit tracé : on ne redemande pas ses coins
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || myToken !== geoToken) return; // annulée / périmée
      closeSuggestions();
      setStatus(t.searchUnavailable);
    }
  }

  // W2 — GÉOCODAGE INVERSE : le repère (lng, lat) → libellé d'adresse. Réutilise la clé
  // MapTiler et le MÊME garde anti-course que `geocode` (jeton `revToken` distinct +
  // AbortController), plus un `opts.signal` externe optionnel (annulation par l'appelant
  // si un nouveau repère est posé avant la fin). Endpoint reverse MapTiler :
  // /geocoding/{lng},{lat}.json — language=fr, country=ma. Retourne le meilleur
  // `place_name` (premier feature) ou null. NE LÈVE JAMAIS (parité avec geocode).
  let revToken = 0;
  let revAbort: AbortController | null = null;
  async function reverseGeocode(lng: number, lat: number, opts2: { signal?: AbortSignal } = {}): Promise<string | null> {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    const myToken = ++revToken;
    revAbort?.abort();
    const ctrl = new AbortController();
    revAbort = ctrl;
    // Si l'appelant fournit un signal, on relaie son abort vers notre contrôleur.
    opts2.signal?.addEventListener('abort', () => ctrl.abort(), { once: true });
    try {
      const url = geocodeReverseUrl(lng, lat, opts.maptilerKey, projectCountry());
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error('reverse-geocode');
      const data = (await res.json()) as { features?: Array<{ place_name?: string; text?: string }> };
      if (myToken !== revToken) return null; // un appel plus récent l'a emporté
      // Premier feature exploitable : on préfère son `place_name`, sinon son `text`.
      const best = (data.features ?? []).find(
        (f) => (typeof f.place_name === 'string' && f.place_name.length > 0) || (typeof f.text === 'string' && f.text.length > 0),
      );
      if (!best) return null;
      return best.place_name && best.place_name.length > 0 ? best.place_name : best.text ?? null;
    } catch {
      return null; // annulée / périmée / réseau : pas d'adresse, on n'écrase rien
    }
  }

  // W93 — saisie débouncée (~300 ms, comme le débounce billTimer) : peuple la liste au fil
  // de la frappe sans rafale de requêtes.
  let geoInputTimer: ReturnType<typeof setTimeout> | null = null;
  addressEl?.addEventListener('input', () => {
    const q = addressEl.value.trim();
    if (geoInputTimer != null) clearTimeout(geoInputTimer);
    if (q.length < 3) {
      closeSuggestions(); // trop court : pas de requête
      return;
    }
    geoInputTimer = setTimeout(() => {
      geoInputTimer = null;
      void geocode(q);
    }, 300);
  });

  // W93 — navigation clavier de la combobox : flèches déplacent la sélection,
  // Entrée valide, Échap ferme.
  addressEl?.addEventListener('keydown', (e) => {
    if (suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % suggestions.length;
      renderSuggestions();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + suggestions.length) % suggestions.length;
      renderSuggestions();
    } else if (e.key === 'Enter') {
      if (activeIdx >= 0) {
        e.preventDefault();
        selectSuggestion(activeIdx);
      }
    } else if (e.key === 'Escape') {
      closeSuggestions();
    }
  });
  // Fermer la liste quand le champ perd le focus (laisse le mousedown poser sa sélection).
  addressEl?.addEventListener('blur', () => {
    setTimeout(closeSuggestions, 100);
  });

  // W93 — soumission : valide la suggestion survolée, sinon la 1ᵉʳ disponible ; si la liste
  // est vide (Entrée avant toute frappe débouncée), lance une recherche auto-sélectionnée.
  searchForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (suggestions.length > 0) {
      selectSuggestion(activeIdx >= 0 ? activeIdx : 0);
      return;
    }
    const q = addressEl?.value.trim();
    if (!q) { setStatus(ADRESSE_VIDE); addressEl?.focus(); return; } // Lot 69
    void geocode(q, true);
  });

  monterAtelierPose(ctx, { setStatus: deps.setStatus, recalc: () => deps.updateAreaReadout() }); // CALX123 — atelier « surfaces de pose » (DOM autonome, aucune page à modifier)

  return {
    redrawTrace,
    setOptionalLayer,
    optionalLayerIds,
    setLayerState,
    setFond,
    fond: fondCourant,
    demarrerCalageFond,
    modeCalageFond,
    pointCalageFond,
    validerCalageFond,
    annulerCalageFond,
    ajusterFond,
    clavier,
    curseurClavier,
    gestesTrace,
    aideRaccourcis,
    modeClavier: () => modeClavierCourant,
    setModeClavier: (mode: ModeClavier) => {
      modeClavierCourant = mode;
    },
    enregistrerGestesClavier: (mode: ModeClavier, gestes: GestesAtelier) => {
      gestesParMode.set(mode, gestes);
    },
    addVertex,
    undoLastPoint,
    poserSegmentSaisi,
    geocode,
    reverseGeocode,
    relireImageCapture, // ACAL1405
  };
}
