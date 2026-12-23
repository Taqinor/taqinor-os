/**
 * Interface des OBSTACLES (zones d'exclusion) du builder pro-11 — sélection,
 * glissé-dessin, glissé-déplacement (avec mise à jour 3D en direct du mesh), et
 * édition (saisie exacte longueur/largeur + boutons + / − + suppression). Extrait
 * de roof-tool-pro11.ts (split modulaire 2026-06-20) — comportement INCHANGÉ.
 *
 * NB : ne PAS confondre avec la lib PURE `src/lib/obstacles.ts` (géométrie des
 * rectangles d'obstruction) — ce module n'est que l'UI/3D qui la pilote.
 *
 * Le DISPATCHER d'événements carte (mousedown/move/up, touch, click, dblclick)
 * reste dans l'entrée car il est PARTAGÉ avec le tracé ; il route vers les
 * fonctions exportées ici (beginDraw/moveDraw/endDraw/tryBeginMove/doMove/endMove).
 */
import * as maplibregl from 'maplibre-gl';
import {
  obstacleFromDrag,
  defaultObstacle,
  scaledObstacle,
  resizedObstacle,
  withHeight,
  withProvenance,
  duplicatedObstacle,
  gridPositions,
  isNonEngageable,
  OBSTACLE_STEP_FACTOR,
  type Obstacle,
  type ObstacleType,
  type ObstacleProvenance,
} from '../../lib/obstacles';
import { isSimplePolygon, type LngLat } from '../../lib/roof'; // ACAL77
import { OBSTACLE_TAP_PX, VERTEX_GRAB_PX, DEG2RAD, DEG2M } from './constants';
import { coinLePlusProche, type PoigneeEcran } from './poigneesSommets3d'; // ACAL1185
import { montreALEtape } from './presentationCarte'; // ACAL2080
import { insertionSurContour, supprimerSommet, metresParPixel, rayonCotePx0, ancreCoteObstacle } from './snap'; import { aretesApresInsertion, aretesApresSuppression } from './edges';
import { $, esc } from './dom';
import { type Ctx } from './context';
import {
  OBSTACLE_TYPES,
  aireObstacleM2,
  anneauObstacle,
  degagementObstacle,
  formeObstacle,
  lireGabaritsObstacle,
  lireGabaritsZone,
  obstacleCercle,
  obstacleDepuisGabarit,
  obstaclePolygone,
  motifDegagementType,
  poserDegagementsSociete,
  type GabaritObstacle,
  type GabaritZone,
  type ObstacleEtendu,
} from './types';
import {
  newEnvironmentObject,
  environmentNeedsFootprint,
  deplacerEnvironment,
  withEnvHeight,
  withCrownDiameter,
  withFootprintDims,
  withEvergreen,
  withPoleDiameter, // ACAL500
  withEpaisseurLigne, newLigneEnvironment, // ACAL501
  withFutureHeight, withSupposeCoupe, // ACAL502
  libelleGenreEnvironnement, // ACAL500
  type EnvironmentObject,
  type EnvironmentKind,
} from './environment';
import {
  EXCLUSION_NATURES,
  USAGE_CIRCULATION,
  aireAlleeM2,
  alleeCirculation,
  couloirDepuisAxe,
  deplacerAllee,
  exclusionColor, titreZone,
  exclusionZoneFromDrag,
  exclusionZoneRing,
  largeurAlleeDepuisReglages,
  poserMotifAvecLien, // ACAL1737 (revue)
  modulesSurAllee,
  withZoneNature,
  withZoneSetback,
  withZoneHeight,
  withZoneLabel,
  type ExclusionZone,
  type ExclusionNature,
  type ModulePose,
  prochainId, // ACAL64
  tousLesObstacles, // ACAL64
} from './zones';
import { suivreAlt } from './altTracker';
import { viderObstaclesAnnulable, LIBELLE_EFFACER_OBSTACLES_DU_PAN } from './bandeauAnnuler'; // ACAL413
import { bandesDepuisGabarit, estBande } from './bandeGabarit'; // ACAL1432
import { motifPanVerrouille } from './panVerrouille'; // ACAL520
import { obstacleHorsDesPans, MOTIF_OBSTACLE_HORS_PAN, positionDeCopie, obstacleDansLePan, obstaclesSurLeToit, pansDuToit, panQuiContient, rangerDansLeurPan, panDuClic, obstaclesDuPan, motifApresGeste, panQuiRecoit } from './obstacleHorsToit'; // ACAL2143, lot 65, Rejeu 32, D-ACAL-317

/** CAL72 — provenances proposées (vocabulaire `core.calepinage.types.Provenance`), avec
 *  libellé FR + note « bloque le compte » pour PLAN/DEVINE. */
const OBSTACLE_PROVENANCES: { id: ObstacleProvenance; label: string }[] = [
  { id: 'RELEVE', label: 'Relevé sur place' },
  { id: 'RELEVE_DOUTEUX', label: 'Relevé douteux' },
  { id: 'DECLARE_CLIENT', label: 'Déclaré par le client' },
  { id: 'PLAN', label: 'Depuis un plan (bloque le compte)' },
  { id: 'DEVINE', label: 'Deviné (bloque le compte)' },
  { id: 'ECARTE', label: 'Écarté' },
];

// ————————————————————————————————————————————————————————————————————————
// CALX91 — GESTES SUR LES SOMMETS D'UN CONTOUR FERMÉ
//
// Le glissé d'un sommet existant était le SEUL geste possible après fermeture. On ajoute
// deux gestes (parité Aurora SmartRoof) : double-clic sur une arête = insertion d'un sommet
// au projeté orthogonal, Alt+clic sur un sommet = suppression. La décision « quel geste »
// est isolée ici, PURE, pour être prouvée sans carte ni DOM.
// ————————————————————————————————————————————————————————————————————————

/** Geste déclenché par un appui sur un sommet du tracé. */
export type GesteSommet = 'deplacer' | 'supprimer' | 'aucun';

/**
 * CALX91 — quel geste un appui sur un sommet déclenche. Alt maintenue = SUPPRESSION, jamais
 * un glissé (sinon les deux partent ensemble et le contour part à la dérive). Hors contour
 * fermé, ou en mode obstacle / disposition, aucun geste sommet n'existe : gardes identiques
 * à celles du glissé de sommet W92, donc le comportement d'aujourd'hui est inchangé tant
 * qu'Alt n'est pas maintenue.
 */
export function gesteSommet(etat: {
  sommet: number | null;
  altEnfoncee: boolean;
  ferme: boolean;
  modeObstacle: boolean;
  modeDisposition: boolean;
}): GesteSommet {
  if (!etat.ferme || etat.modeObstacle || etat.modeDisposition) return 'aucun';
  if (etat.sommet == null) return 'aucun';
  return etat.altEnfoncee ? 'supprimer' : 'deplacer';
}

// ————————————————————————————————————————————————————————————————————————
// CALX105 — POSER UN ARBRE OU UN BÂTIMENT VOISIN AU CLIC, LE DÉPLACER AU GLISSÉ
//
// Un objet d'environnement atterrissait TOUJOURS au même endroit — 10 m au sud du centroïde
// — et ne se repositionnait ensuite que par saisie numérique ; le message le disait mot pour
// mot (« posé au sud du toit »). Parité PV*SOL : les objets d'ombrage se placent à l'échelle
// réelle sur la carte. Le clic donne le CENTRE, le glissé du marqueur le déplace.
//
// LES DIMENSIONS RESTENT SAISIES : poser ou déplacer un objet ne lui invente ni hauteur ni
// emprise — un objet sans hauteur saisie ne porte toujours AUCUNE ombre.
// ————————————————————————————————————————————————————————————————————————

/** Geste déclenché par un appui sur la carte, côté objets d'environnement. */
export type GesteEnvironnement = 'poser' | 'deplacer' | 'aucun';

/**
 * CALX105 — quel geste d'environnement un appui déclenche. Un mode de pose ARMÉ l'emporte
 * (le clic suivant pose l'objet) ; sinon un marqueur sous le doigt se glisse. Les modes
 * obstacle et disposition gardent la main sur le geste : rien ne change pour eux.
 */
export function gesteEnvironnement(etat: {
  poseArmee: EnvironmentKind | null;
  marqueur: string | null;
  modeObstacle: boolean;
  modeDisposition: boolean;
}): GesteEnvironnement {
  if (etat.modeObstacle || etat.modeDisposition) return 'aucun';
  if (etat.poseArmee) return 'poser';
  return etat.marqueur != null ? 'deplacer' : 'aucun';
}

/** Glissé d'un marqueur d'environnement en cours (mêmes champs que `ctx.moveObs`). */
export interface GlisseEnvironnement {
  id: string;
  startLng: number;
  startLat: number;
  centerLng: number;
  centerLat: number;
  moved: boolean;
}

/** CALX105 — ouvre un glissé sur l'objet `o`, depuis le point saisi. */
export function debutGlisseEnvironnement(o: EnvironmentObject, lngLat: LngLat): GlisseEnvironnement {
  return {
    id: o.id,
    startLng: lngLat[0],
    startLat: lngLat[1],
    centerLng: o.centerLng,
    centerLat: o.centerLat,
    moved: false,
  };
}

/**
 * CALX105 — avance un glissé : rend le nouveau centre (delta lng/lat, qui annule le
 * parallaxe de la vue inclinée — même règle que le glissé d'obstacle) et dit s'il faut
 * pousser un pas d'historique. CAL100 : UNE SEULE photo pour tout le glissé, juste avant le
 * PREMIER mouvement réel — un simple tap de sélection ne laisse donc rien à annuler.
 */
export function avancerGlisseEnvironnement(
  glisse: GlisseEnvironnement,
  lngLat: LngLat,
): { centre: LngLat; pousserHistorique: boolean } {
  const pousserHistorique = !glisse.moved;
  glisse.moved = true;
  return {
    centre: [
      glisse.centerLng + (lngLat[0] - glisse.startLng),
      glisse.centerLat + (lngLat[1] - glisse.startLat),
    ],
    pousserHistorique,
  };
}

/** Dépendances injectées (carte + recalcul complet + bandeau de statut). */
export interface ObstaclesUiDeps {
  /** La carte MapLibre (sources GeoJSON + requêtes de features + pan/curseur). */
  map: maplibregl.Map;
  /** Recalcul complet (re-pavage + production) après modification d'obstacle. */
  recalc: () => void;
  /** Affiche un message dans le bandeau de statut. */
  setStatus: (msg: string) => void;
  /** W92 — re-dessine la ligne + les pastilles de sommets après un glissé/undo. */
  redrawTrace: () => void;
  /** CAL66/CAL67 — recalcule l'ombrage VIVANT (matrice de dérate + facteur annuel +
   *  carte d'accès solaire) après un changement de hauteur d'obstacle ou d'objet
   *  d'environnement : ces deux-là ombrent désormais réellement. Optionnel — absent,
   *  seul le re-pavage (`recalc`) a lieu, comportement d'avant CAL66. */
  recomputeShading?: () => void;
  /** CALX403 — les modules POSÉS du pan actif (repère + emprise au sol en ENU) et
   *  l'origine de la scène, pour COMPTER ceux qui chevauchent une allée de circulation.
   *  Optionnel : absent, le bandeau d'allée ne parle QUE du couloir (surface retirée) —
   *  jamais un compte de modules inventé. Cette fonction ne supprime jamais rien. */
  modulesPoses?: () => { modules: ModulePose[]; origine: LngLat };
  /** ACAL1185 — positions écran des poignées 3D des coins (vue inclinée) ; [] ou absente = on lit `rp9-pts`. */
  positionsPoigneesEcran?: () => PoigneeEcran[];
  /** Lot 65 — active un autre pan (« Voir ») : un obstacle posé ou déplacé rejoint le pan qui contient son centre. Absente : tout reste au pan actif. */ selectArea?: (id: string) => void;
}

export interface ObstaclesUi {
  redrawObstacles: () => void;
  /** ACAL1409 — `fn` est rappelée après CHAQUE dessin des obstacles (pose, glissé, suppression, hydratation). */
  apresRedessin: (fn: () => void) => void;
  /** CAL69 — re-dessine le calque des zones d'exclusion. */
  redrawExclusionZones: () => void;
  /** CAL69 — arme le tracé d'une zone de cette nature (le glissé suivant la crée). */
  beginZone: (nature: ExclusionNature) => void;
  setPreviewRect: (a: LngLat, b: LngLat) => void;
  clearPreview: () => void;
  syncObsEdit: () => void;
  selectObstacle: (id: string | null) => void;
  updateSelected: (transform: (o: Obstacle) => Obstacle) => void;
  deleteSelected: () => void;
  addObstacle: (o: Obstacle) => void;
  /** ACAL531 — pose un obstacle PROPOSÉ (contour géoréférencé) : provenance DEVINE, hauteur vide. */
  poserObstacleDepuisContour: (contour: unknown, type: unknown) => { ok: true; id: string } | { ok: false; motif: string };
  obstacleAtPoint: (pt: maplibregl.Point) => string | null; /** Rejeu 32 — le pan non actif sous un clic (toit fermé), sinon null. */ panDuClic: (pt: LngLat, surObstacle: boolean) => string | null;
  setObstacleMode: (on: boolean) => void;
  beginDraw: (lngLat: LngLat, point: maplibregl.Point) => void;
  moveDraw: (lngLat: LngLat) => void;
  endDraw: (lngLat: LngLat, point: maplibregl.Point) => void;
  tryBeginMove: (lngLat: LngLat, point: maplibregl.Point) => boolean;
  doMove: (lngLat: LngLat) => void;
  endMove: () => void;
  // W92 — glissé d'un SOMMET du tracé (généralisation du glissé d'obstacle).
  vertexAtPoint: (pt: maplibregl.Point) => number | null;
  tryBeginVertexMove: (lngLat: LngLat, point: maplibregl.Point) => boolean;
  doVertexMove: (lngLat: LngLat) => void;
  endVertexMove: () => void;
  // CALX105 — pose au clic + glissé d'un marqueur d'objet d'environnement. Le module câble
  // lui-même la carte ; ces méthodes restent exposées pour l'hôte qui préfère router.
  /** Marqueur d'environnement touché au point écran, ou null. */
  envAtPoint: (pt: maplibregl.Point) => string | null;
  /** Arme la pose d'un arbre/bâtiment (le clic carte suivant donne le centre) ; null désarme. */
  armerPoseEnvironment: (kind: EnvironmentKind | null) => void;
  /** Pose l'objet au point donné (aucune dimension n'est déduite). */
  poserEnvironment: (kind: EnvironmentKind, centre: LngLat) => void;
  tryBeginEnvMove: (lngLat: LngLat, point: maplibregl.Point) => boolean;
  doEnvMove: (lngLat: LngLat) => void;
  endEnvMove: () => void;
  /** Re-dessine les marqueurs d'environnement. */
  redrawEnvironment: () => void;
  /** ACAL1406 — après une hydratation : liste ET marqueurs relus, puis l'ombrage recalculé. */
  relireEnvironment: () => void;
  // CALX103/CALX104/CALX403 — modes de tracé « à la volée » (clics successifs).
  /** Arme (ou désarme, `null`) un tracé : obstacle polygonal, obstacle circulaire, pose
   *  d'un gabarit société, ou allée de circulation. */
  armerTrace: (mode: ModeTrace | null) => void;
  /** Le mode de tracé armé, ou null. */
  modeTraceArme: () => ModeTrace | null;
  /** CALX104 — les gabarits d'obstacle lus dans les réglages société (liste VIDE tant que
   *  la société n'a rien saisi — le dépôt n'en livre aucun). */
  gabaritsObstacle: () => GabaritObstacle[];
  /** CALX403 — les repères des modules posés qui chevauchent une allée de circulation.
   *  AUCUN module n'est supprimé : ils sont comptés. */
  modulesSurAllees: () => string[];
  /** Lot 15 — Échap : abandonne le tracé commencé et quitte l'outil obstacle/zone ; rien n'est posé ni retiré. */
  quitterOutil: () => { ok: true; texte: string } | { ok: false; motif: string };
}

/** Critique lot 25 (k) C1 — Suppr en outil obstacle ou zone sans rien à retirer : la vraie raison, jamais « pas disponible ». */
export const MOTIF_SUPPR_SANS_SELECTION = 'Suppr : aucun obstacle sélectionné — cliquez d’abord sur l’obstacle à retirer.';

/** Critique L (L4) — Suppr au clavier en outil obstacle ou zone, sur un hôte ERP (`onApiReady`). */
export interface SupprClavierCarte {
  /** Un écran qui PREND Suppr est monté : signal EXPLICITE de cet écran (`RaccourcisAtelier.jsx` →
   *  `api.ecranDesRaccourcis(true)`), jamais déduit de la seule présence de `onApiReady`. */
  ecranMonte: () => boolean;
  /** Quelque chose à retirer : obstacle sélectionné ou sélection de pose. */
  aRetirer: () => boolean;
  /** Le retrait de la carte — le MÊME geste que `raccourcis.supprimer`. */
  retirer: () => void;
}

/** Lot 15 — les gestes clavier des modes obstacle et zone (table : Échap « Sortir du mode en cours »).
 *  Critique lot 25 (k) C1 + critique L (L4) — `suppr` (hôte ERP) : rien à retirer → la vraie raison ; un écran monté
 *  qui prend Suppr → le plan DÉCLINE (`null`, aucune phrase : l'écran retire) ; aucun écran (mode lead de
 *  `ToitureDesign`, coque sans contexte) → la carte retire elle-même, UNE fois. Sans `suppr` (page publique), aucun
 *  geste Suppr : le plan dit, comme avant, qu'il n'est pas disponible dans ce mode. */
export function gestesObstacle(ui: Pick<ObstaclesUi, 'quitterOutil'>, suppr?: SupprClavierCarte) {
  if (!suppr) return { sortir: ui.quitterOutil };
  return {
    sortir: ui.quitterOutil,
    supprimer: () => {
      if (!suppr.aRetirer()) return { ok: false as const, motif: MOTIF_SUPPR_SANS_SELECTION };
      if (suppr.ecranMonte()) return null;
      suppr.retirer();
      return { ok: true as const, texte: 'Sélection supprimée (Ctrl+Z pour annuler).' };
    },
  };
}

/** ACAL77 — motif affiché quand un glissé de sommet ferait croiser le contour (même mot que
 *  `snap.ts` pour la suppression : « nœud papillon »). */
export const MOTIF_SOMMET_CROISE = 'Déplacement refusé : le contour se croiserait (nœud papillon) — rapprochez le sommet de ses voisins.';


// ACAL2143 — la règle « hors du toit » vit dans `obstacleHorsToit.ts` (fichier > 2 000 lignes) ; ré-exportée telle quelle.
export { obstacleHorsDesPans, MOTIF_OBSTACLE_HORS_PAN, obstaclesSurLeToit, pansDuToit, obstaclesDuPan };

/** ACAL77 — le sommet `idx` d'un contour FERMÉ peut-il aller en `cible` sans que le contour
 *  se croise ? PURE : la garde unique `isSimplePolygon` (lib/roof.ts) sur le candidat. */
export function deplacementSommetAdmis(vertices: readonly LngLat[], idx: number, cible: LngLat): boolean {
  if (idx < 0 || idx >= vertices.length) return false;
  return isSimplePolygon(vertices.map((v, i) => (i === idx ? ([cible[0], cible[1]] as LngLat) : v)));
}

/** CALX103/CALX104/CALX403 — les tracés « à la volée » que l'atelier sait armer. */
export type ModeTrace = 'polygone' | 'cercle' | 'gabarit' | 'allee' | 'ligne';

export function createObstaclesUi(ctx: Ctx, deps: ObstaclesUiDeps): ObstaclesUi {
  const { map, recalc, setStatus, redrawTrace } = deps;

  /** CAL66/CAL67 — re-pavage PUIS recalcul de l'ombrage vivant : une hauteur d'obstacle
   *  ou un objet d'environnement change à la fois la surface utile ET les ombres. */
  function recalcWithShading() {
    deps.recalc();
    deps.recomputeShading?.();
  }

  // FeatureCollection vide réutilisable (efface une source) — identique à l'entrée.
  const empty = { type: 'FeatureCollection', features: [] } as const;
  const srcOf = (id: string) => map.getSource(id) as maplibregl.GeoJSONSource | undefined;

  /** Décimal à 1 chiffre, à la française (identique à l'entrée). */
  const fmt1 = (n: number): string =>
    n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  /** CALX103/CALX104 — les cotes AFFICHÉES suivent la forme réelle : le rayon SAISI d'un
   *  disque, le nombre de sommets et l'aire d'un polygone, et le rectangle sinon. La boîte
   *  `lengthM × widthM` reste rappelée pour les formes qui ne sont pas des rectangles —
   *  c'est le repli que tout lecteur du document retrouve. */
  const dimsLabel = (obs: Obstacle) => {
    const o = obs as ObstacleEtendu;
    const boite = `${fmt1(o.lengthM)} × ${fmt1(o.widthM)} m`;
    const forme = formeObstacle(o);
    if (forme === 'cercle' && o.rayonM != null) {
      return `disque r = ${fmt1(o.rayonM)} m (boîte ${boite})`;
    }
    if (forme === 'polygone' && Array.isArray(o.contour)) {
      return `polygone ${o.contour.length} sommets · ${fmt1(aireObstacleM2(o))} m² (boîte ${boite})`;
    }
    return boite;
  };

  // — DOM des obstacles —
  const obstacleBtn = $<HTMLButtonElement>('rp9-obstacle');
  const obstacleClearBtn = $<HTMLButtonElement>('rp9-obstacle-clear');
  if (obstacleClearBtn) obstacleClearBtn.textContent = LIBELLE_EFFACER_OBSTACLES_DU_PAN; // lot 69 — l'action ne touche que le pan actif
  const obsEditPanel = $('rp9-obs-edit');
  const obsLengthEl = $<HTMLInputElement>('rp9-obs-length');
  const obsWidthEl = $<HTMLInputElement>('rp9-obs-width');
  const obsDimsEl = $('rp9-obs-dims');
  const obsDeleteBtn = $<HTMLButtonElement>('rp9-obs-delete');
  const obsPlusBtn = $<HTMLButtonElement>('rp9-obs-plus');
  const obsMinusBtn = $<HTMLButtonElement>('rp9-obs-minus');
  // CAL66 — hauteur saisie.
  const obsHeightEl = $<HTMLInputElement>('rp9-obs-height');
  // CAL72 — provenance + bandeau de non-engageabilité.
  const obsEngageEl = $('rp9-obs-engage');
  // CAL73 — duplication + pose en trame.
  const obsDuplicateBtn = $<HTMLButtonElement>('rp9-obs-duplicate');
  const obsGridSpacingEl = $<HTMLInputElement>('rp9-obs-grid-spacing');
  const obsGridColsEl = $<HTMLInputElement>('rp9-obs-grid-cols');
  const obsGridRowsEl = $<HTMLInputElement>('rp9-obs-grid-rows');
  const obsGridPlaceBtn = $<HTMLButtonElement>('rp9-obs-grid-place');

  // PV61 — SÉLECTEUR « type d'obstacle ». Le type ne change pas la géométrie du
  // rectangle : il fixe le DÉGAGEMENT laissé autour (cheminée 0,50 m ↔ antenne 0,30 m).
  // Le sélecteur est créé ICI s'il n'existe pas déjà dans la page (le panneau d'édition
  // d'obstacle est partagé par plusieurs pages) — aucune page n'a à être modifiée, et une
  // page qui fournit déjà `#rp9-obs-type` garde SON markup.
  const obsTypeEl = ensureTypePicker();
  function ensureTypePicker(): HTMLSelectElement | null {
    const existing = $<HTMLSelectElement>('rp9-obs-type');
    if (existing) return existing;
    if (!obsEditPanel || typeof document.createElement !== 'function') return null;
    const label = document.createElement('label');
    label.className = 'rp9-obs-type-row';
    label.setAttribute('for', 'rp9-obs-type');
    label.textContent = 'Type d’obstacle ';
    const select = document.createElement('select');
    select.id = 'rp9-obs-type';
    select.className = 'rp9-input';
    for (const t of OBSTACLE_TYPES) {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.label;
      select.appendChild(opt);
    }
    label.appendChild(select);
    obsEditPanel.insertBefore(label, obsEditPanel.firstElementChild?.nextSibling ?? null); // ACAL1441 — le titre reste en tête
    return select;
  }
  /** Libellé du dégagement courant (m), affiché sous le sélecteur. CALX104 — un obstacle
   *  posé depuis un gabarit porte SON dégagement, qui prime sur celui de son type : on dit
   *  alors lequel s'applique ET d'où il vient (la source saisie par la société). */
  const clearanceLabel = (obs: Obstacle): { mesure: string; note: string | null } => {
    const o = obs as ObstacleEtendu;
    const mesure = `Dégagement autour : ${fmt1(degagementObstacle(o))} m`;
    // ACAL499 — type neuf : la source du chiffre (société ou recul de base).
    const motif = motifDegagementType(o.type);
    if (o.degagementM == null) return { mesure, note: motif ? `(${motif})` : null };
    // ACAL1441 — la source passe en note à part : la mesure reste sur une ligne.
    return { mesure, note: `(gabarit de votre société — ${o.sourceDegagement ?? 'source non renseignée'})` };
  };

  // CAL72 — SÉLECTEUR « provenance ». Même pattern que le sélecteur de type (PV61) : créé
  // ICI s'il n'existe pas déjà (aucune page n'a à être modifiée).
  const obsProvenanceEl = ensureProvenancePicker();
  function ensureProvenancePicker(): HTMLSelectElement | null {
    const existing = $<HTMLSelectElement>('rp9-obs-provenance');
    if (existing) return existing;
    if (!obsEditPanel || typeof document.createElement !== 'function') return null;
    const label = document.createElement('label');
    label.className = 'rp9-obs-provenance-row';
    label.setAttribute('for', 'rp9-obs-provenance');
    label.textContent = 'Provenance ';
    const select = document.createElement('select');
    select.id = 'rp9-obs-provenance';
    select.className = 'rp9-input';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = 'Non renseignée';
    select.appendChild(noneOpt);
    for (const p of OBSTACLE_PROVENANCES) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label;
      select.appendChild(opt);
    }
    label.appendChild(select);
    obsEditPanel.insertBefore(label, obsEditPanel.firstElementChild?.nextSibling ?? null); // ACAL1441 — le titre reste en tête
    return select;
  }

  // ═══════════ CAL67 — objets d'ENVIRONNEMENT (arbres/bâtiments voisins, HORS contour) ═══
  // Panneau créé UNE fois si l'hôte ne le fournit pas déjà (même pattern que le sélecteur
  // de type d'obstacle) : deux boutons « Ajouter » + une liste éditable (hauteur/diamètre
  // ou longueur×largeur/feuillage + suppression). Position de pose : décalée au SUD du
  // centroïde du tracé (hors contour, sans détection automatique — l'utilisateur ajuste
  // ensuite la position via les coordonnées affichées).
  ensureEnvPanel();
  function ensureEnvPanel(): HTMLElement | null {
    const existing = $('rp9-env-panel');
    if (existing) return existing;
    const anchor = obstacleBtn?.parentElement ?? obsEditPanel?.parentElement ?? null;
    if (!anchor || typeof document.createElement !== 'function') return null;
    const panel = document.createElement('div');
    panel.id = 'rp9-env-panel';
    panel.className = 'rp9-env-panel mt-2';
    // CALX105 — les boutons ARMENT la pose : c'est le clic sur la carte qui donne le centre.
    panel.innerHTML =
      `<div class="flex gap-2">` +
      `<button type="button" id="rp9-env-add-tree" class="rp9-btn" aria-pressed="false">🌳 Poser un arbre</button>` +
      `<button type="button" id="rp9-env-add-ligne" class="rp9-btn" aria-pressed="false">Tracer une haie ou un mur</button>` + // ACAL501
      `<button type="button" id="rp9-env-add-building" class="rp9-btn" aria-pressed="false">🏢 Poser un bâtiment voisin</button>` +
      `<button type="button" id="rp9-env-add-pole" class="rp9-btn" aria-pressed="false">Poser un poteau</button>` + // ACAL500
      `</div><ul id="rp9-env-list" class="mt-2 flex flex-col gap-1 text-xs"></ul>`;
    anchor.appendChild(panel);
    return panel;
  }
  const envAddTreeBtn = $<HTMLButtonElement>('rp9-env-add-tree');
  const envAddBuildingBtn = $<HTMLButtonElement>('rp9-env-add-building');
  const envAddPoleBtn = $<HTMLButtonElement>('rp9-env-add-pole'); // ACAL500
  const envListEl = $('rp9-env-list');

  function envList(): EnvironmentObject[] {
    if (!ctx.environment) ctx.environment = [];
    return ctx.environment;
  }

  // CALX105 — mode de pose ARMÉ (le prochain clic carte pose l'objet), et glissé en cours.
  let poseArmee: EnvironmentKind | null = null;
  let glisseEnv: GlisseEnvironnement | null = null;

  const envKindLabel = libelleGenreEnvironnement; // ACAL500 — une seule table des libellés

  /** Arme/désarme la pose d'un objet : le clic suivant sur la carte donnera son centre. */
  function armerPose(kind: EnvironmentKind | null) {
    poseArmee = kind;
    envAddTreeBtn?.setAttribute('aria-pressed', String(kind === 'arbre'));
    envAddBuildingBtn?.setAttribute('aria-pressed', String(kind === 'batiment'));
    envAddPoleBtn?.setAttribute('aria-pressed', String(kind === 'poteau'));
    if (typeof map.getCanvas === 'function') {
      const canvas = map.getCanvas();
      if (canvas) canvas.style.cursor = kind ? 'crosshair' : '';
    }
  }

  /** CALX105 — pose l'objet AU POINT CLIQUÉ. Aucune dimension n'est déduite : l'objet naît
   *  sans hauteur ni emprise, et l'écran demande de les saisir. */
  function poserEnvironment(kind: EnvironmentKind, centre: LngLat) {
    ctx.pushWorkshopHistory?.();
    const id = prochainId('env', ctx.environment ?? []); // ACAL64
    envList().push(newEnvironmentObject(id, kind, centre));
    armerPose(null);
    renderEnvList();
    redrawEnvironment();
    recalcWithShading();
    setStatus(`${envKindLabel(kind)} posé à l’endroit cliqué — saisissez sa hauteur et ses dimensions (sans elles, il ne porte aucune ombre).`);
  }

  function updateEnvironment(id: string, transform: (o: EnvironmentObject) => EnvironmentObject) {
    const list = envList();
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return;
    ctx.pushWorkshopHistory?.();
    list[idx] = transform(list[idx]);
    renderEnvList();
    redrawEnvironment();
    recalcWithShading();
  }

  function deleteEnvironment(id: string) {
    const list = envList();
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return;
    ctx.pushWorkshopHistory?.();
    list.splice(idx, 1);
    renderEnvList();
    redrawEnvironment();
    recalcWithShading();
  }

  // ————————————————————————————————————————————————————————————————————
  // CALX105 — MARQUEURS DES OBJETS D'ENVIRONNEMENT SUR LA CARTE
  // Ils n'existaient nulle part sur la carte (seulement dans la liste et la 3D) : sans
  // marqueur, il n'y a rien à cliquer ni à glisser. La source et la couche sont créées ICI,
  // défensivement (style pas encore chargé, mode capture… = no-op silencieux).
  // ————————————————————————————————————————————————————————————————————
  function ensureEnvLayer(): boolean {
    if (typeof map.getSource !== 'function' || typeof map.addSource !== 'function') return false;
    try {
      // R72 D9 — la ligne d'une haie / d'un mur, sous les marqueurs (qui restent saisissables).
      if (!map.getSource('rp9-env-lignes')) map.addSource('rp9-env-lignes', { type: 'geojson', data: empty } as never);
      if (!map.getLayer?.('rp9-env-lignes')) {
        map.addLayer({
          id: 'rp9-env-lignes',
          type: 'line',
          source: 'rp9-env-lignes',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#84cc16', 'line-width': 5, 'line-opacity': 0.9 },
        } as never);
      }
      if (!map.getSource('rp9-env')) map.addSource('rp9-env', { type: 'geojson', data: empty } as never);
      if (!map.getLayer?.('rp9-env')) {
        map.addLayer({
          id: 'rp9-env',
          type: 'circle',
          source: 'rp9-env',
          paint: {
            'circle-radius': 7,
            // Vert pour un arbre, gris pour un bâtiment : deux objets qu'on ne doit pas
            // confondre à l'œil, et deux couleurs distinctes de celles des obstacles/zones.
            'circle-color': ['case', ['==', ['get', 'kind'], 'arbre'], '#22c55e', '#94a3b8'],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#0f172a',
          },
        } as never);
      }
      return true;
    } catch {
      return false; // style pas prêt : le prochain appel retrouvera la carte
    }
  }

  /** R72 D9 — une haie / un mur (`ligne`) se dessine comme sa LIGNE, à sa vraie longueur (son tracé SAISI) ;
   *  le point du marqueur reste la poignée de déplacement. Un tracé de moins de 2 points ne dessine rien. */
  function lignesEnvironnement() {
    return envList()
      .filter((o) => o.kind === 'ligne' && (o.trace?.length ?? 0) >= 2)
      .map((o) => ({
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: (o.trace ?? []).map((p) => [p[0], p[1]]) },
        properties: { id: o.id, kind: o.kind },
      }));
  }

  /** CALX105 — (re)dessine un marqueur par objet d'environnement. */
  function redrawEnvironment() {
    if (!ensureEnvLayer()) return;
    srcOf('rp9-env-lignes')?.setData({ type: 'FeatureCollection', features: lignesEnvironnement() } as never); // R72 D9
    srcOf('rp9-env')?.setData({
      type: 'FeatureCollection',
      features: envList().map((o) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [o.centerLng, o.centerLat] },
        properties: { id: o.id, kind: o.kind },
      })),
    } as never);
  }

  /** Marqueur d'environnement touché au point écran `pt` — MÊME tolérance de saisie que le
   *  glissé de sommet (`VERTEX_GRAB_PX`, doigt ⊃ pastille). */
  function envAtPoint(pt: maplibregl.Point): string | null {
    if (typeof map.queryRenderedFeatures !== 'function' || !map.getLayer?.('rp9-env')) return null;
    const box: [maplibregl.Point, maplibregl.Point] = [
      { x: pt.x - VERTEX_GRAB_PX, y: pt.y - VERTEX_GRAB_PX } as maplibregl.Point,
      { x: pt.x + VERTEX_GRAB_PX, y: pt.y + VERTEX_GRAB_PX } as maplibregl.Point,
    ];
    const hits = map.queryRenderedFeatures(box, { layers: ['rp9-env'] });
    const id = hits[0]?.properties?.id;
    return typeof id === 'string' ? id : null;
  }

  /** Tente de saisir un marqueur d'environnement pour le déplacer. */
  function tryBeginEnvMove(lngLat: LngLat, point: maplibregl.Point): boolean {
    const marqueur = envAtPoint(point);
    const geste = gesteEnvironnement({
      poseArmee,
      marqueur,
      modeObstacle: ctx.obstacleMode,
      modeDisposition: ctx.layoutMode,
    });
    if (geste !== 'deplacer' || !marqueur) return false;
    const o = envList().find((x) => x.id === marqueur);
    if (!o) return false;
    glisseEnv = debutGlisseEnvironnement(o, lngLat);
    map.dragPan?.disable?.();
    return true;
  }

  function doEnvMove(lngLat: LngLat) {
    if (!glisseEnv) return;
    const list = envList();
    const idx = list.findIndex((x) => x.id === glisseEnv!.id);
    if (idx < 0) return;
    const { centre, pousserHistorique } = avancerGlisseEnvironnement(glisseEnv, lngLat);
    if (pousserHistorique) ctx.pushWorkshopHistory?.(); // CAL100 — une seule photo par glissé
    list[idx] = deplacerEnvironment(list[idx], centre);
    redrawEnvironment();
  }

  function endEnvMove() {
    if (!glisseEnv) return;
    const bouge = glisseEnv.moved;
    glisseEnv = null;
    map.dragPan?.enable?.();
    ctx.suppressClick = true; // pas de pose/désélection parasite au click de synthèse
    // L'ombrage ne change que si l'objet a RÉELLEMENT bougé.
    if (bouge) {
      renderEnvList();
      recalcWithShading();
    }
  }

  function renderEnvList() {
    if (!envListEl) return;
    const list = envList();
    if (!list.length) {
      envListEl.innerHTML = '';
      return;
    }
    envListEl.innerHTML = list
      .map((o) => {
        const kindLabel = libelleGenreEnvironnement(o.kind);
        // R72 D10 — chaque champ porte un libellé VISIBLE (le <label> l'enveloppe : nom accessible) avec son unité.
        const champ = (cle: string, libelle: string, valeur: string, largeur = 'w-24') =>
          `<label class="flex items-center gap-1"><span>${libelle}</span><input type="text" inputmode="decimal" data-env-${cle}="${o.id}" value="${valeur}" class="rp9-input ${largeur}" /></label>`;
        const num = (n: number | undefined | null) => (n != null ? fmt1(n) : '');
        const dimsInputs = o.kind === 'poteau' // ACAL500 — diamètre SAISI
          ? champ('pole', 'Diamètre (m)', num(o.diameterM))
          : o.kind === 'ligne' // ACAL501 — épaisseur SAISIE
            ? champ('epaisseur', 'Épaisseur (m)', num(o.epaisseurM))
          : o.kind === 'arbre'
            ? `${champ('crown', 'Ø houppier (m)', num(o.crownDiameterM))}
               <label class="flex items-center gap-1"><input type="checkbox" data-env-evergreen="${o.id}" ${o.evergreen ? 'checked' : ''} /> persistant</label>
               ${champ('hfut', 'Hauteur dans N ans (m)', num(o.hauteurFutureM))}
               ${champ('dans', 'N (années)', o.dansAns != null ? String(o.dansAns) : '', 'w-16')}
               ${o.hauteurFutureM != null && o.dansAns != null ? `<span data-env-futur="${o.id}">dans ${o.dansAns} ans : ${fmt1(o.hauteurFutureM)} m</span>` : ''}
               <span data-env-futur-motif="${o.id}" class="w-full text-alert-300" role="alert" hidden></span>
               <label class="flex items-center gap-1"><input type="checkbox" data-env-coupe="${o.id}" ${o.supposeCoupe ? 'checked' : ''} /> Supposer coupé</label>`
            : `${champ('length', 'Longueur (m)', num(o.lengthM))}
               ${champ('width', 'Largeur (m)', num(o.widthM))}`;
        // CORRECTIF — hauteur saisie mais AUCUNE emprise : l'objet ne porte aucune ombre
        // (aucune demi-largeur de repli n'est inventée) et l'écran le dit explicitement.
        const emprise = environmentNeedsFootprint(o)
          ? `<span data-env-emprise="${o.id}" class="text-alert-300">${o.kind === 'poteau' ? 'diamètre' : o.kind === 'ligne' ? 'épaisseur' : 'emprise'} à saisir — aucune ombre calculée</span>`
          : '';
        return `<li data-env-row="${o.id}" class="flex flex-wrap items-center gap-2 border border-white/10 p-2">
          <span class="font-semibold">${esc(kindLabel)}</span>
          ${champ('height', 'Hauteur (m)', num(o.heightM))}
          ${dimsInputs}
          ${emprise}
          <button type="button" data-env-del="${o.id}" class="ml-auto border border-alert-300/60 px-2 py-1 text-alert-300">× Supprimer</button>
        </li>`;
      })
      .join('');
  }

  // CALX105 — les boutons ARMENT la pose ; le clic sur la carte donne le centre.
  envAddTreeBtn?.addEventListener('click', () => {
    const on = poseArmee === 'arbre';
    armerPose(on ? null : 'arbre');
    setStatus(on ? 'Pose annulée.' : 'Cliquez sur la carte à l’endroit de l’arbre.');
  });
  envAddBuildingBtn?.addEventListener('click', () => {
    const on = poseArmee === 'batiment';
    armerPose(on ? null : 'batiment');
    setStatus(on ? 'Pose annulée.' : 'Cliquez sur la carte à l’endroit du bâtiment voisin.');
  });
  envAddPoleBtn?.addEventListener('click', () => { // ACAL500
    const on = poseArmee === 'poteau';
    armerPose(on ? null : 'poteau');
    setStatus(on ? 'Pose annulée.' : 'Cliquez sur la carte à l’endroit du poteau.');
  });
  // R41 — Tab depuis un champ de la liste : `change` part au blur, `updateEnvironment` reconstruit
  // la liste (innerHTML) et le champ SUIVANT, détruit, laisse le focus sur BODY — le diamètre tapé
  // juste après était perdu. On retient le voisin visé par Tab, et on le refocalise dans la
  // nouvelle liste (tout de suite, puis une fois le navigateur fini si le focus est retombé).
  let tabEnCours: { retour: boolean } | null = null;
  envListEl?.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    tabEnCours = { retour: e.shiftKey };
    setTimeout(() => { tabEnCours = null; }, 0);
  });
  const cleDuChamp = (el: Element | undefined): string | null => {
    const a = el ? Array.from(el.attributes).find((x) => x.name.startsWith('data-env-')) : undefined;
    return a ? `[${a.name}="${a.value}"]` : null;
  };
  function voisinVise(t: HTMLElement): string | null {
    if (!tabEnCours || !envListEl) return null;
    const champs = Array.from(envListEl.querySelectorAll<HTMLElement>('input, button'));
    return cleDuChamp(champs[champs.indexOf(t) + (tabEnCours.retour ? -1 : 1)]);
  }
  function rendreLeFocus(cle: string | null) {
    if (!cle || !envListEl) return;
    const cible = () => envListEl.querySelector<HTMLElement>(cle);
    cible()?.focus();
    setTimeout(() => {
      const actif = document.activeElement;
      if (!actif || actif === document.body || !actif.isConnected) cible()?.focus();
    }, 0);
  }
  envListEl?.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const voisin = voisinVise(t);
    try { traiterChangement(t); } finally { rendreLeFocus(voisin); }
  });
  function traiterChangement(t: HTMLInputElement) {
    const heightId = t.dataset.envHeight;
    const crownId = t.dataset.envCrown;
    const lengthId = t.dataset.envLength;
    const widthId = t.dataset.envWidth;
    const evergreenId = t.dataset.envEvergreen;
    if (heightId) updateEnvironment(heightId, (o) => withEnvHeight(o, t.value.trim() ? parseNum(t.value) : null));
    else if (crownId) updateEnvironment(crownId, (o) => withCrownDiameter(o, t.value.trim() ? parseNum(t.value) : null));
    else if (lengthId) updateEnvironment(lengthId, (o) => withFootprintDims(o, t.value.trim() ? parseNum(t.value) : null, o.widthM ?? null));
    else if (widthId) updateEnvironment(widthId, (o) => withFootprintDims(o, o.lengthM ?? null, t.value.trim() ? parseNum(t.value) : null));
    else if (evergreenId) updateEnvironment(evergreenId, (o) => withEvergreen(o, t.checked));
    else if (t.dataset.envPole) updateEnvironment(t.dataset.envPole, (o) => withPoleDiameter(o, t.value.trim() ? parseNum(t.value) : null)); // ACAL500
    else if (t.dataset.envCoupe) updateEnvironment(t.dataset.envCoupe, (o) => withSupposeCoupe(o, t.checked)); // ACAL502
    else if (t.dataset.envHfut || t.dataset.envDans) { // ACAL502 — les deux champs ensemble, sinon refus sous le champ
      const id = (t.dataset.envHfut || t.dataset.envDans) as string;
      const val = (cle: string) => { const v = envListEl?.querySelector<HTMLInputElement>(`[data-env-${cle}="${id}"]`)?.value.trim() ?? ''; return v ? parseNum(v) : null; };
      const o = envList().find((x) => x.id === id);
      const r = o ? withFutureHeight(o, val('hfut'), val('dans')) : null;
      const motifEl = envListEl?.querySelector<HTMLElement>(`[data-env-futur-motif="${id}"]`);
      if (r?.motif && motifEl) { motifEl.textContent = r.motif; motifEl.hidden = false; }
      else if (r) updateEnvironment(id, () => r.objet);
    }
    else if (t.dataset.envEpaisseur) updateEnvironment(t.dataset.envEpaisseur, (o) => withEpaisseurLigne(o, t.value.trim() ? parseNum(t.value) : null)); // ACAL501
   }
  envListEl?.addEventListener('click', (e) => {
    const del = (e.target as HTMLElement).closest<HTMLElement>('[data-env-del]');
    if (del?.dataset.envDel) deleteEnvironment(del.dataset.envDel);
  });
  renderEnvList(); // état initial (dossier rechargé avec des objets d'environnement)
  redrawEnvironment(); // CALX105 — marqueurs du dossier rechargé
  /** ACAL1406 — le document arrive APRÈS le montage : on relit la liste et les marqueurs, puis
   *  l'ombrage est relancé une fois le boot fini (pans et obstacles du document posés). */
  function relireEnvironment() {
    renderEnvList();
    redrawEnvironment();
    queueMicrotask(() => deps.recomputeShading?.());
  }

  // CALX105 — câblage carte : le clic POSE quand un mode est armé, le glissé DÉPLACE un
  // marqueur. Enregistré ici (le dispatcher de l'entrée n'est pas modifié) ; ces écouteurs
  // sont posés AVANT les siens, donc `tryBeginEnvMove` prend la main avant le glissé de
  // sommet/obstacle — ceux-ci refusent d'ailleurs de démarrer pendant un glissé d'objet.
  map.on?.('click', (e: maplibregl.MapMouseEvent) => {
    if (!poseArmee) return;
    poserEnvironment(poseArmee, [e.lngLat.lng, e.lngLat.lat]);
  });
  map.on?.('mousedown', (e: maplibregl.MapMouseEvent) => {
    tryBeginEnvMove([e.lngLat.lng, e.lngLat.lat], e.point);
  });
  map.on?.('mousemove', (e: maplibregl.MapMouseEvent) => {
    doEnvMove([e.lngLat.lng, e.lngLat.lat]);
  });
  map.on?.('mouseup', () => endEnvMove());
  map.on?.('touchstart', (e: maplibregl.MapTouchEvent) => {
    if (e.points && e.points.length !== 1) return;
    tryBeginEnvMove([e.lngLat.lng, e.lngLat.lat], e.point);
  });
  map.on?.('touchmove', (e: maplibregl.MapTouchEvent) => {
    if (!glisseEnv || (e.points?.length ?? 1) > 1) return; // P101-00
    e.preventDefault?.();
    doEnvMove([e.lngLat.lng, e.lngLat.lat]);
  });
  map.on?.('touchend', () => endEnvMove());

  // ————————————————————————————————————————————————————————————————————
  // CAL69 — TRACÉ DES ZONES INTERDITE / RÉSERVÉE / PRÉFÉRÉE
  // Trois boutons arment le tracé (le glissé rectangulaire déjà en place sert de geste,
  // exactement comme pour un obstacle), puis chaque zone est rééditable : nature,
  // retrait SAISI, hauteur, repère. Écrit le contrat CAL68 (`exclusionZones`), relu tel
  // quel au rechargement du dossier.
  // ————————————————————————————————————————————————————————————————————
  ensureZonePanel();
  function ensureZonePanel(): HTMLElement | null {
    const existing = $('rp9-zone-panel');
    if (existing) return existing;
    const anchorEl = obstacleBtn?.parentElement ?? obsEditPanel?.parentElement ?? null;
    if (!anchorEl || typeof document.createElement !== 'function') return null;
    const panel = document.createElement('div');
    panel.id = 'rp9-zone-panel';
    panel.className = 'rp9-zone-panel mt-2';
    panel.innerHTML =
      `<div class="flex flex-wrap gap-2">` +
      EXCLUSION_NATURES.map(
        (n) =>
          `<button type="button" data-zone-add="${n.id}" class="rp9-btn" title="${esc(n.note)}" ` +
          `style="border-color:${exclusionColor(n.id)}">Zone ${esc(n.label.toLowerCase())}</button>`,
      ).join('') +
      `</div>` +
      // ACAL291 — gabarit RÉGLEMENTAIRE de la société (source obligatoire) : le glissé reste le geste.
      `<div class="mt-2 flex flex-wrap items-center gap-2 text-xs">` +
      `<label class="inline-flex items-center gap-1" for="rp9-zone-gabarit">Gabarit réglementaire` +
      `<select id="rp9-zone-gabarit" class="rp9-input"></select></label>` +
      `<button type="button" id="rp9-zone-gabarit-poser" class="rp9-btn" disabled>Poser une zone depuis ce gabarit</button>` +
      `<span id="rp9-zone-gabarit-vide" class="text-lune-faint"></span></div>` +
      `<ul id="rp9-zone-list" class="mt-2 flex flex-col gap-1 text-xs"></ul>`;
    anchorEl.appendChild(panel);
    return panel;
  }
  const zoneListEl = $('rp9-zone-list');

  function zoneList(): ExclusionZone[] {
    if (!ctx.exclusionZones) ctx.exclusionZones = [];
    return ctx.exclusionZones;
  }

  /** ACAL291 — le gabarit réglementaire armé pour le prochain glissé, ou null. */
  let gabaritZoneArme: GabaritZone | null = null;

  function beginZone(nature: ExclusionNature, gabarit: GabaritZone | null = null) {
    gabaritZoneArme = gabarit;
    ctx.pendingZoneNature = nature;
    setObstacleMode(true);
    setStatus(
      gabarit
        ? `Tracez la zone « ${gabarit.libelle} » (${gabarit.source}) : glissez un rectangle sur la carte.`
        : `Tracez la zone ${nature.toLowerCase()} : glissez un rectangle sur la carte.`,
    );
  }

  /** ACAL1432 — pose la bande du gabarit le long de l'arête voulue du pan ACTIF (aucun rectangle à glisser). */
  function poserBandeGabarit(g: GabaritZone) {
    const v = bandesDepuisGabarit(ctx.closed ? ctx.vertices : [], g);
    if (!v.ok) { setStatus(v.motif); return; }
    ctx.pushWorkshopHistory?.();
    for (const bande of v.bandes) zoneList().push({ ...exclusionZoneFromDrag(prochainId('zone', zoneList()), g.nature, bande[0], bande[2], g), vertices: bande });
    renderZoneList();
    redrawExclusionZones();
    recalcWithShading();
    setStatus(`Zone « ${g.libelle} » posée (${g.source}).`);
  }

  function updateZone(id: string, transform: (z: ExclusionZone) => ExclusionZone) {
    const list = zoneList();
    const idx = list.findIndex((z) => z.id === id);
    if (idx < 0) return;
    ctx.pushWorkshopHistory?.();
    list[idx] = transform(list[idx]);
    renderZoneList();
    redrawExclusionZones();
    recalcWithShading();
  }

  function deleteZone(id: string) {
    const list = zoneList();
    const idx = list.findIndex((z) => z.id === id);
    if (idx < 0) return;
    ctx.pushWorkshopHistory?.();
    list.splice(idx, 1);
    renderZoneList();
    redrawExclusionZones();
    recalcWithShading();
  }

  function renderZoneList() {
    if (!zoneListEl) return;
    const list = zoneList();
    if (!list.length) {
      zoneListEl.innerHTML = '';
      return;
    }
    zoneListEl.innerHTML = list
      .map((z) => {
        const opts = EXCLUSION_NATURES.map(
          (n) => `<option value="${n.id}" ${n.id === z.nature ? 'selected' : ''}>${esc(n.label)} — ${esc(n.note)}</option>`,
        ).join('');
        return `<li data-zone-row="${z.id}" class="flex flex-wrap items-center gap-2 border p-2" style="border-color:${exclusionColor(z.nature)}">
          <select data-zone-nature="${z.id}" class="rp9-input">${opts}</select>
          <input type="text" data-zone-label="${z.id}" value="${esc(z.label ?? '')}" placeholder="repère" class="rp9-input w-28" />
          <input type="text" data-zone-setback="${z.id}" value="${z.setbackM > 0 ? fmt1(z.setbackM) : ''}" placeholder="retrait m" class="rp9-input w-24" />
          <input type="text" data-zone-height="${z.id}" value="${z.heightM != null ? fmt1(z.heightM) : ''}" placeholder="hauteur m" class="rp9-input w-24" />
          <button type="button" data-zone-del="${z.id}" class="ml-auto border border-alert-300/60 px-2 py-1 text-alert-300">× Supprimer</button>
        </li>`;
      })
      .join('');
  }

  /** CAL69 — calque des zones : anneau DILATÉ du retrait saisi, couleur par nature. */
  function redrawExclusionZones() {
    srcOf('rp9-zones')?.setData({
      type: 'FeatureCollection',
      features: zoneList()
        .map((z) => {
          const ring = exclusionZoneRing(z);
          if (!ring) return null;
          return {
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] },
            properties: {
              id: z.id,
              color: exclusionColor(z.nature),
              title: titreZone(z),
            },
          };
        })
        .filter(Boolean),
    } as never);
  }

  const zonePanelEl = $('rp9-zone-panel');
  zonePanelEl?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-zone-add]');
    const nature = btn?.dataset.zoneAdd as ExclusionNature | undefined;
    if (nature) beginZone(nature);
  });
  zoneListEl?.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement & HTMLSelectElement;
    if (t.dataset.zoneNature) updateZone(t.dataset.zoneNature, (z) => withZoneNature(z, t.value as ExclusionNature));
    else if (t.dataset.zoneLabel) updateZone(t.dataset.zoneLabel, (z) => withZoneLabel(z, t.value));
    else if (t.dataset.zoneSetback) updateZone(t.dataset.zoneSetback, (z) => withZoneSetback(z, t.value.trim() ? parseNum(t.value) : null));
    else if (t.dataset.zoneHeight) updateZone(t.dataset.zoneHeight, (z) => withZoneHeight(z, t.value.trim() ? parseNum(t.value) : null));
  });
  zoneListEl?.addEventListener('click', (e) => {
    const del = (e.target as HTMLElement).closest<HTMLElement>('[data-zone-del]');
    if (del?.dataset.zoneDel) deleteZone(del.dataset.zoneDel);
  });
  renderZoneList(); // état initial (dossier rechargé avec des zones)

  // ————————————————————————————————————————————————————————————————————
  // CALX103 — TRACER UN OBSTACLE POLYGONAL AU CLIC
  // CALX104 — OBSTACLE CIRCULAIRE (RAYON SAISI) ET GABARITS DE LA SOCIÉTÉ
  // CALX403 — ALLÉE DE CIRCULATION (POLYLIGNE + LARGEUR SAISIE)
  //
  // Un obstacle était TOUJOURS un rectangle tiré au glissé : une souche en L ou un édicule
  // biscornu ne se saisissait pas, une cheminée ronde passait pour un carré, et aucun
  // gabarit NOMMÉ ne se réutilisait d'un dossier à l'autre. Parité HelioScope (keepouts
  // polygonaux) et PV*SOL (bibliothèque d'objets d'ombrage). Le geste est celui du tracé du
  // toit — clics successifs, double-clic pour fermer — donc rien de neuf à apprendre, et la
  // MÊME garde `isSimplePolygon` refuse un tracé croisé.
  //
  // ZÉRO CHIFFRE INVENTÉ : le rayon d'un cercle est SAISI, les cotes d'un gabarit viennent
  // des réglages société (`zones_types`), et la largeur d'une allée vient des réglages
  // (`degagements.allees_circulation`, CALX402) POUR LE PAYS DU SITE — sans elle, l'allée
  // refuse de se fermer en nommant le pays et le réglage manquant.
  //
  // Le panneau est créé ICI si la page hôte ne le fournit pas (patron `ensureTypePicker`) :
  // aucune page n'a à être modifiée.
  // ————————————————————————————————————————————————————————————————————

  /** Nombre à la française (virgule décimale tolérée), comme partout dans l'atelier. */
  const nombreSaisi = (s: string | null | undefined): number =>
    parseFloat((s ?? '').replace(/\s/g, '').replace(',', '.'));

  const reglages = ctx.opts?.reglagesAtelier ?? null;
  poserDegagementsSociete(reglages?.degagements); // ACAL499
  /** CALX403 — le pays du site vient de la section `imagerie` déjà transmise (CAL47) :
   *  on ne le redemande pas, et on n'en suppose aucun. */
  const paysDuSite = ctx.opts?.imagery?.pays ?? reglages?.pays ?? null;
  const { gabarits: gabaritsObstacle, refuses: gabaritsRefuses } = lireGabaritsObstacle(reglages?.zones_types);
  // ACAL291 — les gabarits de ZONE réglementaire (les gabarits d'obstacle sont ignorés ici).
  const { gabarits: gabaritsZone, refuses: gabaritsZoneRefuses } = lireGabaritsZone(reglages?.zones_types);
  const zoneGabaritEl = $<HTMLSelectElement>('rp9-zone-gabarit');
  const zoneGabaritPoserBtn = $<HTMLButtonElement>('rp9-zone-gabarit-poser');
  const zoneGabaritVideEl = $('rp9-zone-gabarit-vide');
  if (zoneGabaritEl) {
    zoneGabaritEl.innerHTML = gabaritsZone
      .map((g) => `<option value="${esc(g.cle)}">${esc(g.libelle)} — ${esc(g.source)}</option>`)
      .join('');
    zoneGabaritEl.disabled = gabaritsZone.length === 0;
  }
  if (zoneGabaritPoserBtn) zoneGabaritPoserBtn.disabled = gabaritsZone.length === 0;
  if (zoneGabaritVideEl) {
    zoneGabaritVideEl.textContent = gabaritsZoneRefuses.length
      ? gabaritsZoneRefuses.map((r) => r.motif).join(' ')
      : gabaritsZone.length
        ? ''
        : 'Aucun gabarit réglementaire saisi dans les réglages de la société.';
  }
  zoneGabaritPoserBtn?.addEventListener('click', () => {
    const g = gabaritsZone.find((x) => x.cle === zoneGabaritEl?.value);
    if (g && estBande(g)) poserBandeGabarit(g); // ACAL1432 — la bande se pose seule, à son côté et à sa largeur
    else if (g) beginZone(g.nature, g);
  });
  const largeurReglee = largeurAlleeDepuisReglages(reglages?.degagements, paysDuSite);

  let modeTrace: ModeTrace | null = null;
  let pointsEnCours: LngLat[] = [];

  function ensureFormePanel(): HTMLElement | null {
    const existing = $('rp9-forme-panel');
    if (existing) return existing;
    const anchorEl = obstacleBtn?.parentElement ?? obsEditPanel?.parentElement ?? null;
    if (!anchorEl || typeof document.createElement !== 'function') return null;
    const panel = document.createElement('div');
    panel.id = 'rp9-forme-panel';
    panel.className = 'rp9-forme-panel mt-2 flex flex-col gap-2 text-xs';
    panel.innerHTML =
      `<div class="flex flex-wrap items-center gap-2">` +
      `<button type="button" id="rp9-obs-polygone" class="rp9-btn" aria-pressed="false">Obstacle polygonal</button>` +
      `<button type="button" id="rp9-obs-cercle" class="rp9-btn" aria-pressed="false">Obstacle circulaire</button>` +
      `<label class="inline-flex items-center gap-1" for="rp9-obs-rayon">Rayon (m)` +
      `<input type="text" id="rp9-obs-rayon" class="rp9-input w-20" inputmode="decimal" value="" /></label>` +
      `</div>` +
      `<div class="flex flex-wrap items-center gap-2">` +
      `<label class="inline-flex items-center gap-1" for="rp9-obs-gabarit">Gabarit de votre société` +
      `<select id="rp9-obs-gabarit" class="rp9-input"></select></label>` +
      `<button type="button" id="rp9-obs-gabarit-poser" class="rp9-btn" aria-pressed="false" disabled>Poser ce gabarit</button>` +
      `<span id="rp9-obs-gabarit-vide" class="text-lune-faint"></span>` +
      `</div>` +
      `<div class="flex flex-wrap items-center gap-2">` +
      `<button type="button" id="rp9-allee-tracer" class="rp9-btn" aria-pressed="false">Tracer une allée de circulation</button>` +
      `<label class="inline-flex items-center gap-1" for="rp9-allee-largeur">Largeur de l’allée (m)` +
      `<input type="text" id="rp9-allee-largeur" class="rp9-input w-20" inputmode="decimal" value="" /></label>` +
      `<span id="rp9-allee-reglage" class="text-lune-faint"></span>` +
      `</div>` +
      `<span id="rp9-forme-motif" class="text-alert-300" role="alert" hidden></span>` +
      `<span id="rp9-allee-bandeau" class="text-alert-300" role="status" hidden></span>`;
    anchorEl.appendChild(panel);
    return panel;
  }
  ensureFormePanel();
  const obsPolygoneBtn = $<HTMLButtonElement>('rp9-obs-polygone');
  const obsCercleBtn = $<HTMLButtonElement>('rp9-obs-cercle');
  const obsRayonEl = $<HTMLInputElement>('rp9-obs-rayon');
  const obsGabaritEl = $<HTMLSelectElement>('rp9-obs-gabarit');
  const obsGabaritPoserBtn = $<HTMLButtonElement>('rp9-obs-gabarit-poser');
  const obsGabaritVideEl = $('rp9-obs-gabarit-vide');
  const alleeTracerBtn = $<HTMLButtonElement>('rp9-allee-tracer');
  const alleeLargeurEl = $<HTMLInputElement>('rp9-allee-largeur');
  const alleeReglageEl = $('rp9-allee-reglage');
  const formeMotifEl = $('rp9-forme-motif');
  const alleeBandeauEl = $('rp9-allee-bandeau');

  /** Affiche (ou efface) un refus NOMMÉ, dans le panneau ET dans le bandeau de statut. */
  function direRefusForme(motif: string | null) {
    if (formeMotifEl) {
      formeMotifEl.textContent = motif ?? '';
      formeMotifEl.hidden = !motif;
    }
    if (motif) setStatus(motif);
  }

  /** Points du tracé en cours, sans doublon consécutif (le double-clic de fermeture émet
   *  deux clics au MÊME endroit : on ne garde pas le point en double). */
  function pointsPropres(): LngLat[] {
    const out: LngLat[] = [];
    for (const p of pointsEnCours) {
      const d = out[out.length - 1];
      if (d && Math.abs(d[0] - p[0]) < 1e-9 && Math.abs(d[1] - p[1]) < 1e-9) continue;
      out.push(p);
    }
    return out;
  }

  /** Aperçu du tracé en cours : la polyligne pour un contour, le couloir DÉJÀ élargi de
   *  sa largeur saisie pour une allée (on voit ce que l'on retire, pas un simple trait). */
  function apercuTrace() {
    const pts = pointsPropres();
    if (pts.length < 2) {
      clearPreview();
      return;
    }
    const couloir =
      modeTrace === 'allee' && nombreSaisi(alleeLargeurEl?.value) > 0
        ? couloirDepuisAxe(pts, nombreSaisi(alleeLargeurEl?.value))
        : null;
    const coords = couloir ? [...couloir, couloir[0]] : pts;
    srcOf('rp9-obs-preview')?.setData({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: coords },
      properties: {},
    } as never);
  }

  /** CALX104 — remplit le sélecteur de gabarits. AUCUN gabarit n'est livré par le dépôt :
   *  sans saisie de la société, la liste est vide, le bouton reste inactif, et l'écran le
   *  DIT (en citant, le cas échéant, les gabarits écartés et le champ qui leur manque). */
  function remplirGabarits() {
    if (!obsGabaritEl) return;
    obsGabaritEl.innerHTML = '';
    if (!gabaritsObstacle.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Aucun gabarit enregistré';
      obsGabaritEl.appendChild(opt);
      obsGabaritEl.disabled = true;
      if (obsGabaritPoserBtn) obsGabaritPoserBtn.disabled = true;
      if (obsGabaritVideEl) {
        obsGabaritVideEl.textContent = gabaritsRefuses.length
          ? `Aucun gabarit posable. ${gabaritsRefuses.map((r) => r.motif).join(' ')}`
          : 'Aucun gabarit d’obstacle n’est enregistré dans les réglages de votre société.';
      }
      return;
    }
    for (const g of gabaritsObstacle) {
      const opt = document.createElement('option');
      opt.value = g.cle;
      opt.textContent = g.libelle;
      obsGabaritEl.appendChild(opt);
    }
    obsGabaritEl.disabled = false;
    if (obsGabaritPoserBtn) obsGabaritPoserBtn.disabled = false;
    if (obsGabaritVideEl) {
      obsGabaritVideEl.textContent = gabaritsRefuses.length ? gabaritsRefuses.map((r) => r.motif).join(' ') : '';
    }
  }
  remplirGabarits();

  // CALX403 — la largeur d'allée est PRÉREMPLIE depuis les réglages du pays du site, et
  // reste MODIFIABLE. Pays sans largeur saisie ⇒ le champ reste VIDE et le motif nomme le
  // pays et le réglage manquant : rien n'est supposé.
  if (alleeLargeurEl && largeurReglee.largeurM != null) alleeLargeurEl.value = fmt1(largeurReglee.largeurM);
  if (alleeReglageEl) poserMotifAvecLien(alleeReglageEl, largeurReglee.motif); // ACAL1737 (revue) : la mention du réglage est un lien

  const LIBELLE_MODE: Record<ModeTrace, string> = {
    polygone: 'Cliquez les sommets de l’obstacle, double-clic pour fermer.',
    cercle: 'Cliquez le centre de l’obstacle circulaire (son rayon est celui que vous avez saisi).',
    gabarit: 'Cliquez l’endroit où poser ce gabarit.',
    allee: 'Cliquez les points de l’allée, double-clic pour finir.',
    ligne: 'Cliquez les points de la haie ou du mur, double-clic pour finir.', // ACAL501
  };

  /** Arme (ou désarme) un tracé à la volée. Un seul mode à la fois ; réarmer le même le
   *  désarme. Le mode de tracé NEUTRALISE les glissés (sommet, obstacle) tant qu'il est
   *  armé — sinon deux gestes partiraient ensemble. */
  function armerTrace(mode: ModeTrace | null) {
    modeTrace = mode;
    pointsEnCours = [];
    clearPreview();
    direRefusForme(null);
    obsPolygoneBtn?.setAttribute('aria-pressed', String(mode === 'polygone'));
    obsCercleBtn?.setAttribute('aria-pressed', String(mode === 'cercle'));
    obsGabaritPoserBtn?.setAttribute('aria-pressed', String(mode === 'gabarit'));
    alleeTracerBtn?.setAttribute('aria-pressed', String(mode === 'allee'));
    $('rp9-env-add-ligne')?.setAttribute('aria-pressed', String(mode === 'ligne')); // ACAL501
    if (typeof map.getCanvas === 'function') {
      const canvas = map.getCanvas();
      if (canvas) canvas.style.cursor = mode ? 'crosshair' : '';
    }
    if (mode) setStatus(LIBELLE_MODE[mode]);
  }

  /** CALX103 — ferme le contour tracé et crée l'obstacle polygonal, ou REFUSE en nommant
   *  la raison (moins de trois points, ou tracé qui se croise). */
  function fermerObstaclePolygone(): boolean {
    const pts = pointsPropres();
    const verdict = obstaclePolygone(prochainId('obs', tousLesObstacles(ctx)), pts);
    if (!verdict.ok) {
      direRefusForme(verdict.motif);
      return false;
    }
    armerTrace(null);
    addObstacle(verdict.obstacle);
    setStatus(
      `Obstacle polygonal ajouté (${pts.length} sommets) — le calepinage évite sa forme réelle, ` +
        `dégagement ${fmt1(degagementObstacle(verdict.obstacle))} m compris.`,
    );
    return true;
  }

  /** ACAL531 — obstacle PROPOSÉ par la détection du toit, confirmé par l'utilisateur : type connu de
   *  l'atelier (sinon omis), provenance DEVINE (compte non engageable tant qu'il n'est pas relevé),
   *  hauteur jamais renseignée. Même validateur de contour que le tracé polygonal. */
  function poserObstacleDepuisContour(contour: unknown, type: unknown) {
    const connu = OBSTACLE_TYPES.find((t) => t.id === type)?.id;
    const verdict = obstaclePolygone(prochainId('obs', tousLesObstacles(ctx)), contour as LngLat[], {
      ...(connu ? { type: connu } : {}),
      provenance: 'DEVINE',
    });
    if (!verdict.ok) return { ok: false as const, motif: verdict.motif };
    addObstacle(verdict.obstacle);
    setStatus('Obstacle proposé posé — à vérifier sur le toit, non engageable tant qu’il n’est pas relevé.');
    return { ok: true as const, id: verdict.obstacle.id };
  }

  /** CALX104 — pose l'obstacle circulaire au point cliqué, au rayon SAISI. */
  function poserObstacleCercle(centre: LngLat): boolean {
    const verdict = obstacleCercle(prochainId('obs', tousLesObstacles(ctx)), centre, nombreSaisi(obsRayonEl?.value));
    if (!verdict.ok) {
      direRefusForme(verdict.motif);
      return false;
    }
    armerTrace(null);
    addObstacle(verdict.obstacle);
    setStatus(`Obstacle circulaire ajouté (rayon ${fmt1(verdict.obstacle.rayonM as number)} m).`);
    return true;
  }

  /** CALX104 — pose le gabarit SÉLECTIONNÉ au point cliqué, à SES cotes. */
  function poserGabarit(centre: LngLat): boolean {
    const cle = obsGabaritEl?.value ?? '';
    const gabarit = gabaritsObstacle.find((g) => g.cle === cle);
    if (!gabarit) {
      direRefusForme('Aucun gabarit sélectionné : votre société n’en a enregistré aucun.');
      return false;
    }
    const verdict = obstacleDepuisGabarit(prochainId('obs', tousLesObstacles(ctx)), gabarit, centre);
    if (!verdict.ok) {
      direRefusForme(verdict.motif);
      return false;
    }
    armerTrace(null);
    addObstacle(verdict.obstacle);
    setStatus(`« ${gabarit.libelle} » posé à ses cotes — ${dimsLabel(verdict.obstacle)}.`);
    return true;
  }

  /** CALX403 — ferme l'allée tracée. Sans largeur saisie pour le pays, elle REFUSE de se
   *  fermer et le motif NOMME le pays et le réglage manquant. */
  function fermerAllee(): boolean {
    const pts = pointsPropres();
    const verdict = alleeCirculation(
      prochainId('zone', ctx.exclusionZones ?? []),
      pts,
      nombreSaisi(alleeLargeurEl?.value),
      paysDuSite,
    );
    if (!verdict.ok) {
      direRefusForme(verdict.motif);
      return false;
    }
    armerTrace(null);
    ctx.pushWorkshopHistory?.(); // CAL100 — annulable comme le reste de l'atelier
    zoneList().push(verdict.zone);
    renderZoneList();
    redrawExclusionZones();
    recalcWithShading();
    majBandeauAllees();
    setStatus(
      `Allée de circulation tracée (${fmt1(verdict.zone.largeurM as number)} m de large, ` +
        `${fmt1(aireAlleeM2(verdict.zone))} m² retirés du posable).`,
    );
    return true;
  }

  /** CALX403 — les repères des modules posés qui chevauchent UNE allée quelconque. Aucun
   *  module n'est retiré : ils sont COMPTÉS (parité Aurora). Sans modules fournis par
   *  l'hôte (`deps.modulesPoses`), la liste est vide — jamais un compte inventé. */
  function modulesSurAllees(): string[] {
    const pose = deps.modulesPoses?.();
    if (!pose || !pose.modules?.length) return [];
    const reperes = new Set<string>();
    for (const z of zoneList()) {
      if (z.usage !== USAGE_CIRCULATION) continue;
      for (const r of modulesSurAllee(pose.modules, z, pose.origine)) reperes.add(r);
    }
    return [...reperes];
  }

  /** CALX403 — bandeau des allées : surface retirée, et modules posés en travers (comptés,
   *  jamais supprimés). Masqué quand aucune allée n'est tracée. */
  function majBandeauAllees() {
    if (!alleeBandeauEl) return;
    const allees = zoneList().filter((z) => z.usage === USAGE_CIRCULATION);
    if (!allees.length) {
      alleeBandeauEl.textContent = '';
      alleeBandeauEl.hidden = true;
      return;
    }
    const surface = allees.reduce((s, z) => s + aireAlleeM2(z), 0);
    const reperes = modulesSurAllees();
    const phrase = reperes.length
      ? ` ${reperes.length} module(s) posé(s) en travers : ${reperes.join(', ')} — ils sont signalés, pas supprimés.`
      : '';
    alleeBandeauEl.hidden = false;
    alleeBandeauEl.textContent =
      `${allees.length} allée(s) de circulation · ${fmt1(surface)} m² retirés du posable.${phrase}`;
  }

  obsPolygoneBtn?.addEventListener('click', () => armerTrace(modeTrace === 'polygone' ? null : 'polygone'));
  obsCercleBtn?.addEventListener('click', () => armerTrace(modeTrace === 'cercle' ? null : 'cercle'));
  obsGabaritPoserBtn?.addEventListener('click', () => armerTrace(modeTrace === 'gabarit' ? null : 'gabarit'));
  alleeTracerBtn?.addEventListener('click', () => armerTrace(modeTrace === 'allee' ? null : 'allee'));
  $('rp9-env-add-ligne')?.addEventListener('click', () => armerTrace(modeTrace === 'ligne' ? null : 'ligne')); // ACAL501
  /** ACAL501 — ferme la haie / le mur tracé ; moins de deux points : le tracé est abandonné, et dit. */
  function fermerLigne() {
    const pts = pointsPropres();
    armerTrace(null);
    if (pts.length < 2) {
      setStatus('Haie ou mur abandonné : posez au moins deux points avant le double-clic.');
      return;
    }
    ctx.pushWorkshopHistory?.();
    envList().push(newLigneEnvironment(prochainId('env', ctx.environment ?? []), pts));
    renderEnvList();
    redrawEnvironment();
    recalcWithShading();
    setStatus('Haie ou mur tracé — saisissez sa hauteur et son épaisseur (sans elles, il ne porte aucune ombre).');
  }
  alleeLargeurEl?.addEventListener('input', apercuTrace);

  map.on?.('click', (e: maplibregl.MapMouseEvent) => {
    if (!modeTrace) return;
    const p: LngLat = [e.lngLat.lng, e.lngLat.lat];
    if (modeTrace === 'cercle') {
      poserObstacleCercle(p);
      return;
    }
    if (modeTrace === 'gabarit') {
      poserGabarit(p);
      return;
    }
    pointsEnCours.push(p);
    apercuTrace();
  });

  map.on?.('dblclick', (e: maplibregl.MapMouseEvent) => {
    if (modeTrace !== 'polygone' && modeTrace !== 'allee' && modeTrace !== 'ligne') return;
    e.preventDefault?.();
    if (modeTrace === 'polygone') fermerObstaclePolygone();
    else if (modeTrace === 'ligne') fermerLigne(); // ACAL501
    else fermerAllee();
  });

  // ————————————————————————————————————————————————————————————————————
  // CALX403 — GLISSÉ D'UNE ALLÉE : elle se déplace d'un bloc, largeur CONSERVÉE
  // Parité Aurora (« Fire pathways can be moved … which will maintain their orientation
  // and total width »). Le glissé translate l'axe ET le couloir du MÊME delta lng/lat :
  // aucune cote n'est re-dérivée, donc `largeurM` est identique au millimètre.
  // ————————————————————————————————————————————————————————————————————
  let glisseAllee: { id: string; startLng: number; startLat: number; moved: boolean } | null = null;

  /** Allée touchée au point écran, ou null (le calque des zones porte leur `id`). */
  function alleeAtPoint(pt: maplibregl.Point): string | null {
    if (typeof map.queryRenderedFeatures !== 'function' || !map.getLayer?.('rp9-zones')) return null;
    const box: [maplibregl.Point, maplibregl.Point] = [
      { x: pt.x - OBSTACLE_TAP_PX, y: pt.y - OBSTACLE_TAP_PX } as maplibregl.Point,
      { x: pt.x + OBSTACLE_TAP_PX, y: pt.y + OBSTACLE_TAP_PX } as maplibregl.Point,
    ];
    const hits = map.queryRenderedFeatures(box, { layers: ['rp9-zones'] });
    for (const h of hits) {
      const id = h?.properties?.id;
      if (typeof id !== 'string') continue;
      if (zoneList().some((z) => z.id === id && z.usage === USAGE_CIRCULATION)) return id;
    }
    return null;
  }

  function tryBeginAlleeMove(lngLat: LngLat, point: maplibregl.Point): boolean {
    if (modeTrace || ctx.obstacleMode || ctx.layoutMode || glisseEnv) return false;
    const id = alleeAtPoint(point);
    if (!id) return false;
    glisseAllee = { id, startLng: lngLat[0], startLat: lngLat[1], moved: false };
    map.dragPan?.disable?.();
    return true;
  }

  function doAlleeMove(lngLat: LngLat) {
    if (!glisseAllee) return;
    const list = zoneList();
    const idx = list.findIndex((z) => z.id === glisseAllee!.id);
    if (idx < 0) return;
    if (!glisseAllee.moved) ctx.pushWorkshopHistory?.(); // CAL100 — une photo par glissé
    glisseAllee.moved = true;
    list[idx] = deplacerAllee(list[idx], lngLat[0] - glisseAllee.startLng, lngLat[1] - glisseAllee.startLat);
    glisseAllee.startLng = lngLat[0];
    glisseAllee.startLat = lngLat[1];
    redrawExclusionZones();
  }

  function endAlleeMove() {
    if (!glisseAllee) return;
    const bouge = glisseAllee.moved;
    glisseAllee = null;
    map.dragPan?.enable?.();
    ctx.suppressClick = true;
    if (bouge) {
      renderZoneList();
      recalcWithShading();
      majBandeauAllees();
    }
  }

  map.on?.('mousedown', (e: maplibregl.MapMouseEvent) => {
    tryBeginAlleeMove([e.lngLat.lng, e.lngLat.lat], e.point);
  });
  map.on?.('mousemove', (e: maplibregl.MapMouseEvent) => {
    doAlleeMove([e.lngLat.lng, e.lngLat.lat]);
  });
  map.on?.('mouseup', () => endAlleeMove());

  majBandeauAllees(); // état initial (dossier rechargé avec des allées)


  let apresRedessin: (() => void) | null = null; // ACAL1409 — le tableau « Objets du site »
  function redrawObstacles() {
    srcOf('rp9-obs')?.setData({
      type: 'FeatureCollection',
      features: ctx.obstacles.map((o) => {
        // CALX103/CALX104 — la carte dessine la forme RÉELLE (contour polygonal, disque),
        // pas sa boîte englobante ; un obstacle sans forme reste le rectangle d'hier.
        const ring = anneauObstacle(o as ObstacleEtendu);
        return {
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] },
          properties: { id: o.id, selected: o.id === ctx.selectedObsId, dims: dimsLabel(o), coteR0: rayonCotePx0(ring, [o.centerLng, o.centerLat]), coteAncre: ancreCoteObstacle(o.centerLat, ctx.vertices) },
        };
      }),
    } as never);
    apresRedessin?.(); if (ctx.selectedObsId && !ctx.obstacles.some((o) => o.id === ctx.selectedObsId)) { ctx.selectedObsId = null; syncObsEdit(); } // ACAL1032 (lot 62) — Annuler retire la sélection disparue et replie sa carte
  }

  function setPreviewRect(a: LngLat, b: LngLat) {
    const ring: LngLat[] = [a, [b[0], a[1]], b, [a[0], b[1]], a];
    srcOf('rp9-obs-preview')?.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: ring }, properties: {} } as never);
  }
  function clearPreview() {
    srcOf('rp9-obs-preview')?.setData(empty as never);
  }

  // — Sélection + édition d'un obstacle —
  function syncObsEdit() {
    const o = ctx.obstacles.find((x) => x.id === ctx.selectedObsId) ?? null;
    if (obsEditPanel) obsEditPanel.hidden = !o;
    syncEngageBanner(); // CAL72 — visible même sans sélection (porte sur TOUS les obstacles)
    if (!o) return;
    if (obsLengthEl && document.activeElement !== obsLengthEl) obsLengthEl.value = fmt1(o.lengthM);
    if (obsWidthEl && document.activeElement !== obsWidthEl) obsWidthEl.value = fmt1(o.widthM);
    // PV61 — le sélecteur reflète le type courant (défaut « autre ») et la ligne de
    // dimensions annonce le dégagement que ce type impose au calepinage.
    if (obsTypeEl && document.activeElement !== obsTypeEl) obsTypeEl.value = o.type ?? 'autre';
    if (obsDimsEl) {
      const { mesure, note } = clearanceLabel(o);
      obsDimsEl.textContent = `${dimsLabel(o)} · ${mesure}`;
      if (note) {
        const noteEl = document.createElement('span');
        noteEl.className = 'rp9-obs-dims-note';
        noteEl.textContent = note;
        obsDimsEl.appendChild(noteEl);
      }
    }
    // CAL66 — hauteur saisie (vide = obstacle plan, jamais un 0 inventé).
    if (obsHeightEl && document.activeElement !== obsHeightEl) obsHeightEl.value = o.heightM != null ? fmt1(o.heightM) : '';
    // CAL72 — provenance courante.
    if (obsProvenanceEl && document.activeElement !== obsProvenanceEl) obsProvenanceEl.value = o.provenance ?? '';
  }

  /** CAL72 — bandeau « compte non engageable » : visible dès qu'AU MOINS un obstacle de la
   *  zone porte une provenance PLAN/DEVINE (le moteur refuse d'engager un compte reposant
   *  sur un plan ou une supposition), avec la RAISON en clair. Passer l'obstacle en MESURÉ
   *  (ou toute autre provenance) lève le blocage. */
  function syncEngageBanner() {
    if (!obsEngageEl) return;
    const blockers = ctx.obstacles.filter((o) => isNonEngageable(o.provenance));
    if (!blockers.length) {
      obsEngageEl.textContent = '';
      obsEngageEl.hidden = true;
      return;
    }
    const labelFor = (p?: Obstacle['provenance']) => OBSTACLE_PROVENANCES.find((x) => x.id === p)?.label ?? p;
    const names = blockers.map((o) => `${esc(o.type ? OBSTACLE_TYPES.find((t) => t.id === o.type)?.label ?? o.type : 'obstacle')} (${esc(String(labelFor(o.provenance)))})`);
    obsEngageEl.hidden = false;
    obsEngageEl.textContent =
      `Compte NON engageable : ${blockers.length} obstacle(s) reposent sur une provenance non mesurée — ${names.join(', ')}. Passez-les en « Relevé sur place » (ou toute provenance mesurée) pour lever le blocage.`;
  }

  function selectObstacle(id: string | null) {
    ctx.selectedObsId = id;
    redrawObstacles();
    syncObsEdit();
  }

  /** Remplace l'obstacle sélectionné par une version transformée, puis recalcule. */
  function updateSelected(transform: (o: Obstacle) => Obstacle) {
    const idx = ctx.obstacles.findIndex((x) => x.id === ctx.selectedObsId);
    if (idx < 0) return;
    ctx.pushWorkshopHistory?.(); // CAL100 — annulable comme le reste de l'atelier
    ctx.obstacles[idx] = transform(ctx.obstacles[idx]);
    redrawObstacles();
    syncObsEdit();
    recalcWithShading();
  }

  function deleteSelected() {
    if (!ctx.selectedObsId) return;
    ctx.pushWorkshopHistory?.(); // CAL100 — Ctrl+Z restaure l'obstacle À L'IDENTIQUE
    ctx.obstacles = ctx.obstacles.filter((x) => x.id !== ctx.selectedObsId);
    ctx.selectedObsId = null;
    redrawObstacles();
    syncObsEdit();
    recalcWithShading();
  }

  /** Lot 65 — chaque obstacle posé, copié ou déplacé va au pan qui contient son centre (module `obstacleHorsToit`). */
  const ranger = (poses: Obstacle[], id: string) => rangerDansLeurPan(ctx, poses, id, { selectArea: deps.selectArea, selectionner: selectObstacle, rafraichir: () => { redrawObstacles(); syncObsEdit(); recalcWithShading(); } });
  function addObstacle(o: Obstacle) {
    ctx.pushWorkshopHistory?.(); // CAL100 — annulable comme le reste de l'atelier
    ranger([o], o.id);
  }

  /** Obstacle touché au point écran `pt`, ou null. CAL107 — boîte de tolérance autour du
   *  point (doigt ⊃ trait fin), même principe que `vertexAtPoint` : au clic souris précis,
   *  la boîte ne change rien (un rectangle d'obstacle est toujours plus grand que le doigt) ;
   *  au doigt, elle évite de manquer un obstacle fin ou son bord. */
  function obstacleAtPoint(pt: maplibregl.Point): string | null {
    const box: [maplibregl.Point, maplibregl.Point] = [
      { x: pt.x - OBSTACLE_TAP_PX, y: pt.y - OBSTACLE_TAP_PX } as maplibregl.Point,
      { x: pt.x + OBSTACLE_TAP_PX, y: pt.y + OBSTACLE_TAP_PX } as maplibregl.Point,
    ];
    const hits = map.queryRenderedFeatures(box, { layers: ['rp9-obs'] });
    const id = hits[0]?.properties?.id;
    return typeof id === 'string' ? id : null;
  }

  // — Mode obstacle : on désactive le pan pour glisser-dessiner le rectangle —
  function setObstacleMode(on: boolean) {
    ctx.obstacleMode = on;
    obstacleBtn?.setAttribute('aria-pressed', String(on));
    if (on) {
      map.dragPan.disable();
      map.getCanvas().style.cursor = 'crosshair';
    } else {
      map.dragPan.enable();
      map.getCanvas().style.cursor = '';
      ctx.drawing = false;
      ctx.drawStart = null;
      clearPreview();
    }
  }

  function quitterOutil(): { ok: true; texte: string } | { ok: false; motif: string } {
    if (!ctx.obstacleMode && !modeTrace) return { ok: false, motif: 'Aucun outil obstacle ou zone en cours — rien à quitter.' };
    const outil = ctx.pendingZoneNature ? 'Outil zone' : 'Outil obstacle';
    const commence = Boolean(ctx.drawing) || pointsEnCours.length > 0;
    ctx.pendingZoneNature = null;
    gabaritZoneArme = null;
    if (modeTrace) armerTrace(null);
    if (ctx.obstacleMode) setObstacleMode(false);
    const texte = `${outil} quitté — ${commence ? 'tracé commencé abandonné, ' : ''}rien n’a été posé.`;
    setStatus(texte);
    return { ok: true, texte };
  }

  function beginDraw(lngLat: LngLat, point: maplibregl.Point) {
    if (!ctx.obstacleMode || !ctx.closed) return;
    ctx.drawStart = { lngLat, point };
    ctx.drawing = true;
    ctx.lastDraw = lngLat;
  }
  function moveDraw(lngLat: LngLat) {
    if (!ctx.drawing || !ctx.drawStart) return;
    ctx.lastDraw = lngLat;
    setPreviewRect(ctx.drawStart.lngLat, lngLat);
  }
  function endDraw(lngLat: LngLat, point: maplibregl.Point) {
    if (!ctx.drawing || !ctx.drawStart) return;
    ctx.drawing = false;
    clearPreview();
    const start = ctx.drawStart;
    ctx.drawStart = null;
    ctx.suppressClick = true;
    const end = lngLat ?? ctx.lastDraw ?? start.lngLat;
    const dx = Math.abs(point.x - start.point.x);
    const dy = Math.abs(point.y - start.point.y);
    // CAL69 — une nature armée détourne le glissé vers une ZONE d'exclusion. Un simple
    // tap n'en crée AUCUNE : une zone sans surface n'a pas de sens (on désarme et on le dit).
    if (ctx.pendingZoneNature) {
      const nature = ctx.pendingZoneNature;
      ctx.pendingZoneNature = null;
      setObstacleMode(false);
      if (dx < OBSTACLE_TAP_PX && dy < OBSTACLE_TAP_PX) {
        setStatus('Zone non créée : glissez pour lui donner une surface.');
        return;
      }
      ctx.pushWorkshopHistory?.();
      const gabarit = gabaritZoneArme; // ACAL291
      gabaritZoneArme = null;
      zoneList().push(exclusionZoneFromDrag(prochainId('zone', zoneList()), nature, start.lngLat, end, gabarit)); // ACAL64
      renderZoneList();
      redrawExclusionZones();
      recalcWithShading();
      setStatus(
        nature === 'PREFEREE'
          ? 'Zone préférée ajoutée — elle ne change jamais le compte de modules.'
          : `Zone ${nature.toLowerCase()} ajoutée — sa surface est retirée du posable.`,
      );
      return;
    }
    const id = prochainId('obs', tousLesObstacles(ctx)); // ACAL64
    if (dx < OBSTACLE_TAP_PX && dy < OBSTACLE_TAP_PX) {
      // simple tap : sélectionne un obstacle existant, sinon en crée un par défaut
      const hit = obstacleAtPoint(point);
      if (hit) {
        setObstacleMode(false);
        selectObstacle(hit);
        setStatus('Obstacle sélectionné — ajustez sa taille au doigt ou au clavier.');
        return;
      }
      addObstacle(defaultObstacle(id, end));
    } else {
      addObstacle(obstacleFromDrag(id, start.lngLat, end));
    }
    setObstacleMode(false);
    const pose = ctx.obstacles.find((x) => x.id === id);
    setStatus((pose && motifApresGeste(pose, ctx)) // T4-U1-024, D-ACAL-317
      ||
      'Obstacle ajouté — le calepinage l’évite. Touchez-le pour l’ajuster, ou ajoutez-en un autre.');
  }
  /** T4-U1-024 — les pans tracés (fiches + contour fermé en cours). */
  function pansTraces(): Array<{ vertices?: LngLat[] | null }> {
    return [...ctx.areas, ...(ctx.closed && ctx.vertices.length >= 3 ? [{ vertices: ctx.vertices }] : [])];
  }

  // — Déplacement d'un obstacle (glissé), Change C —
  /** Tente de saisir un obstacle sous le pointeur pour le déplacer. Renvoie true si
   *  un glissé de déplacement démarre (→ on neutralise le pan de la carte). */
  function tryBeginMove(lngLat: LngLat, point: maplibregl.Point): boolean {
    // W69 — en mode « Personnaliser la disposition », le glissé sert à déplacer un
    // PANNEAU (handlers dédiés plus bas). On ne saisit donc PAS un obstacle ici, sinon
    // les deux drags démarrent ensemble et relâcher déclenche un recalc qui efface la
    // disposition personnalisée.
    if (!ctx.closed || ctx.obstacleMode || ctx.layoutMode) return false;
    if (glisseEnv) return false; // CALX105 — un marqueur d'environnement est déjà saisi
    if (modeTrace) return false; // CALX103/104/403 — un tracé à la volée est armé
    const hit = obstacleAtPoint(point);
    if (!hit) return false;
    const o = ctx.obstacles.find((x) => x.id === hit);
    if (!o) return false;
    selectObstacle(hit);
    ctx.moveObs = { id: hit, startLng: lngLat[0], startLat: lngLat[1], centerLng: o.centerLng, centerLat: o.centerLat, moved: false };
    map.dragPan.disable();
    return true;
  }
  function doMove(lngLat: LngLat) {
    const moveObs = ctx.moveObs;
    if (!moveObs) return;
    const idx = ctx.obstacles.findIndex((x) => x.id === moveObs.id);
    if (idx < 0) return;
    // CAL100 — UNE SEULE photo pour tout le glissé, juste avant le PREMIER mouvement réel
    // (un simple tap de sélection, sans glissé, ne pousse donc rien à annuler).
    if (!moveObs.moved) ctx.pushWorkshopHistory?.();
    // Delta lng/lat : annule le parallaxe absolu de la vue inclinée.
    const centerLng = moveObs.centerLng + (lngLat[0] - moveObs.startLng);
    const centerLat = moveObs.centerLat + (lngLat[1] - moveObs.startLat);
    moveObs.moved = true;
    ctx.obstacles[idx] = { ...ctx.obstacles[idx], centerLng, centerLat };
    redrawObstacles();
    // Déplacement 3D EN DIRECT du seul mesh concerné (pas de re-pavage par image).
    const mesh = ctx.obstacleMeshes.get(moveObs.id);
    if (mesh) {
      const cosLat = Math.cos(ctx.sceneOrigin[1] * DEG2RAD);
      mesh.position.x = (centerLng - ctx.sceneOrigin[0]) * DEG2M * cosLat;
      mesh.position.y = (centerLat - ctx.sceneOrigin[1]) * DEG2M;
      map.triggerRepaint();
    }
  }
  function endMove() {
    const moveObs = ctx.moveObs;
    if (!moveObs) return;
    const moved = moveObs.moved;
    ctx.moveObs = null;
    map.dragPan.enable();
    ctx.suppressClick = true; // évite la désélection au click de synthèse
    // Re-pavage + recalcul seulement si l'obstacle a réellement bougé.
    const deplace = moved ? ctx.obstacles.find((x) => x.id === moveObs.id) : null;
    if (deplace && panQuiRecoit(deplace, ctx) !== ctx.activeAreaId) ranger([deplace], deplace.id); else if (moved) recalc(); // lot 65, D-ACAL-317
    const dit = deplace && motifApresGeste(deplace, ctx); if (dit) setStatus(dit); // T4-U1-024, D-ACAL-317
  }

  // — W92 — Déplacement d'un SOMMET du tracé (généralisation du glissé d'obstacle) —
  /** Sommet du tracé touché au point écran `pt`, ou null (lit la propriété `idx`). */
  function vertexAtPoint(pt: maplibregl.Point): number | null {
    const poignees3d = deps.positionsPoigneesEcran?.() ?? []; // ACAL1185 — vue inclinée : la poignée 3D, pas le sol
    if (poignees3d.length) return coinLePlusProche(poignees3d, pt, VERTEX_GRAB_PX);
    // Boîte de tolérance (rayon doigt ⊃ pastille) autour du point, comme un hit-test élargi.
    const box: [maplibregl.Point, maplibregl.Point] = [
      { x: pt.x - VERTEX_GRAB_PX, y: pt.y - VERTEX_GRAB_PX } as maplibregl.Point,
      { x: pt.x + VERTEX_GRAB_PX, y: pt.y + VERTEX_GRAB_PX } as maplibregl.Point,
    ];
    const hits = map.queryRenderedFeatures(box, { layers: ['rp9-pts'] });
    const idx = hits[0]?.properties?.idx;
    return typeof idx === 'number' ? idx : null;
  }

  /** Tente de saisir un SOMMET sous le pointeur pour le déplacer. Renvoie true si un glissé
   *  démarre (→ on neutralise le pan de la carte). N'opère que sur un tracé FERMÉ, hors mode
   *  obstacle / disposition (mêmes gardes que le glissé d'obstacle). */
  /** ACAL2080 — la disposition (rangées ou pose libre) ne retient les gestes de sommet qu'à l'étape où elle se règle :
   *  restée ouverte depuis l'étape Panneaux, elle laissait les coins inertes à l'étape Toit. Sans étape déclarée : inchangé. */
  const dispositionBloqueSommets = () => Boolean(ctx.layoutMode) && montreALEtape(map, 'panneaux');
  function tryBeginVertexMove(lngLat: LngLat, point: maplibregl.Point): boolean {
    if (!ctx.closed || ctx.obstacleMode || dispositionBloqueSommets()) return false;
    if (glisseEnv) return false; // CALX105 — un marqueur d'environnement est déjà saisi
    if (modeTrace) return false; // CALX103/104/403 — un tracé à la volée est armé
    const idx = vertexAtPoint(point);
    // CALX91 — Alt maintenue : le geste est une SUPPRESSION (déjà traitée au mousedown),
    // jamais un glissé — sinon les deux partiraient ensemble.
    if (gesteSommet({ sommet: idx, altEnfoncee: altEtat.enfoncee, ferme: ctx.closed, modeObstacle: ctx.obstacleMode, modeDisposition: dispositionBloqueSommets() }) !== 'deplacer') {
      return false;
    }
    if (idx == null) return false;
    const v = ctx.vertices[idx];
    if (!v) return false;
    ctx.moveVertex = { idx, startLng: lngLat[0], startLat: lngLat[1], vLng: v[0], vLat: v[1], moved: false };
    map.dragPan.disable();
    return true;
  }
  function doVertexMove(lngLat: LngLat) {
    const mv = ctx.moveVertex;
    if (!mv) return;
    if (mv.idx < 0 || mv.idx >= ctx.vertices.length) return;
    const verrou = motifPanVerrouille(ctx.activeArea?.(), ctx.areas?.findIndex((a) => a.id === ctx.activeAreaId)); // ACAL520
    if (verrou) { setStatus(verrou); return; }
    // CAL100 — même photo unique que le glissé d'obstacle, juste avant le premier mouvement.
    if (!mv.moved) ctx.pushWorkshopHistory?.();
    // Delta lng/lat (annule le parallaxe de la vue inclinée), comme le glissé d'obstacle.
    const lng = mv.vLng + (lngLat[0] - mv.startLng);
    const lat = mv.vLat + (lngLat[1] - mv.startLat);
    // ACAL77 — un contour FERMÉ ne se croise jamais sous le doigt : le candidat est testé
    // AVANT d'être écrit (garde unique `isSimplePolygon`, comme la fermeture du tracé) ; un
    // sommet qui ferait un nœud papillon n'est pas déplacé et le motif est affiché.
    if (ctx.closed && ctx.vertices.length >= 3 && !deplacementSommetAdmis(ctx.vertices, mv.idx, [lng, lat])) {
      setStatus(MOTIF_SOMMET_CROISE);
      return;
    }
    mv.moved = true;
    ctx.vertices[mv.idx] = [lng, lat];
    redrawTrace(); ctx.dalleSuitContour?.(); // ligne + pastilles + dalle grise suivent le doigt en direct (re-pavage au relâché)
  }
  function endVertexMove() {
    const mv = ctx.moveVertex;
    if (!mv) return;
    const moved = mv.moved;
    ctx.moveVertex = null;
    map.dragPan.enable();
    ctx.suppressClick = true; // évite une désélection/sélection parasite au click de synthèse
    // Re-pavage + recalcul seulement si le sommet a réellement bougé.
    if (moved) recalc();
  }

  // ————————————————————————————————————————————————————————————————————
  // CALX91 — INSERTION (double-clic sur une arête) ET SUPPRESSION (Alt+clic sur un sommet)
  //
  // Les deux gestes sont écoutés ICI, sur la carte : le dispatcher de l'entrée n'a pas à
  // être modifié. Sur un contour FERMÉ, son `dblclick` appelle `close()`, qui sort
  // immédiatement puisque le contour est déjà fermé — aucun conflit. Chaque geste pousse UN
  // pas d'historique (CAL100), donc Ctrl+Z le défait.
  // ————————————————————————————————————————————————————————————————————

  /** Alt maintenue ? Suivi au clavier ET relu sur chaque événement souris (source sûre). */
  const altEtat = suivreAlt();

  /** Tolérance de SAISIE d'une arête, en mètres : le rayon pixel du sommet (`VERTEX_GRAB_PX`,
   *  convention de dessin déjà en place) lu au zoom courant. 0 = carte pas prête, aucun geste. */
  function toleranceSaisieM(lat: number): number {
    const zoom = typeof map.getZoom === 'function' ? map.getZoom() : Number.NaN;
    if (!Number.isFinite(zoom)) return 0;
    return VERTEX_GRAB_PX * metresParPixel(lat, zoom);
  }

  /** CALX91 — insère un sommet au projeté orthogonal du point sur l'arête la plus proche. */
  function insererSommetAu(lngLat: LngLat): boolean {
    if (!ctx.closed || ctx.obstacleMode || ctx.layoutMode) return false;
    // CALX103/104/403 — pendant un tracé à la volée, le double-clic FERME le tracé : il
    // n'insère surtout pas un sommet dans le contour du toit.
    if (modeTrace) return false;
    const trouve = insertionSurContour(ctx.vertices, lngLat, toleranceSaisieM(lngLat[1]));
    if (!trouve) return false;
    ctx.pushWorkshopHistory?.(); // CAL100 — un pas d'historique par geste
    ctx.vertices.splice(trouve.index + 1, 0, trouve.point);
    const pan = ctx.areas.find((a) => a.id === ctx.activeAreaId); if (pan?.edges) pan.edges = aretesApresInsertion(pan.edges, trouve.index); // la désignation suit son côté
    redrawTrace(); recalc();
    setStatus('Sommet inséré sur le côté — glissez-le pour ajuster le contour.');
    return true;
  }

  /** CALX91 — supprime le sommet `idx`, ou explique en clair pourquoi c'est refusé. */
  function supprimerSommetDuContour(idx: number): boolean {
    const verdict = supprimerSommet(ctx.vertices, idx);
    if (!verdict.ok) {
      setStatus(verdict.motif);
      return false;
    }
    ctx.pushWorkshopHistory?.(); // CAL100 — un pas d'historique par geste
    const pan = ctx.areas.find((a) => a.id === ctx.activeAreaId); const suite = aretesApresSuppression(pan?.edges ?? [], idx, ctx.vertices.length);
    ctx.vertices.splice(0, ctx.vertices.length, ...verdict.anneau); if (pan?.edges) pan.edges = suite.edges;
    redrawTrace(); recalc();
    setStatus(`Sommet supprimé — le contour garde ${ctx.vertices.length} sommets.${suite.typeTombe ? ' Le type choisi sur ce côté est retiré : désignez-le à nouveau.' : ''}${suite.retraitTombe ? ' Le retrait réglé sur ce côté est retiré.' : ''}`);
    return true;
  }

  map.on?.('mousedown', (e: maplibregl.MapMouseEvent) => {
    const alt = (e.originalEvent as MouseEvent | undefined)?.altKey;
    if (typeof alt === 'boolean') altEtat.enfoncee = alt; // la source la plus sûre
    if (!altEtat.enfoncee) return;
    const idx = vertexAtPoint(e.point);
    const geste = gesteSommet({
      sommet: idx,
      altEnfoncee: altEtat.enfoncee,
      ferme: ctx.closed,
      modeObstacle: ctx.obstacleMode,
      modeDisposition: dispositionBloqueSommets(), // ACAL2080 — même garde que le glissé
    });
    if (geste !== 'supprimer' || idx == null) return;
    e.preventDefault?.();
    ctx.suppressClick = true; // pas de sélection/désélection parasite au click de synthèse
    supprimerSommetDuContour(idx);
  });

  map.on?.('dblclick', (e: maplibregl.MapMouseEvent) => {
    if (!ctx.closed) return; // pendant le tracé, le double-clic FERME (comportement inchangé)
    if (insererSommetAu([e.lngLat.lng, e.lngLat.lat])) e.preventDefault?.();
  });

  // — Câblage : bouton « ajouter », bouton « effacer », et édition de l'obstacle —
  obstacleBtn?.addEventListener('click', () => {
    if (!ctx.closed) {
      setStatus('Fermez d’abord le tracé du toit, puis ajoutez vos obstacles.');
      return;
    }
    setObstacleMode(!ctx.obstacleMode);
    selectObstacle(null);
    setStatus(
      ctx.obstacleMode
        ? 'Glissez sur le toit pour dessiner un obstacle (cheminée, climatiseur, lanterneau…).'
        : 'Ajout d’obstacle annulé.',
    );
  });
  obstacleClearBtn?.addEventListener('click', () => {
    if (!viderObstaclesAnnulable(ctx)) return; // ACAL413 — photo d'historique AVANT de vider
    ctx.selectedObsId = null;
    setObstacleMode(false);
    redrawObstacles();
    syncObsEdit();
    if (ctx.closed) recalc();
    setStatus('Obstacles effacés — le calepinage reprend tout le toit.');
    ctx.bandeauAnnuler?.('Obstacles effacés');
  });

  // — Édition de l'obstacle sélectionné (saisie exacte + boutons + / − + suppr.) —
  // W81 — on borne (clampDim, snap <0,5 → 0,5) et on recalcule à la VALIDATION
  // (`change` : blur ou Entrée), JAMAIS à chaque frappe. Sur `input`, écraser un
  // « 0. » ou un « 0,7 » en cours de saisie le ramenait à 0,5 au milieu de la
  // frappe et relançait le re-pavage. Aucune saisie n'est rejetée : la valeur
  // tapée vit librement dans le champ et n'est bornée qu'au commit.
  const parseNum = (s: string): number => parseFloat((s || '').replace(/\s/g, '').replace(',', '.'));
  obsLengthEl?.addEventListener('change', () => {
    if (!ctx.selectedObsId) return;
    const L = parseNum(obsLengthEl.value);
    if (!Number.isFinite(L)) return;
    updateSelected((o) => resizedObstacle(o, L, o.widthM));
  });
  obsWidthEl?.addEventListener('change', () => {
    if (!ctx.selectedObsId) return;
    const w = parseNum(obsWidthEl.value);
    if (!Number.isFinite(w)) return;
    updateSelected((o) => resizedObstacle(o, o.lengthM, w));
  });
  // PV61 — changer le TYPE ne touche pas la géométrie : il ne change que le dégagement,
  // donc on re-pave (recalc) pour que le calepinage reflète le nouveau recul.
  obsTypeEl?.addEventListener('change', () => {
    if (!ctx.selectedObsId) return;
    const type = obsTypeEl.value as ObstacleType;
    if (!OBSTACLE_TYPES.some((t) => t.id === type)) return;
    updateSelected((o) => ({ ...o, type }));
  });
  obsLengthEl?.addEventListener('blur', syncObsEdit);
  obsWidthEl?.addEventListener('blur', syncObsEdit);
  obsPlusBtn?.addEventListener('click', () => updateSelected((o) => scaledObstacle(o, OBSTACLE_STEP_FACTOR)));
  obsMinusBtn?.addEventListener('click', () => updateSelected((o) => scaledObstacle(o, 1 / OBSTACLE_STEP_FACTOR)));
  obsDeleteBtn?.addEventListener('click', deleteSelected);

  // CAL66 — hauteur saisie (même règle W81 : au `change`, jamais à chaque frappe ; vide ⇒
  // efface la hauteur, retour à « obstacle plan », jamais un 0 inventé).
  obsHeightEl?.addEventListener('change', () => {
    if (!ctx.selectedObsId) return;
    const raw = obsHeightEl.value.trim();
    const h = raw ? parseNum(raw) : null;
    updateSelected((o) => withHeight(o, h));
  });
  obsHeightEl?.addEventListener('blur', syncObsEdit);

  // CAL72 — provenance : ne change ni géométrie ni dégagement, mais peut lever/poser le
  // blocage « compte non engageable » (syncEngageBanner, via updateSelected → syncObsEdit).
  obsProvenanceEl?.addEventListener('change', () => {
    if (!ctx.selectedObsId) return;
    const v = obsProvenanceEl.value as ObstacleProvenance | '';
    updateSelected((o) => withProvenance(o, v || null));
  });

  // CAL73 — duplication d'un clic : copie l'obstacle sélectionné (dimensions/type/hauteur/
  // provenance), posée juste à côté (est), sélectionnée pour ajustement immédiat.
  obsDuplicateBtn?.addEventListener('click', () => {
    const o = ctx.obstacles.find((x) => x.id === ctx.selectedObsId);
    if (!o) {
      setStatus('Sélectionnez d’abord un obstacle à dupliquer.');
      return;
    }
    // ACAL2143 — la copie tient dans le pan actif (est, ouest, nord, sud) ; sans place, rien n'est posé et c'est DIT.
    const place = positionDeCopie(o, ctx.closed ? ctx.vertices : null);
    if (!place) {
      setStatus('Copie non posée : aucune place à côté de cet obstacle sur ce pan. Posez-la à la main, ou agrandissez le pan.');
      return;
    }
    ctx.pushWorkshopHistory?.(); // CAL100 — annulable comme le reste de l'atelier
    const dup = duplicatedObstacle(o, prochainId('obs', tousLesObstacles(ctx)), place);
    ranger([dup], dup.id); // lot 65
    setStatus('Obstacle dupliqué — ajustez sa position, ou posez une trame régulière.');
  });

  // CAL73 — pose en trame régulière : N×M copies de l'obstacle sélectionné, au pas SAISI
  // (aucune détection automatique par vision — hors périmètre). Le premier point de la
  // trame REMPLACE l'original (même id) ; les suivants sont de NOUVEAUX obstacles — le tout
  // est UNE seule photo d'historique (un seul Ctrl+Z annule toute la trame).
  obsGridPlaceBtn?.addEventListener('click', () => {
    const o = ctx.obstacles.find((x) => x.id === ctx.selectedObsId);
    if (!o) {
      setStatus('Sélectionnez d’abord l’obstacle à poser en trame.');
      return;
    }
    const spacing = parseNum(obsGridSpacingEl?.value ?? '');
    const cols = Math.round(parseNum(obsGridColsEl?.value ?? ''));
    const rows = Math.round(parseNum(obsGridRowsEl?.value ?? ''));
    const positions = gridPositions([o.centerLng, o.centerLat], spacing, cols, rows);
    // ACAL1032 — le champ fautif (pas, puis colonnes, puis lignes) est marqué et reçoit le focus.
    const fautif = !(spacing > 0) ? obsGridSpacingEl : !(cols >= 1) ? obsGridColsEl : !(rows >= 1) ? obsGridRowsEl : null;
    for (const f of [obsGridSpacingEl, obsGridColsEl, obsGridRowsEl]) f?.removeAttribute('aria-invalid');
    if (!positions.length) {
      fautif?.setAttribute('aria-invalid', 'true');
      fautif?.focus();
      setStatus('Pas ou nombre de trame invalide (saisissez un pas > 0 et des colonnes/lignes ≥ 1).');
      return;
    }
    ctx.pushWorkshopHistory?.(); // CAL100 — UNE SEULE photo pour toute la trame
    const [first, ...rest] = positions;
    const copies: Obstacle[] = [{ ...o, centerLng: first[0], centerLat: first[1] }];
    for (const p of rest) copies.push(duplicatedObstacle(o, prochainId('obs', [...tousLesObstacles(ctx), ...copies]), p)); // ACAL64
    // ACAL2143 — une trame qui déborde du pan est DITE (les copies dehors n'agissent pas, « À régler » les nomme) ; lot 65 : chacune jugée sur SON pan.
    const dehors = ctx.closed ? copies.filter((c) => !obstacleDansLePan(c, ctx.areas.find((a) => a.id === panQuiContient(c, ctx) && a.id !== ctx.activeAreaId)?.vertices ?? ctx.vertices)).length : 0;
    ranger(copies, o.id); // lot 65 — chaque copie au pan qui contient son centre
    setStatus(`${positions.length} obstacles posés en trame (${cols} × ${rows}, pas ${fmt1(spacing)} m).${dehors ? ` ${dehors} dépasse${dehors > 1 ? 'nt' : ''} du pan : à régler.` : ''}`);
  });

  syncEngageBanner(); // CAL72 — état initial (dossier rechargé avec des obstacles PLAN/DEVINE)

  return {
    redrawObstacles,
    apresRedessin: (fn: () => void) => { apresRedessin = fn; }, // ACAL1409
    redrawExclusionZones,
    beginZone,
    setPreviewRect,
    clearPreview,
    syncObsEdit,
    selectObstacle,
    updateSelected,
    deleteSelected,
    addObstacle,
    poserObstacleDepuisContour,
    obstacleAtPoint, panDuClic: (pt: LngLat, surObstacle: boolean) => panDuClic(pt, ctx as never, surObstacle), // Rejeu 32 — le pan non actif sous un clic
    setObstacleMode,
    beginDraw,
    moveDraw,
    endDraw,
    tryBeginMove,
    doMove,
    endMove,
    vertexAtPoint,
    tryBeginVertexMove,
    doVertexMove,
    endVertexMove,
    envAtPoint,
    armerPoseEnvironment: armerPose,
    poserEnvironment,
    tryBeginEnvMove,
    doEnvMove,
    endEnvMove,
    redrawEnvironment,
    relireEnvironment, // ACAL1406
    armerTrace,
    modeTraceArme: () => modeTrace,
    gabaritsObstacle: () => gabaritsObstacle.map((g) => ({ ...g })),
    modulesSurAllees,
    quitterOutil, // Lot 15
  };
}
