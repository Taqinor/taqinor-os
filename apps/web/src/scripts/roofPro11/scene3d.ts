/**
 * Scène 3D Three.js du builder pro-11 (couche WebGL personnalisée MapLibre).
 * Extraite de roof-tool-pro11.ts (split modulaire 2026-06-20) — comportement
 * INCHANGÉ, octet pour octet.
 *
 * Contient : la COUCHE PERSONNALISÉE MapLibre (`onAdd` qui bâtit le
 * `WebGLRenderer`/scène/caméra/lumières/ombres, `render`, et `onRemove` qui
 * libère TOUTES les ressources GPU — garde W70 conservée à l'identique), les
 * utilitaires de scène (`disposeObject`/`disposeScene`/`makeIM`/`setOrigin`),
 * la texture/photo de toit (`setDeckUVs`/`applyRoofPhoto`), l'étiquette de
 * taille (`coteBoite`, obstacle3d.ts), le chemin de construction d'une zone
 * (`buildZoneMeshes`), le re-rendu des autres zones (`appendOtherZones`) et le
 * rendu complet d'une zone active (`renderScene`).
 *
 * L'entrée garde la construction de la carte et le boot `map.on('load')` (qui
 * AJOUTE `customLayer`) ; la couche elle-même + ses callbacks viennent d'ici.
 * Les fonctions inter-modules (renderConfig de l'optimiseur, etc.) ne sont pas
 * appelées d'ici ; l'état partagé (obstacles/zones/disposition) passe par `ctx`.
 */
import * as maplibregl from 'maplibre-gl';
import { creerPoignees3d, type PoigneeEcran } from './poigneesSommets3d'; import { installerCroche, retirerCroche, declarerEtiquettesPosees } from './etiquettesEcran'; import { creerLiberationDifferee } from './liberationDifferee'; // ACAL1185, ACAL2121, ACAL1347
import * as THREE from 'three';
import { enuSharedEdgeOverlapM } from './edgeOverlap'; import { lieuDeRepli } from './provenanceEpingle'; // T4-X2-005
import { makeCompose, configureShadowRenderer, ringsBBox, placerSoleilScene, TROIS_ETIQUETTES, type CadreSoleil } from './threeShared'; // lot 8 : placerSoleilScene
import { PANEL2_THICK_M, sunDirection, publierPas } from '../../lib/roofPro2';
import { rowSelfShading } from '../../lib/shadingEngine';
import {
  type PackResult,
  type PanelGrid,
  type ConfigFamily,
} from '../../lib/estimatorBrainV2';
import {
  PITCHED_FLUSH_STANDOFF_M,
  eaveUpSlopeCoord,
  flushPanelCenterAt,
  pitchedDeckZ,
  upSlopeCoord,
  pitchedRise,
} from '../../lib/estimatorBrainV6';
import { ringBBox, type LngLat } from '../../lib/roof';
import { type Obstacle } from '../../lib/obstacles';
import { panelQuadsLngLat, PLAN_DEG2M, PLAN_DEG2RAD, type PlanQuad } from './modulesGeo'; // ACAL528 — déplacés tels quels
export { panelQuadsLngLat, type PlanQuad }; // ré-export : `roof-tool-pro11.ts`, `perf.test.ts`
import { roofImageRequest, roofVertexUV, mapboxStaticRoofImageUrl, FOND_SANS_IMAGERIE_SOMBRE } from '../../lib/roofConfig';
// CALX100 — `FLOORS`/`FLOOR_HEIGHT_M` ne sont plus lus ici : la hauteur des murs vient du
// document (`batiment.ts`), qui garde ces deux constantes comme sa hauteur de DESSIN.
import {
  DECK_THK,
  OBSTACLE_BOX_H_M,
  DEG2RAD,
  DEG2M,
} from './constants';
import { type AreaRecord, type ZoneRenderPlan, type RenderSceneFn } from './types';
import { makeCanadianPanelTexture, type JeuPanneau } from './panelTexture';
import { aplatirEnPlan, poserOeil, verreEtOeilAtelier } from './oeilCamera'; // ACAL1984, T4-U1-017, LOT 6
import { boiteObstacle, selonLaVue, NOM_DALLE, obstaclesSurLeToit, pansDuToit, coteBoite, poserCotesBoites } from './obstacle3d'; // ACAL1820 ; obstacle 3D, ACAL2069 ; ACAL2143 (dalles nommées) ; Lot 52 (cote face à l'écran)
import { poseMasqueeSurCoque, celluleDessinee } from './poseMasquee'; // ACAL1945
import { shapeToEnu, shapeFromEnu, enuAzimuthDeg, enuVertexAverage, outwardEdgeAzimuthDeg } from './roofShapeEnu';
import { etiquettesChaines, calqueElectriqueVisible, brancherCalqueElectrique, pastillesEcran, type ChaineAPoser } from './electrique3d'; // ACAL1944 ; T4-X7-015
import { teintesBatiment, eclatPresentation, TEINTES_PRESENTATION, jeuDeLaScene, cadreOmbreClient, solOmbreClient, ombresObstacles } from './jeuPresentation'; // ACAL1839 ; lot 8
import { geometrieJupe } from './jupePignon'; import { creerDalleVivante } from './dalleVivante'; // ACAL1839 ; dalle vivante (glissé d'un coin)
import { CAP_TROIS_QUARTS_DEG } from './vuesCamera'; // ACAL1839 (suite) — d'où l'on regarde la maison montrée au client
import { enPresentation, montreALEtape, surEtape, surPresentation } from './presentationCarte'; // ACAL1839 ; suites v2 — l'étape
import { type Ctx } from './context';
import { poserEtiquettesNumeros } from './numerotation'; // CALX111
// CALX94 câblage — couleur d'arête RETENUE (correction manuelle prioritaire), PURE.
import { couleursAretes, type EdgeDeductionZone } from './edges';

/** CALX94 — convention de dessin : le trait de contour est posé 6 cm au-dessus de la
 *  dalle pour ne pas z-fighter avec elle. Aucune portée d'ingénierie. */
const EDGE_LINE_LIFT_M = 0.06;
/** ACAL2042 — de combien le volume qui porte l'ombre des murs s'arrête sous leur sommet (m) : plus que l'écart mur/dalle (0,02 m) et que quelques texels de la carte d'ombre. */
const RETRAIT_OMBRE_MURS_M = 0.1;

import {
  HAUTEUR_DESSIN_M,
  acrotereDuBatiment,
  batimentDuPan,
  construireLucarnes,
  hauteurExtrusion,
  lucarnesDuPan,
  percerPanLucarnes,
  construireAcrotere,
} from './batiment'; // CALX100/101/102 — hauteur, acrotère et lucarne viennent du DOCUMENT
import { type PerimeterSetbacks } from '../../lib/roofPro2';
import { construireMaillagesPose, enMotsDOmbriere } from './poseSurfaces'; // CALX124

import { teinterAllees } from './teinteAllees'; // CALX403
import { creerCanalTeinte, type CouleurDe } from './canalTeinte'; // ACAL1621
import { appliquerCiel, cielSuitLeSoleil } from './ciel'; // ACAL431 ; lot 8
import { creerRelancePhoto } from './relancePhoto'; // lot 8
import { porteeAppliquee, poserTrianglesDeRangee } from './piedsChassis'; // ACAL579 — boucle des tronçons sortie
import { affectationGroupKey, affectationGroupLabel, identifiantsModulesParCellule, libelleModuleAffecte } from './libellesAffectation'; // ACAL729

/** Dépendances injectées (carte + capacités de l'appareil, figées au boot). */
export interface Scene3dDeps {
  /** La carte MapLibre (canvas WebGL, triggerRepaint pour les images de toit asynchrones). */
  map: maplibregl.Map;
  /** Appareil modeste (mémoire ≤ 4 Go ou ≤ 4 cœurs) → antialias coupé, ombres réduites. */
  lowEnd: boolean;
  /** Côté de la carte d'ombre (1024 en bas de gamme, 2048 sinon). */
  shadowSize: number;
  /**
   * VISIONNEUSE (lecture seule, page publique /proposition) — additif, défaut
   * false : le rendu de l'ERP reste octet pour octet inchangé sans ce drapeau.
   * Le module n'écoute AUCUN geste utilisateur (il ne fait que dessiner), donc
   * ce drapeau ne coupe aucune interaction ; il retire les deux marques qui
   * n'ont de sens que pendant l'ÉDITION :
   *  1. les pans NON actifs ne sont plus atténués (dans l'ERP le pan en cours
   *     d'édition ressort ; le client, lui, doit voir TOUTE son installation
   *     avec les mêmes matériaux — mêmes panneaux, mêmes rails, même éclat) ;
   *  2. les étiquettes de TAILLE posées sur les boîtes d'obstacle (« 2,0 × 1,2 m »,
   *     l'aide au placement) ne sont plus dessinées — les boîtes, elles, restent.
   */
  readOnly?: boolean;
  /**
   * CALX101 — les quatre retraits de rive RÉGLÉS dans l'atelier (CAL76), lus à la demande
   * comme l'optimiseur les lit (`optimizer.ts` `setbacksOf`). Seul `parapetM` sert ici :
   * c'est l'ÉPAISSEUR du bandeau d'acrotère quand une hauteur de relevé est SAISIE.
   * Optionnel : absent = aucun bandeau d'acrotère, la scène d'aujourd'hui octet pour octet.
   */
  setbacksOf?: () => PerimeterSetbacks;
}

export interface Scene3d {
  /** Couche personnalisée MapLibre (ajoutée par l'entrée dans map.on('load')). */
  customLayer: maplibregl.CustomLayerInterface;
  /** Libère les meshes/matériaux de la scène (sans toucher les textures partagées). */
  disposeScene: () => void;
  /** Positionne l'origine ENU de la matrice modèle (lng/lat du pack actif). */
  setOrigin: (origin: LngLat) => void;
  /** Re-dessine les AUTRES zones (subduées) ; renvoie leurs anneaux translatés. */
  appendOtherZones: (activeOrigin: LngLat) => [number, number][][];
  /** Rendu complet de la zone ACTIVE (bâtiment + dalle + panneaux + obstacles + soleil). */
  renderScene: RenderSceneFn;
  /** Lot 8 — repose le SOLEIL seul (`ctx.sunDay`/`ctx.sunHour` : lumière, ombres, ciel) et repeint, sans reconstruire un maillage. */
  poserSoleil: () => void;
  /** ACAL1839 — sommets du volume de la maison `[lng, lat, hauteur m]` (atelier ERP ; vide sinon) : le cadrage du volume. */
  volumeScene: () => [number, number, number][];
  /** Réinitialise la photo de toit + la matrice modèle (appelé par clearEditorState). */
  resetTextures: () => void;
  /**
   * CALX219 câblage — ATTACHE la couche électrique (le `groupe` three.js que
   * `creerCoucheElectrique` construit, lot 4) à la racine de la scène, et la RÉ-ATTACHE
   * après chaque `renderScene` — sans quoi le groupe existe mais n'est jamais rendu.
   * La scène ne fait que l'attacher : elle ne construit RIEN dedans et ne le libère
   * JAMAIS (`disposeScene` le détache d'abord), son créateur en reste propriétaire.
   * `null` le détache. Appelable avant `onAdd` : l'attache se fait alors au premier rendu.
   */
  setCoucheElectrique: (groupe: THREE.Object3D | null) => void;
  /** W88 — surligne le panneau de la zone active correspondant à `cellIndex` (or = sélection),
   *  ou efface tout surlignage (cellIndex null). Pose les couleurs d'instance + repeint. */
  setPanelHighlight: (cellIndex: number | null) => void;
  /** WJ21 — teinte CHAQUE panneau de la zone active par son accès solaire (0–1) via
   *  `colorFor(cellIndex)` (rouge=faible → vert=plein soleil), ou remet tout à blanc si
   *  `colorFor` est null (heatmap désactivée). Réutilise le buffer instanceColor. */
  setSolarAccessHeatmap: (colorFor: CouleurDe) => void;
  /** CAL126 — teinte les modules PAR CHAÎNE / PAR MPPT. Même canal que la carte
   *  d'accès solaire (buffer `instanceColor`), source DIFFÉRENTE : la table
   *  `electrique.affectation` du serveur, traduite par `affectationColorFn`.
   *  `null` remet la teinte d'origine. Les deux colorations partagent le canal :
   *  la dernière appelée gagne, exactement comme deux réglages d'un même bouton. */
  setStringColoring: (colorFor: ((cellIndex: number) => { r: number; g: number; b: number }) | null) => void;
  /** ACAL286 — repeint la zone active depuis `ctx.affectationColoration` (table servie) ; la
   *  teinte est ré-appliquée à chaque rendu de la scène (le mesh est reconstruit). */
  rafraichirAffectation: () => void;
  /** W115 / ACAL87 — instantané PNG (data URL) de la 3D rendue, lu APRÈS un rendu réel ;
   *  null si le renderer/canvas est indisponible OU si l'image est entièrement
   *  transparente (jamais un PNG vide téléversé). */
  snapshot: () => Promise<string | null>;
  /** ACAL1185 — positions écran des poignées 3D des coins ([] en vue de dessus). */
  positionsPoigneesEcran: () => PoigneeEcran[];
  /** CAL180 — rend la SCÈNE dans une cible HORS ÉCRAN à `scale` fois la taille du
   *  canvas et renvoie un blob PNG, avec les dimensions RÉELLEMENT obtenues (le
   *  facteur est rabaissé si le plafond `HD_MAX_SIDE_PX` l'impose). `null` si la
   *  scène n'est pas rendable (pas de WebGL, contexte perdu, canvas sans surface).
   *  N'altère NI le canvas à l'écran, NI l'affiche client existante. */
  renderOffscreen: (
    scale: number,
  ) => Promise<{ blob: Blob; width: number; height: number; scale: number } | null>;
  /** ACAL537 — la scène (repère LOCAL du site, mètres) en glTF binaire pour un architecte ;
   *  `null` si rien n'est rendable. Aucun prix ni donnée client : la scène n'en porte pas. */
  exporterSceneGltf: () => Promise<{ blob: Blob } | null>;
}

/** ACAL537 — sérialise un groupe three en `.glb` (chargé à la demande : le lot de l'atelier ne
 *  grossit pas). Les `InstancedMesh` sortent en `EXT_mesh_gpu_instancing`, un par type de pièce. */
export async function groupeVersGlb(groupe: THREE.Object3D): Promise<Blob> {
  // @ts-ignore — `three` n'a pas de types ici (src/types/three-shim.d.ts ne couvre que `three`).
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const glb = await new GLTFExporter().parseAsync(groupe, { binary: true, onlyVisible: true });
  return new Blob([glb as ArrayBuffer], { type: 'model/gltf-binary' });
}

// ════════════════════════ W107 — faîtière commune (pans connectés) ════════════════════════
// Deux pans EN PENTE qui partagent une arête doivent se rejoindre sur une FAÎTIÈRE commune,
// pas flotter comme deux couvercles indépendants. On détecte l'adjacence en ENU (mètres, frame
// commune de la scène), on calcule la hauteur de faîtière NATURELLE de chaque pan (rive amont)
// et on remonte chaque pan connecté d'un `ridgeLiftM` constant pour que les arêtes de faîtière
// du groupe coïncident à la hauteur MAX du groupe (le plan monte sans changer de pente → l'égout
// reste ≥ wallH). Tout est PUR (numbers in, numbers out), sans Three ni DOM.

/** Un pan en pente candidat à l'alignement de faîtière (ring ENU dans la frame de scène). */
export interface RidgePan {
  /** Anneau ENU (mètres) du pan, déjà translaté dans la frame commune de la scène active. */
  ringENU: [number, number][];
  /** Azimut de face (= pack.azimuthDeg du pavage affleurant). */
  facingAzimuthDeg: number;
  /** Pente (°) du pan. */
  tiltDeg: number;
}

/** Deux pans ENU partagent-ils une arête ? (au moins une paire d'arêtes coïncidentes). */
function pansSharedEdge(a: RidgePan, b: RidgePan): boolean {
  const ra = a.ringENU;
  const rb = b.ringENU;
  for (let i = 0; i < ra.length; i++) {
    const a1 = ra[i];
    const a2 = ra[(i + 1) % ra.length];
    for (let j = 0; j < rb.length; j++) {
      const b1 = rb[j];
      const b2 = rb[(j + 1) % rb.length];
      if (enuSharedEdgeOverlapM(a1, a2, b1, b2) > 0) return true;
    }
  }
  return false;
}

/** Hauteur de faîtière NATURELLE d'un pan (rive amont) au-dessus de sa base : (rive amont −
 *  égout) × tan(pente) — la montée du plan incliné sur toute sa profondeur. */
function naturalRidgeHeightM(pan: RidgePan): number {
  let minUp = Infinity;
  let maxUp = -Infinity;
  for (const [x, y] of pan.ringENU) {
    const u = upSlopeCoord(x, y, pan.facingAzimuthDeg);
    if (u < minUp) minUp = u;
    if (u > maxUp) maxUp = u;
  }
  if (!Number.isFinite(minUp) || !Number.isFinite(maxUp)) return 0;
  return pitchedRise(maxUp - minUp, pan.tiltDeg);
}

/**
 * W107 — pour chaque pan EN PENTE, le lift vertical (m) à appliquer pour que les pans
 * CONNECTÉS se rejoignent sur une faîtière commune. On regroupe les pans par adjacence
 * (composantes connexes via arêtes partagées) ; dans chaque groupe de ≥ 2 pans, la faîtière
 * commune est la hauteur MAX des faîtières naturelles du groupe, et chaque pan reçoit
 * `lift = ridgeCommun − faîtièreNaturelle` (≥ 0 ; le plan monte, l'égout reste ≥ base). Un
 * pan isolé (groupe de 1) ou non-pente garde lift 0 → rendu inchangé. Pur.
 */
export function computeRidgeLifts(pans: RidgePan[]): number[] {
  const n = pans.length;
  const lifts = new Array<number>(n).fill(0);
  if (n < 2) return lifts;
  // Composantes connexes (union-find léger via parcours).
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (pansSharedEdge(pans[i], pans[j])) union(i, j);
    }
  }
  // Faîtière naturelle par pan + max par groupe.
  const natural = pans.map(naturalRidgeHeightM);
  const groupMax = new Map<number, number>();
  const groupSize = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const g = find(i);
    groupMax.set(g, Math.max(groupMax.get(g) ?? -Infinity, natural[i]));
    groupSize.set(g, (groupSize.get(g) ?? 0) + 1);
  }
  for (let i = 0; i < n; i++) {
    const g = find(i);
    if ((groupSize.get(g) ?? 1) < 2) continue; // pan isolé → pas de lift
    lifts[i] = Math.max(0, (groupMax.get(g) ?? natural[i]) - natural[i]);
  }
  return lifts;
}

// ═══════════ CAL61 — calage d'altitude MIXTE (pans plats + pans en pente) ═══════════
// `computeRidgeLifts` ci-dessus ne recense QUE les pans en pente (leur calage réciproque,
// W107) : un pan PLAT accolé (auvent) n'y participe jamais et reste posé à sa hauteur de
// base — il flotte ou s'enfonce dès que son voisin en pente est relevé par le lift de
// faîtière commune. `computeMixedAltitudeOffsets` étend le calage : les pans EN PENTE
// gardent EXACTEMENT le lift que `computeRidgeLifts` leur donnerait (même composantes
// connexes, même formule — preuve par test de non-régression), et un pan PLAT accolé à un
// (ou plusieurs) pan(s) en pente reçoit un lift qui amène son dessus au niveau du DESSOUS
// du toit en pente exactement à l'arête partagée (pas à la faîtière, pas ailleurs) — s'il
// touche plusieurs pans en pente à des hauteurs différentes, on prend le plus HAUT (le toit
// plat ne doit jamais transpercer un pan en pente qui passe au-dessus). Un pan plat sans
// voisin en pente garde lift 0 (inchangé).

/** Un pan mixte candidat au calage (plat OU en pente). */
export interface MixedRidgePan extends RidgePan {
  /** true pour un pan EN PENTE (flush) — false pour un pan plat. */
  pitched: boolean;
}

/** Hauteur (m) du DESSOUS d'un pan EN PENTE (sans lift) à la coordonnée amont-aval `u` —
 *  0 à l'égout (u = minUp), monte de tan(pente) par mètre vers l'amont. */
function pitchedHeightAtU(pan: RidgePan, u: number): number {
  let minUp = Infinity;
  for (const [x, y] of pan.ringENU) {
    const up = upSlopeCoord(x, y, pan.facingAzimuthDeg);
    if (up < minUp) minUp = up;
  }
  if (!Number.isFinite(minUp)) return 0;
  return pitchedRise(u - minUp, pan.tiltDeg);
}

/** Hauteur (m) du pan en pente `pan` au MILIEU du segment ENU (a→b) — utilisé pour évaluer
 *  la hauteur de toit exactement là où un pan plat le touche. */
function pitchedHeightAtEdgeMid(pan: RidgePan, a: [number, number], b: [number, number]): number {
  const midX = (a[0] + b[0]) / 2;
  const midY = (a[1] + b[1]) / 2;
  const u = upSlopeCoord(midX, midY, pan.facingAzimuthDeg);
  return pitchedHeightAtU(pan, u);
}

export function computeMixedAltitudeOffsets(pans: MixedRidgePan[]): number[] {
  const n = pans.length;
  const offsets = new Array<number>(n).fill(0);
  if (n < 2) return offsets;

  // 1) Pans en pente : EXACTEMENT le même lift que computeRidgeLifts sur le sous-ensemble
  //    des pans en pente (les pans plats n'entrent jamais dans leurs composantes connexes —
  //    non-régression garantie : même graphe, même formule).
  const pitchedIdx: number[] = [];
  for (let i = 0; i < n; i++) if (pans[i].pitched) pitchedIdx.push(i);
  const pitchedLifts = computeRidgeLifts(pitchedIdx.map((i) => pans[i]));
  pitchedIdx.forEach((i, k) => (offsets[i] = pitchedLifts[k]));

  // 2) Pans plats : lift = hauteur MAX (dessous du toit en pente + son propre lift, déjà
  //    connu depuis l'étape 1) parmi tous les pans en pente qui partagent une arête.
  for (let i = 0; i < n; i++) {
    if (pans[i].pitched) continue;
    let best = 0;
    const ra = pans[i].ringENU;
    for (const j of pitchedIdx) {
      const rb = pans[j].ringENU;
      for (let x = 0; x < ra.length; x++) {
        const a1 = ra[x];
        const a2 = ra[(x + 1) % ra.length];
        for (let y = 0; y < rb.length; y++) {
          const b1 = rb[y];
          const b2 = rb[(y + 1) % rb.length];
          if (enuSharedEdgeOverlapM(a1, a2, b1, b2) > 0) {
            const h = pitchedHeightAtEdgeMid(pans[j], b1, b2) + offsets[j];
            if (h > best) best = h;
          }
        }
      }
    }
    offsets[i] = Math.max(0, best);
  }
  return offsets;
}

// ═══════════ CAL56 — préréts de forme de toiture (2/4 pans, appentis, plat) ═══════════
// L'atelier ne connaissait qu'un type binaire par zone (plat/pente saisi manuellement) —
// aucun préré ne GÉNÉRAIT les pans depuis le contour tracé. Ci-dessous : géométrie PURE
// (aucun Three, aucun DOM) qui découpe le contour FERMÉ en pans cohérents ; le rendu 3D
// de chaque pan réutilise ensuite le chemin existant (une zone `ctx.areas` par pan, comme
// le mode « plusieurs zones » — computeRidgeLifts ci-dessus aligne déjà leurs faîtières).
// Chaque pan reste ensuite éditable INDIVIDUELLEMENT (roofType/pitchDeg/azimuth par zone,
// mécanique zones.ts inchangée) — ce module ne fait QUE proposer la partition initiale.

/** Préréts de forme proposés. 'flat' et 'shed' (appentis) ne redécoupent rien (1 pan) ;
 *  'gable' (2 pans, faîtière centrale) et 'hip' (4 pans/croupe, pans en éventail depuis le
 *  centre) partitionnent le contour tracé. CALX96 — 'l_gable' et 't_gable' partitionnent un
 *  contour CONCAVE (bâtiment en L ou en T) en ailes rectangulaires, chacune ensuite
 *  redécoupée comme 'gable' (deux (ou trois) axes de faîtière détectés sur le contour). */
export type RoofShapePreset = 'flat' | 'shed' | 'gable' | 'hip' | 'l_gable' | 't_gable';

/** Un pan généré : son contour (même convention que `ctx.vertices` — anneau OUVERT, sans
 *  point de fermeture dupliqué) + l'azimut de face proposé (perpendiculaire sortant de son
 *  arête de référence). `flat` n'a pas de face — azimut ignoré côté appelant (roofType reste
 *  'flat'). */
export interface RoofShapePan {
  vertices: LngLat[];
  facingAzimuthDeg: number;
}

/** Découpe un polygone ENU par un demi-plan (Sutherland-Hodgman) : garde les points du
 *  côté `dot(p, normal) − offset ≤ 0`. Général (convexe ou concave), aire EXACTE de part
 *  et d'autre (aucune perte ni double-compte à la coupe). */
function clipHalfPlane(
  poly: readonly [number, number][],
  normal: [number, number],
  offset: number,
): [number, number][] {
  const side = (p: [number, number]) => p[0] * normal[0] + p[1] * normal[1] - offset;
  const lerp = (a: [number, number], b: [number, number]): [number, number] => {
    const da = side(a);
    const db = side(b);
    const t = da / (da - db);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const out: [number, number][] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const cur = poly[i];
    const prev = poly[(i - 1 + n) % n];
    const curSide = side(cur);
    const prevSide = side(prev);
    if (curSide <= 0) {
      if (prevSide > 0) out.push(lerp(prev, cur));
      out.push(cur);
    } else if (prevSide <= 0) {
      out.push(lerp(prev, cur));
    }
  }
  return out;
}

/** 'gable' pour UN contour ENU déjà découpé (utilisé tel quel par le préré 'gable' sur le
 *  contour entier, et une fois PAR AILE par 'l_gable'/'t_gable' ci-dessous, CALX96) — axe de
 *  faîtière = direction de l'arête la plus longue de `enu`, coupe à mi-profondeur. */
function gablePansEnu(enu: readonly [number, number][], origin: LngLat): RoofShapePan[] {
  let bestLen = -1;
  let ux = 1;
  let uy = 0;
  for (let i = 0; i < enu.length; i++) {
    const a = enu[i];
    const b = enu[(i + 1) % enu.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = dx * dx + dy * dy;
    if (len > bestLen) {
      bestLen = len;
      const l = Math.sqrt(len) || 1;
      ux = dx / l;
      uy = dy / l;
    }
  }
  // Axe perpendiculaire (profondeur du pan) — normale unitaire de l'axe de faîtière.
  const vx = -uy;
  const vy = ux;
  const proj = (p: readonly [number, number]) => p[0] * vx + p[1] * vy;
  let vMin = Infinity;
  let vMax = -Infinity;
  for (const p of enu) {
    const v = proj(p);
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  const vMid = (vMin + vMax) / 2;
  const sideA = clipHalfPlane(enu, [vx, vy], vMid); // v ≤ vMid → face vers −v (loin de la faîtière)
  const sideB = clipHalfPlane(enu, [-vx, -vy], -vMid); // v ≥ vMid → face vers +v
  // La face de CHAQUE pan est perpendiculaire à l'axe de faîtière, à l'opposé de la coupe —
  // calculée DIRECTEMENT depuis l'axe (v), jamais en cherchant « la plus longue arête » du
  // pan : celle-ci est à ÉGALITÉ entre l'égout réel et l'arête de coupe (même longueur, la
  // faîtière étant parallèle aux égouts), un départage ambigu aurait pu retenir la coupe.
  const pans: RoofShapePan[] = [];
  if (sideA.length >= 3) pans.push({ vertices: sideA.map((p) => shapeFromEnu(p, origin)), facingAzimuthDeg: enuAzimuthDeg(-vx, -vy) });
  if (sideB.length >= 3) pans.push({ vertices: sideB.map((p) => shapeFromEnu(p, origin)), facingAzimuthDeg: enuAzimuthDeg(vx, vy) });
  return pans;
}

// ═══════════ CALX96 — préréts EN L / EN T (contour CONCAVE) ═══════════
// Un toit en L ne s'obtenait jusqu'ici qu'en traçant PLUSIEURS zones à la main (aucun préré
// ne détectait le coin concave). Ci-dessous : détection du (des) sommet(s) RÉFLEXE(S) d'un
// contour ENU, découpe récursive en ailes rectangulaires CONVEXES à chaque coin trouvé (une
// aile en L = 1 coin = 2 ailes ; une aile en T = 2 coins = 3 ailes — les « deux (ou trois) axes
// de faîtière » du constat), puis `gablePansEnu` sur CHAQUE aile (même géométrie que 'gable',
// aire EXACTEMENT conservée : c'est une PARTITION par plans de coupe successifs, jamais un
// double-compte ni une perte). Un contour CONVEXE (aucun coin réflexe) est REFUSÉ en le
// disant — produire malgré tout un « gable » simple serait un découpage FAUX pour la forme
// demandée, pas un repli raisonnable.

/** Deux fois l'aire signée (positif ⇒ contour CCW, négatif ⇒ CW) — sert UNIQUEMENT à
 *  connaître le sens de rotation pour distinguer un virage CONVEXE d'un virage RÉFLEXE. */
function enuSignedArea2(poly: readonly [number, number][]): number {
  let sum = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum;
}

/** Tolérance sur le produit vectoriel d'un virage — sous ce seuil, trois points quasi
 *  alignés (un sommet redondant introduit par une coupe précédente) ne comptent NI comme
 *  convexes NI comme réflexes : ni retenus pour une NOUVELLE coupe, ni un faux refus. */
const REFLEX_EPS = 1e-9;

/** L'INDICE du premier sommet RÉFLEXE (angle intérieur > 180°) de `poly`, ou -1 si le
 *  contour est CONVEXE (aucun coin à séparer). */
function findReflexVertexIndex(poly: readonly [number, number][]): number {
  const n = poly.length;
  if (n < 4) return -1; // un triangle est toujours convexe
  const orientation = enuSignedArea2(poly) >= 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const cur = poly[i];
    const next = poly[(i + 1) % n];
    const e1x = cur[0] - prev[0];
    const e1y = cur[1] - prev[1];
    const e2x = next[0] - cur[0];
    const e2y = next[1] - cur[1];
    const cross = e1x * e2y - e1y * e2x;
    if (cross * orientation < -REFLEX_EPS) return i;
  }
  return -1;
}

/** Intersection du RAYON (`origin + t·dir`, t > 0) avec le segment `[a, b]` (s ∈ [0, 1]),
 *  résolue par Cramer — `null` si parallèle ou hors segment/derrière l'origine. */
function rayEdgeIntersection(
  origin: readonly [number, number],
  dir: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
): { t: number; s: number; point: [number, number] } | null {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const det = dir[0] * -ey - -ex * dir[1]; // = ex·dir.y − ey·dir.x
  if (Math.abs(det) < 1e-12) return null; // rayon parallèle à l'arête
  const ox = a[0] - origin[0];
  const oy = a[1] - origin[1];
  const t = (ox * -ey - -ex * oy) / det;
  const s = (dir[0] * oy - dir[1] * ox) / det;
  if (t <= 1e-9 || s < -1e-9 || s > 1 + 1e-9) return null;
  return { t, s, point: [origin[0] + t * dir[0], origin[1] + t * dir[1]] };
}

/** Le point le plus proche où le rayon partant de `poly[i]` en direction `dir` recroise la
 *  frontière du polygone — les deux arêtes ADJACENTES au sommet `i` sont ignorées (le rayon en
 *  part, il ne peut pas y revenir). `{edge}` est l'indice `k` du segment `poly[k]→poly[k+1]`
 *  où tombe le point, pour reconstruire les deux morceaux ensuite. */
function castRayToBoundary(
  poly: readonly [number, number][],
  i: number,
  dir: readonly [number, number],
): { point: [number, number]; edge: number } | null {
  const n = poly.length;
  const origin = poly[i];
  let best: { t: number; point: [number, number]; edge: number } | null = null;
  for (let k = 0; k < n; k++) {
    if (k === i || k === (i - 1 + n) % n) continue;
    const hit = rayEdgeIntersection(origin, dir, poly[k], poly[(k + 1) % n]);
    if (hit && (!best || hit.t < best.t)) best = { t: hit.t, point: hit.point, edge: k };
  }
  return best;
}

/** Découpe `poly` en 2 morceaux par une DIAGONALE : du sommet réflexe `i`, en suivant `dir`
 *  (le PROLONGEMENT d'une de ses deux arêtes adjacentes), jusqu'au point où elle recroise la
 *  frontière. Chirurgie de LISTE DE SOMMETS — jamais un clip par demi-plan général
 *  (`clipHalfPlane`) : pour un contour rectiligne, la ligne de coupe est TOUJOURS colinéaire à
 *  une arête EXISTANTE (l'arête même qui définit la frontière partagée des deux ailes), ce qui
 *  dégénère Sutherland-Hodgman en sommets dupliqués (mesuré, CALX96 — un rectangle recoupé
 *  restait réflexe en boucle). `null` si le rayon ne recroise rien d'exploitable (défensif). */
function splitAtReflexVertex(
  poly: readonly [number, number][],
  i: number,
  dir: readonly [number, number],
): [[number, number][], [number, number][]] | null {
  const hit = castRayToBoundary(poly, i, dir);
  if (!hit) return null;
  const n = poly.length;
  const { point: cutPoint, edge: k } = hit;
  const a: [number, number][] = [];
  for (let idx = i; ; idx = (idx + 1) % n) {
    a.push(poly[idx]);
    if (idx === k) break;
  }
  a.push(cutPoint);
  const b: [number, number][] = [cutPoint];
  for (let idx = (k + 1) % n; ; idx = (idx + 1) % n) {
    b.push(poly[idx]);
    if (idx === i) break;
  }
  if (a.length < 3 || b.length < 3) return null;
  return [a, b];
}

/** Décompose récursivement un contour CONCAVE en ailes CONVEXES — une coupe par sommet
 *  réflexe rencontré (en essayant le PROLONGEMENT de son arête entrante, puis sortante),
 *  jusqu'à ce qu'aucun morceau n'en porte plus. `depth` est un garde-fou défensif (un contour
 *  réel n'a jamais plus de quelques coins) ; au-delà, le morceau restant est rendu TEL QUEL
 *  plutôt que de boucler. */
function splitIntoConvexWings(poly: readonly [number, number][], depth = 0): [number, number][][] {
  const reflexIndex = findReflexVertexIndex(poly);
  if (reflexIndex < 0 || depth > 6) return [Array.from(poly)];
  const n = poly.length;
  const prev = poly[(reflexIndex - 1 + n) % n];
  const cur = poly[reflexIndex];
  const next = poly[(reflexIndex + 1) % n];
  const directions: [number, number][] = [
    [cur[0] - prev[0], cur[1] - prev[1]], // prolongement de l'arête ENTRANTE
    [next[0] - cur[0], next[1] - cur[1]], // prolongement de l'arête SORTANTE
  ];
  for (const [dx, dy] of directions) {
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue; // arête dégénérée (deux sommets confondus) — l'autre tranchera
    const split = splitAtReflexVertex(poly, reflexIndex, [dx / len, dy / len]);
    if (!split) continue;
    const [a, b] = split;
    return [...splitIntoConvexWings(a, depth + 1), ...splitIntoConvexWings(b, depth + 1)];
  }
  // Ni l'une ni l'autre arête adjacente n'a pu servir de ligne de coupe (défensif) : le
  // morceau est rendu tel quel plutôt qu'un découpage inventé.
  return [Array.from(poly)];
}

/** E110-6 — les croupes d'un contour RECTANGULAIRE non carré : faîtage dans le grand axe, en retrait d'une
 *  demi-largeur de chaque petit côté. Deux triangles (petits côtés) et deux trapèzes (longs côtés), tous de
 *  profondeur W/2 : la même pente arrive au même faîtage. `null` (éventail depuis le centre : la pyramide
 *  d'un carré) pour un carré à 10 cm près ou tout autre contour. */
function croupesEnu(
  enu: readonly [number, number][],
): { anneau: [number, number][]; a: [number, number]; b: [number, number] }[] | null {
  if (enu.length !== 4) return null;
  const cotes = enu.map((a, i) => {
    const b = enu[(i + 1) % 4];
    return { a, b, dx: b[0] - a[0], dy: b[1] - a[1], l: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  // Angles droits à 5° près.
  const droit = cotes.every((c, i) => {
    const d = cotes[(i + 1) % 4];
    return c.l > 0 && d.l > 0 && Math.abs(c.dx * d.dx + c.dy * d.dy) / (c.l * d.l) < 0.087;
  });
  if (!droit) return null;
  const pairs = (cotes[0].l + cotes[2].l) / 2;
  const impairs = (cotes[1].l + cotes[3].l) / 2;
  if (Math.abs(pairs - impairs) < 0.1) return null;
  const k = pairs < impairs ? 0 : 1; // le premier PETIT côté
  const milieu = (i: number): [number, number] => [(cotes[i].a[0] + cotes[i].b[0]) / 2, (cotes[i].a[1] + cotes[i].b[1]) / 2];
  const m1 = milieu(k);
  const m2 = milieu(k + 2);
  const retrait = Math.min(pairs, impairs) / 2 / Math.hypot(m2[0] - m1[0], m2[1] - m1[1]); // W/2, en fraction de l'axe
  const vers = (t: number): [number, number] => [m1[0] + (m2[0] - m1[0]) * t, m1[1] + (m2[1] - m1[1]) * t];
  const f1 = vers(retrait);
  const f2 = vers(1 - retrait);
  return cotes.map(({ a, b }, i) => ({
    a,
    b,
    anneau: i === k ? [a, b, f1] : i === k + 2 ? [a, b, f2] : i === (k + 1) % 4 ? [a, b, f2, f1] : [a, b, f1, f2],
  }));
}

/**
 * CAL56 — génère les pans d'un préré de forme depuis le contour FERMÉ tracé (≥ 3 sommets).
 * PUR : aucune dimension inventée, seule la géométrie du tracé (+ la pente saisie, laissée
 * au caller — ce module ne pose qu'un contour et un azimut par pan).
 *  - 'flat'/'shed' : 1 pan = le contour entier (appentis = une seule face inclinée).
 *  - 'gable' (2 pans) : coupe le long de l'arête la plus longue (axe de faîtière), à la
 *    moitié de la profondeur perpendiculaire — deux pans qui se font face, faîtière commune
 *    (`computeRidgeLifts` les aligne au rendu).
 *  - 'hip' : un rectangle non carré a un faîtage (`croupesEnu`) ; sinon 4 pans pour un contour à 4
 *    sommets, N pans pour un contour à N sommets, en éventail depuis le centre — chaque arête devient la base d'un pan, l'aire totale est
 *    EXACTEMENT conservée (identité shoelace : la somme des aires signées des triangles
 *    (centre, sommet_i, sommet_i+1) vaut l'aire du polygone, quel que soit le point centre).
 *  - 'l_gable'/'t_gable' (CALX96) : le contour DOIT être concave (un coin en L/T) — il est
 *    séparé en ailes rectangulaires convexes (`splitIntoConvexWings`) puis chaque aile reçoit
 *    SA propre faîtière (`gablePansEnu`) ; un contour CONVEXE est REFUSÉ (`Error`, en nommant
 *    la raison) plutôt que de produire un simple gable qui ignorerait la forme demandée.
 * Un contour < 3 sommets renvoie [] (rien à découper).
 */
export function generateRoofShapePans(ring: LngLat[], shape: RoofShapePreset): RoofShapePan[] {
  if (!Array.isArray(ring) || ring.length < 3) return [];
  if (shape === 'flat' || shape === 'shed') {
    const origin = ring[0];
    const enu = ring.map((p) => shapeToEnu(p, origin));
    const center = enuVertexAverage(enu);
    // Appentis : face = l'arête la plus longue (le grand côté donne le sens de pente,
    // même heuristique que roofDominantAzimuthDeg). Plat : azimut ignoré par l'appelant.
    let bestLen = -1;
    let az = 180;
    for (let i = 0; i < enu.length; i++) {
      const a = enu[i];
      const b = enu[(i + 1) % enu.length];
      const len = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      if (len > bestLen) {
        bestLen = len;
        az = outwardEdgeAzimuthDeg(a, b, center);
      }
    }
    return [{ vertices: [...ring], facingAzimuthDeg: shape === 'flat' ? 180 : az }];
  }
  const origin = ring[0];
  const enu = ring.map((p) => shapeToEnu(p, origin));
  const center = enuVertexAverage(enu);
  if (shape === 'hip') {
    const faitage = croupesEnu(enu);
    if (faitage) {
      return faitage.map(({ anneau, a, b }) => ({
        vertices: anneau.map((p) => shapeFromEnu(p, origin)),
        facingAzimuthDeg: outwardEdgeAzimuthDeg(a, b, center),
      }));
    }
    const pans: RoofShapePan[] = [];
    for (let i = 0; i < enu.length; i++) {
      const a = enu[i];
      const b = enu[(i + 1) % enu.length];
      const triEnu: [number, number][] = [center, a, b];
      pans.push({
        vertices: triEnu.map((p) => shapeFromEnu(p, origin)),
        facingAzimuthDeg: outwardEdgeAzimuthDeg(a, b, center),
      });
    }
    return pans;
  }
  if (shape === 'l_gable' || shape === 't_gable') {
    if (findReflexVertexIndex(enu) < 0) {
      throw new Error(
        `generateRoofShapePans: le préré « ${shape} » suppose un contour CONCAVE (un coin ` +
          "en L/T à séparer en ailes) — ce contour est CONVEXE, aucun coin à trouver. " +
          "Utilisez 'gable' ou 'hip' pour un contour convexe.",
      );
    }
    const wings = splitIntoConvexWings(enu);
    const pans: RoofShapePan[] = [];
    for (const wing of wings) pans.push(...gablePansEnu(wing, origin));
    return pans;
  }
  // 'gable' — axe de faîtière = direction de l'arête la plus longue.
  return gablePansEnu(enu, origin);
}

// ═══════════ STRUCTURE RÉELLE TAQINOR — toit plat (fiche géométrique du 18/08) ═══════════
// Relevé sur les photos de chantier du dépôt (`equipe-pose-structure`, `mesure-rails`,
// `champ-villa`) : la structure n'appartient PAS au panneau. Ce n'est ni un bac lesté
// continu ni un trio de montants par module, mais un TRIANGLE RECTANGLE assemblé sur
// place — trois pièces boulonnées en profilé C galvanisé PERFORÉ — posé à CHAQUE
// jointure de panneaux, chaque pied sur son propre plot béton carré préfabriqué.

/** Profilé C galvanisé perforé : section 41 × 41 mm (rail type Unistrut — la seule
 *  section vue sur TOUS les chantiers : ni tube rond, ni cornière alu). */
const PROFILE_M = 0.041;
/** Platine acier plate boulonnée au pied de chaque montant : 120 × 60 mm, 8 mm. */
const PLATINE_L_M = 0.12;
const PLATINE_W_M = 0.06;
const PLATINE_T_M = 0.008;
/** Plot béton préfabriqué = le SOCLE, CARRÉ et discontinu : 30 × 30 × 20 cm, gris clair.
 *  Cote donnée par le fondateur le 18/08 sur ses poses réelles — ce n'est PAS une bordure
 *  allongée : chaque pied repose sur son propre plot carré. */
const SOCLE_L_M = 0.3;
const SOCLE_W_M = 0.3;
const SOCLE_H_M = 0.2;
/** Perforation du profilé : fentes oblongues ~11 mm de large, une tous les 30 mm ;
 *  ~20 mm de fente laissent ~10 mm de matière entre deux trous, comme sur les rails
 *  photographiés. C'est LA signature visuelle de la structure. */
const PERF_PITCH_M = 0.03;
const PERF_SLOT_W_M = 0.011;
const PERF_SLOT_L_M = 0.02;
/** Jeu MAXIMAL toléré entre deux panneaux encore tenus pour CONTIGUS le long d'une
 *  rangée. Le jeu de pose réel vaut 2 cm ; 25 cm absorbe les marges de l'optimiseur sans
 *  jamais souder deux rangées distinctes. Au-delà, le tronçon est coupé et chaque morceau
 *  reçoit ses propres triangles d'extrémité — un panneau ISOLÉ porte donc un triangle à
 *  chacun de ses deux bords. */
const CONTIG_GAP_M = 0.25;

/** Un panneau POSÉ ramené dans le repère LOCAL de la pose — la matière première de la
 *  détection de contiguïté qui place les triangles aux jointures. */
interface PanelFoot {
  /** Abscisse du centre le long de la rangée (m). */
  la: number;
  /** Profondeur de la rangée (m) — les panneaux d'une même rangée la partagent. */
  ld: number;
  /** Demi-largeur du module le long de la rangée (m) — propre à SA pose (PV62). */
  halfA: number;
  /** Longueur de pente du module (m) — donne la longueur du rail incliné. */
  slopeP: number;
  /** Montée du module (m) — donne la hauteur du montant arrière. */
  riseP: number;
  /** Demi-empreinte au sol (m) — donne la longueur de la traverse basse. */
  halfDepthP: number;
  /** Inclinaison SIGNÉE (rad) : négative sur la face E d'un chevron Est-Ouest. */
  signedTilt: number;
}

/**
 * Texture PROCÉDURALE du profilé C galvanisé PERFORÉ (aucun asset externe, aucune
 * dépendance nouvelle). Une TUILE = un module de perforation : les 41 mm de largeur de
 * la face sur l'axe U, les 30 mm d'entraxe des trous sur l'axe V. On y peint un fond
 * galva mate-brillant (lèvres pliées du C plus claires, fines rayures de laminage) et
 * une fente oblongue sombre. Bakée UNE fois sur un canvas 64 × 64 — puissance de deux,
 * donc `RepeatWrapping` sûr jusque sur un contexte WebGL 1 — puis répétée le long de
 * chaque pièce par `stretchProfileUVs`.
 */
function makeGalvaProfileTexture(): THREE.Texture {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  // Dégradé TRANSVERSAL (U = les 41 mm de la face) : les deux lèvres pliées du profilé
  // accrochent la lumière, le fond de la face reste plus mat.
  const grad = g.createLinearGradient(0, 0, S, 0);
  grad.addColorStop(0, '#e4e8ec');
  grad.addColorStop(0.18, '#bcc3ca');
  grad.addColorStop(0.5, '#a3abb3');
  grad.addColorStop(0.82, '#bcc3ca');
  grad.addColorStop(1, '#e4e8ec');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  // Rayures de laminage — trois filets clairs très peu contrastés (galva mate-brillant).
  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 1;
  for (const x of [S * 0.3, S * 0.5, S * 0.7]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, S);
    g.stroke();
  }
  // La fente oblongue, aux cotes réelles rapportées à la tuile.
  const sw = (PERF_SLOT_W_M / PROFILE_M) * S;
  const sh = (PERF_SLOT_L_M / PERF_PITCH_M) * S;
  const x0 = (S - sw) / 2;
  const y0 = (S - sh) / 2;
  const r = sw / 2;
  g.beginPath();
  g.moveTo(x0 + r, y0);
  g.arcTo(x0 + sw, y0, x0 + sw, y0 + sh, r);
  g.arcTo(x0 + sw, y0 + sh, x0, y0 + sh, r);
  g.arcTo(x0, y0 + sh, x0, y0, r);
  g.arcTo(x0, y0, x0 + sw, y0, r);
  g.closePath();
  g.fillStyle = '#2b3036'; // le trou : on voit l'ombre à l'intérieur du profilé
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = 'rgba(240,244,248,0.75)'; // tranche de tôle éclairée
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Étale la texture de perforations sur la LONGUEUR réelle d'un profilé, pour que le pas
 * de 30 mm reste physique quelle que soit la pièce (rail de 2,40 m ou montant de 0,77 m).
 * Les 24 sommets d'une `BoxGeometry` non segmentée sont ordonnés par face — +X, −X, +Y,
 * −Y, +Z, −Z — et chaque face mappe `u` sur son premier axe de plan et `v` sur le second :
 * (±X) → (z, y), (±Y) → (x, z), (±Z) → (x, y). Toutes nos pièces sont bâties LONGUES SUR
 * Y, donc les quatre faces LONGUES (±X, ±Z) portent `v` le long de la pièce : on y répète
 * la tuile `longueur / 30 mm` fois et on laisse `u` couvrir exactement la face. Les deux
 * faces de BOUT (±Y, 41 × 41 mm) restent en 0..1 — invisibles à l'échelle de la carte.
 */
function stretchProfileUVs(geo: THREE.BoxGeometry, lengthM: number) {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  if (!uv || uv.count < 24) return;
  const reps = Math.max(1, Math.round(lengthM / PERF_PITCH_M));
  for (const face of [0, 1, 4, 5]) {
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setY(i, uv.getY(i) * reps);
  }
  uv.needsUpdate = true;
}


// ————————————————————————————————————————————————————————————————————————
// ACAL87 — L'APERÇU DE TOITURE EST LU APRÈS UN RENDU RÉEL
//
// La carte est créée sans `preserveDrawingBuffer` : un `toDataURL` lancé juste
// après `triggerRepaint()` lit un tampon DÉJÀ présenté — un PNG entièrement
// transparent était téléversé comme aperçu (calepinage 3 : 379 626 pixels sur
// 379 626 à (0,0,0,0)). La lecture se fait dans le rappel `render` de MapLibre
// (même trame que le dessin), et une image dont 100 % des pixels sont
// transparents est REJETÉE (null) : l'appelant le dit au lieu d'envoyer du vide.
// ————————————————————————————————————————————————————————————————————————

/** Le strict nécessaire de MapLibre pour une capture après rendu. */
export interface CarteCapturable {
  once: (evenement: 'render', rappel: () => void) => unknown;
  triggerRepaint: () => void;
}

/** Le canvas lu : seulement ce que la capture emploie. */
export interface CanvasCapturable {
  toDataURL: (type?: string) => string;
}

/** Délai de garde (ms) si aucun événement `render` n'arrive (carte détachée). */
export const DELAI_GARDE_CAPTURE_MS = 2000;

/** Vrai si TOUS les pixels d'un tampon RGBA ont une opacité nulle (image vide). */
export function imageEntierementTransparente(rgba: ArrayLike<number> | null | undefined): boolean {
  if (!rgba || rgba.length < 4) return true;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] !== 0) return false;
  }
  return true;
}

/** Lit les pixels RGBA d'un canvas WebGL via une copie 2D (même trame) — null si impossible. */
export function lireRgbaCanvas(canvas: CanvasCapturable): Uint8ClampedArray | null {
  try {
    const source = canvas as unknown as HTMLCanvasElement;
    const largeur = source.width;
    const hauteur = source.height;
    if (!largeur || !hauteur || typeof document === 'undefined') return null;
    const copie = document.createElement('canvas');
    copie.width = largeur;
    copie.height = hauteur;
    const g = copie.getContext('2d');
    if (!g) return null;
    g.drawImage(source, 0, 0);
    return g.getImageData(0, 0, largeur, hauteur).data;
  } catch {
    return null;
  }
}

/**
 * ACAL87 — demande un rendu puis lit le canvas DANS le rappel `render` (jamais avant) ;
 * une image entièrement transparente rend `null`. Une seule lecture (le délai de garde
 * ne relit pas après le rendu). Jamais d'exception : tout échec rend `null`.
 */
export function capturerApresRendu(
  map: CarteCapturable,
  canvas: CanvasCapturable,
  lireRgba: (c: CanvasCapturable) => ArrayLike<number> | null,
  delaiGardeMs: number = DELAI_GARDE_CAPTURE_MS,
): Promise<string | null> {
  return new Promise((resolve) => {
    let lu = false;
    let garde: ReturnType<typeof setTimeout> | null = null;
    const lire = () => {
      if (lu) return;
      lu = true;
      if (garde !== null) clearTimeout(garde);
      try {
        const pixels = lireRgba(canvas);
        // Pixels illisibles (contexte 2D absent) : on ne PROUVE pas le vide, on ne
        // rejette donc pas — seul un tampon lu et entièrement transparent est rejeté.
        if (pixels && imageEntierementTransparente(pixels)) {
          resolve(null);
          return;
        }
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    try {
      map.once('render', lire);
      map.triggerRepaint();
    } catch {
      lu = true;
      resolve(null);
      return;
    }
    garde = setTimeout(lire, delaiGardeMs);
  });
}

// ————————————————————————————————————————————————————————————————————————
// CAL180 — RENDU HORS ÉCRAN HAUTE RÉSOLUTION
//
// L'affiche client est postée par le navigateur à la RÉSOLUTION D'ÉCRAN
// (`snapshot()` lit le canvas partagé avec MapLibre) : aucune sortie haute
// définition n'existait. `renderOffscreen(scale)` rend la SCÈNE dans une cible
// HORS ÉCRAN à 2× ou 3× et renvoie un blob PNG — côté navigateur, sans second
// magasin d'images et sans toucher l'affiche existante.
//
// PLAFOND DE TAILLE : un contexte WebGL refuse une cible au-delà de sa taille
// maximale de tampon ; `HD_MAX_SIDE_PX` borne chaque côté et le facteur est
// RABAISSÉ en conséquence (jamais une cible qu'on ne sait pas rendre). Le
// facteur effectif est renvoyé avec l'image : l'appelant sait ce qu'il a obtenu
// au lieu de le supposer.
// ————————————————————————————————————————————————————————————————————————

/** Plafond assumé par côté (px) pour la cible hors écran. */
export const HD_MAX_SIDE_PX = 8192;

/** Facteurs d'agrandissement proposés par l'atelier. */
export const HD_SCALES = [2, 3] as const;
export type HdScale = (typeof HD_SCALES)[number];

/**
 * Dimensions de la cible hors écran pour un canvas `w × h` agrandi `scale` fois,
 * RABAISSÉES si un côté dépassait le plafond. `null` si le canvas n'a pas de
 * surface (rien à rendre) — jamais une taille inventée.
 */
export function hdTargetSize(
  w: number,
  h: number,
  scale: number,
): { width: number; height: number; scale: number } | null {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const maxScale = Math.min(scale, HD_MAX_SIDE_PX / w, HD_MAX_SIDE_PX / h);
  const eff = Math.max(1, maxScale);
  return { width: Math.max(1, Math.round(w * eff)), height: Math.max(1, Math.round(h * eff)), scale: eff };
}


// ————————————————————————————————————————————————————————————————————————
// CAL126 — TEINTER LES MODULES PAR CHAÎNE / PAR MPPT
//
// La coloration PAR MODULE existe déjà dans la scène (`setSolarAccessHeatmap` et le
// buffer `instanceColor` de l'InstancedMesh des panneaux) : ce qui manquait, c'était
// une source ÉLECTRIQUE pour l'alimenter. Elle arrive telle quelle du serveur :
// `electrique.affectation` (contrat `calepinage_resultat.json`, CAL125) donne, module
// par module, sa chaîne ET son entrée MPPT.
//
// RÈGLE ABSOLUE : les couleurs viennent EXCLUSIVEMENT de cette table. Rien n'est
// recalculé ici — un écran qui re-partitionnerait produirait une AUTRE partition que
// celle qui a été dimensionnée. Un module non affecté (`chaine: null`) est GRIS et il
// est COMPTÉ dans la légende : il ne disparaît pas.
//
// AUCUN nouveau mécanisme de rendu n'est introduit : la scène reçoit une fonction
// cellIndex → couleur, exactement comme la carte d'accès solaire, et écrit dans le
// MÊME buffer.
// ————————————————————————————————————————————————————————————————————————

/** Une ligne de `electrique.affectation`, telle que le serveur l'envoie. */
export interface AffectationRow {
  module: string;
  pan?: string | null;
  chaine: number | null; chaine_affichee?: number | null; // D-ACAL-315 : identifiant ; numéro affiché servi
  onduleur?: number | null;
  mppt: number | null;
  /** ACAL286 — la teinte SERVIE de la ligne (`rgb(r, g, b)`), une par mode : le serveur
   *  (ACAL285) est la seule source des couleurs, l'écran n'en invente aucune. */
  couleur_chaine?: string | null;
  couleur_mppt?: string | null;
}

export type AffectationMode = 'chaine' | 'mppt';

/** Couleur RVB 0–1, la forme que le buffer `instanceColor` attend déjà. */
export interface Rgb01 {
  r: number;
  g: number;
  b: number;
}

/** ACAL1503 — la forme fermée d'un contour (mètres), `null` sous 3 sommets : `THREE.Shape.closePath` lit
 *  `curves[0]` et plantait (« reading 'getPoint' ») quand les retraits par arête vidaient l'anneau posable. */
export function formeDuContour(ring: readonly (readonly [number, number])[]): THREE.Shape | null {
  if (ring.length < 3) return null;
  const shape = new THREE.Shape();
  ring.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  return shape;
}

// ── ACAL1839 (suite) — fenêtres et porte DESSINÉES sur les murs réels de la maison montrée au client ──
// Décor, jamais une donnée : aucune ouverture ne porte un chiffre du client. Nombre et place sont DÉDUITS de la longueur de
// chaque mur de l'emprise ; rien n'est posé sur un mur trop court, et chaque ouverture tient dans sa tranche de mur.
export const OUVERTURES = {
  /** Retrait de chaque ouverture par rapport aux angles du mur (m). */
  margeCoinM: 0.6,
  /** Une fenêtre par tranche de cette longueur de mur utile (m) ; une tranche au moins si le mur porte une fenêtre. */
  trancheM: 3.0,
  fenetreLargeurM: 1.1,
  fenetreHauteurMaxM: 1.2,
  porteLargeurM: 0.95,
  porteHauteurMaxM: 2.1,
  /** Mur plus court que cela (m) : aucune porte (il faut une tranche entière autour d'elle). */
  murPorteMinM: 3.0,
  /** Mur plus bas que cela (m) : aucune ouverture (une porte n'y tiendrait pas). */
  hauteurMurMinM: 2.0,
  /** La porte est sur un mur dont la normale sortante est à moins de cet angle du côté d'où l'on regarde (°). */
  demiAngleVisibleDeg: 75,
} as const;

export interface Ouverture {
  type: 'fenetre' | 'porte';
  /** Indice du mur : l'arête `ring[mur] → ring[mur + 1]`. */
  mur: number;
  /** Position du centre le long du mur, depuis son premier sommet (m). */
  centreM: number;
  largeurM: number;
  zBasM: number;
  hauteurM: number;
}

/** Le contour sans son sommet de fermeture répété. */
function contourOuvert(ring: readonly (readonly [number, number])[]): readonly (readonly [number, number])[] {
  const n = ring.length;
  return n > 1 && ring[0][0] === ring[n - 1][0] && ring[0][1] === ring[n - 1][1] ? ring.slice(0, -1) : ring;
}

/** Normale sortante unitaire (est, nord) de l'arête a → b ; `sens` > 0 : contour tourné à l'envers de l'horloge. */
function normaleSortante(a: readonly [number, number], b: readonly [number, number], sens: number): [number, number] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [dx, dy] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  return sens >= 0 ? [dy, -dx] : [-dy, dx];
}

const aireSignee = (pts: readonly (readonly [number, number])[]): number =>
  pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0);

/** Fenêtres et porte d'une emprise (mètres, ENU). PURE. `azimutVueDeg` : direction (azimut) d'où l'on regarde la maison ;
 *  la porte va sur le plus long mur tourné vers elle, sinon sur le plus long mur ; `null` : le plus long mur. */
export function ouverturesDesMurs(ring: readonly (readonly [number, number])[], hauteurMurM: number, azimutVueDeg: number | null = null): Ouverture[] {
  const O = OUVERTURES;
  const pts = contourOuvert(ring);
  if (pts.length < 3 || !(hauteurMurM >= O.hauteurMurMinM)) return [];
  const sens = aireSignee(pts);
  const murs = pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const longueur = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nE, nN] = normaleSortante(a, b, sens);
    const ecart = azimutVueDeg == null ? 0 : Math.abs((((Math.atan2(nE, nN) / DEG2RAD - azimutVueDeg) % 360) + 540) % 360 - 180);
    return { i, longueur, utile: longueur - 2 * O.margeCoinM, visible: ecart <= O.demiAngleVisibleDeg };
  });
  const plusLong = (liste: typeof murs) => liste.reduce<(typeof murs)[number] | null>((p, m) => (!p || m.longueur > p.longueur ? m : p), null);
  const assezLongs = murs.filter((m) => m.longueur >= O.murPorteMinM);
  const porteuse = plusLong(assezLongs.filter((m) => m.visible)) ?? plusLong(assezLongs);
  const sortie: Ouverture[] = [];
  for (const m of murs) {
    if (m.utile < O.fenetreLargeurM) continue; // mur trop court : rien
    const n = Math.max(1, Math.floor(m.utile / O.trancheM));
    const tranche = m.utile / n;
    for (let j = 0; j < n; j++) {
      const centreM = O.margeCoinM + (j + 0.5) * tranche;
      if (porteuse?.i === m.i && j === Math.floor(n / 2)) {
        sortie.push({ type: 'porte', mur: m.i, centreM, largeurM: O.porteLargeurM, zBasM: 0, hauteurM: Math.min(O.porteHauteurMaxM, 0.8 * hauteurMurM) });
      } else {
        sortie.push({ type: 'fenetre', mur: m.i, centreM, largeurM: O.fenetreLargeurM, zBasM: 0.34 * hauteurMurM, hauteurM: Math.min(O.fenetreHauteurMaxM, 0.36 * hauteurMurM) });
      }
    }
  }
  return sortie;
}

const CADRE_OUVERTURE_M = 0.07;
const SAILLIE_OUVERTURE_M = 0.015;
/** Indices de groupe de la géométrie des ouvertures : verre des fenêtres, vantail de la porte, cadre clair. */
export const GROUPE_OUVERTURES = { verre: 0, porte: 1, cadre: 2 } as const;

/** La géométrie des ouvertures sur les murs de `ring` : rectangles posés à quelques centimètres du mur, UN maillage à trois
 *  groupes (verre, porte, cadre). `null` sans ouverture. Pas de texture. */
export function geometrieOuvertures(ring: readonly (readonly [number, number])[], ouvertures: readonly Ouverture[]): THREE.BufferGeometry | null {
  const pts = contourOuvert(ring);
  if (ouvertures.length === 0 || pts.length < 3) return null;
  const sens = aireSignee(pts);
  const parGroupe: number[][] = [[], [], []];
  const rect = (g: number, a: readonly [number, number], t: readonly [number, number], n: readonly [number, number], c0: number, c1: number, z0: number, z1: number, saillie: number) => {
    const p = (c: number, z: number) => [a[0] + t[0] * c + n[0] * saillie, a[1] + t[1] * c + n[1] * saillie, z];
    parGroupe[g].push(...p(c0, z0), ...p(c1, z0), ...p(c1, z1), ...p(c0, z0), ...p(c1, z1), ...p(c0, z1));
  };
  for (const o of ouvertures) {
    const a = pts[o.mur];
    const b = pts[(o.mur + 1) % pts.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!a || !b || L === 0) continue;
    const t: [number, number] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const n = normaleSortante(a, b, sens);
    const [c0, c1, z0, z1] = [o.centreM - o.largeurM / 2, o.centreM + o.largeurM / 2, o.zBasM, o.zBasM + o.hauteurM];
    const cadre = CADRE_OUVERTURE_M;
    rect(GROUPE_OUVERTURES.cadre, a, t, n, c0 - cadre, c1 + cadre, Math.max(0, z0 - (o.type === 'porte' ? 0 : cadre)), z1 + cadre, SAILLIE_OUVERTURE_M);
    rect(o.type === 'porte' ? GROUPE_OUVERTURES.porte : GROUPE_OUVERTURES.verre, a, t, n, c0, c1, z0, z1, 2 * SAILLIE_OUVERTURE_M);
  }
  const positions = parGroupe.flat();
  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  let debut = 0;
  parGroupe.forEach((g, i) => { geo.addGroup(debut, g.length / 3, i); debut += g.length / 3; });
  geo.computeVertexNormals();
  return geo;
}

/** Les trois matériaux du décor des ouvertures (verre, porte, cadre) : couleurs de la maquette, lueur propre comme les murs
 *  (restent lisibles à l'ombre). Matériaux PARTAGÉS : créés une fois par scène, jamais libérés avec une zone. */
export function materiauxOuvertures(): THREE.MeshStandardMaterial[] {
  const faire = (color: number, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({
    color, roughness, metalness, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...eclatPresentation(color),
  });
  return [faire(0x9fc4e6, 0.25, 0.1), faire(0x8a5a3e, 0.7), faire(0xf8f3ea, 0.8)];
}

/** ACAL1984 — le verre d'un panneau. La couche MapLibre rend avec une caméra Three.js IDENTITÉ (hors atelier ERP,
 *  `oeilCamera.ts`) : le shader place l'œil sous le toit, la vue du verre est rasante et le Fresnel du vernis (`clearcoat`)
 *  vaut 1 — il éteint toute couleur de base, teinte comprise. L'atelier ERP (`erp`) pose un verre SANS vernis ; le site
 *  public garde le sien, rendu inchangé. Seul matériau physique de la scène (garde W71). */
export function materiauVerre(map: THREE.Texture | null, erp: boolean): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ map, color: 0xffffff, metalness: erp ? 0 : 0.1, roughness: 0.22, clearcoat: erp ? 0 : 1, clearcoatRoughness: 0.08, specularIntensity: erp ? 0 : 1 }); // F28-5
}

/** ACAL1408 — `instanceColor` MULTIPLIE la texture du panneau, quasi noire (≈ 0,05, `panelTexture.ts`) : une teinte
 *  0–1 brute y restait noire (carte d'accès et chaînes invisibles). Même gain que le surlignage (PV31). */
export const GAIN_TEINTE_PANNEAU = 14;

/** ACAL1515 — sRGB (couleur de la légende, couleur servie) → linéaire (IEC 61966-2-1), l'espace où Three.js lit
 *  `instanceColor` avant de réencoder la sortie en sRGB. */
export function srgbVersLineaire(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** ACAL1408 — écrit la teinte GAINÉE de chaque instance (`idxMap[i]` = sa cellule) ; `colorFor` null, ou une cellule
 *  qui rend `null`, ⇒ 1,1,1 (teinte d'origine). Seule écriture des teintes « par module » (accès solaire, chaînes).
 *  ACAL1515 — `colorFor` rend des couleurs sRGB (légende, couleurs servies) : écrites brutes, la sortie sRGB les
 *  éclaircissait (teinte crème, valeurs voisines confondues). Elles sont converties en linéaire avant le gain. */
export function ecrireTeintesPanneaux(
  col: { setXYZ(i: number, x: number, y: number, z: number): unknown; needsUpdate: boolean },
  idxMap: readonly number[],
  colorFor: ((cellIndex: number) => Rgb01 | null) | null,
  lineariser = false,
): void {
  const g = GAIN_TEINTE_PANNEAU;
  // ACAL1515 — conversion réservée à l'atelier (`lineariser`) ; la page du client (lecture seule) garde sa teinte d'avant.
  const f = lineariser ? srgbVersLineaire : (v: number) => v;
  for (let i = 0; i < idxMap.length; i++) {
    const c = colorFor ? colorFor(idxMap[i]) : null;
    if (c) col.setXYZ(i, f(c.r) * g, f(c.g) * g, f(c.b) * g);
    else col.setXYZ(i, 1, 1, 1);
  }
  col.needsUpdate = true;
}

/** ACAL1828 — voile de nuit de la maquette `ToitSombre.dc.html` (l. 77 : `#0a0f2a` à 34 % sur toute la scène, toit
 *  compris) ; `#0a0f2a` est le jeton `--cal-papier` sombre (49-jetons-v2.css), déjà servi à la carte par
 *  `FOND_SANS_IMAGERIE_SOMBRE`. */
export const OPACITE_VOILE_NUIT = 0.34;

/** ACAL1828 — teinte sRGB (0xRRGGBB) d'une dalle d'atelier selon le thème : en clair la teinte de base, inchangée ; en
 *  sombre la même sous le voile de nuit (mélange sRGB, comme la maquette). Aucune conversion ici : l'appelant pose la
 *  valeur par `Color.setHex`, que Three convertit sRGB → linéaire une seule fois (même règle qu'ACAL1515). */
export function teinteDalleSelonTheme(base: number, sombre: boolean): number {
  if (!sombre) return base;
  const voile = Number.parseInt(FOND_SANS_IMAGERIE_SOMBRE.slice(1), 16);
  // En centièmes entiers : (1 - 0.34) flottant donne 125.4999… au lieu de 125.5 (arrondi faux d'une unité).
  const pct = Math.round(OPACITE_VOILE_NUIT * 100);
  const canal = (d: number) => Math.round((((base >> d) & 255) * (100 - pct) + ((voile >> d) & 255) * pct) / 100);
  return (canal(16) << 16) | (canal(8) << 8) | canal(0);
}

/** ACAL1828 — les dalles d'atelier montées (matériau → teinte de base) : posées selon le thème à la construction,
 *  repeintes à la bascule de thème sans reconstruire la scène. Une dalle couverte par la photo du toit en sort. */
export function creerTeintesDalle() {
  const dalles = new Map<THREE.MeshStandardMaterial, number>();
  return {
    poser(mat: THREE.MeshStandardMaterial, base: number, sombre: boolean) {
      dalles.set(mat, base);
      mat.color.setHex(teinteDalleSelonTheme(base, sombre));
    },
    oublier(mat: THREE.MeshStandardMaterial) { dalles.delete(mat); },
    repeindre(sombre: boolean) { for (const [mat, base] of dalles) mat.color.setHex(teinteDalleSelonTheme(base, sombre)); },
    vider() { dalles.clear(); },
  };
}
export type TeintesDalle = ReturnType<typeof creerTeintesDalle>;

/** ACAL1828 — thème sombre de l'atelier = `dark` sur `<html>` (comme `mapDraw.ts::themeSombre`). */
export function racineSombre(racine: Element | null | undefined): boolean {
  return racine?.classList?.contains('dark') === true;
}

/** ACAL1828 — la bascule de thème (`class` de `<html>`) repeint les dalles puis la carte ; rend de quoi débrancher.
 *  Sans racine ni MutationObserver (hors navigateur) : rien n'est branché. */
export function suivreThemeDalles(racine: Element | null | undefined, teintes: TeintesDalle, apres: () => void): () => void {
  const Observateur = racine?.ownerDocument?.defaultView?.MutationObserver;
  if (!racine || !Observateur) return () => {};
  const obs = new Observateur(() => {
    teintes.repeindre(racineSombre(racine));
    apres();
  });
  obs.observe(racine, { attributes: true, attributeFilter: ['class'] });
  return () => obs.disconnect();
}

/**
 * ACAL286 — `rgb(r, g, b)` (0–255, la forme SERVIE par le serveur) → couleur 0–1 du buffer
 * `instanceColor`. Une valeur absente ou illisible rend `null` : le module reste gris.
 */
export function lireCouleurServie(texte: unknown): Rgb01 | null {
  if (typeof texte !== 'string') return null;
  const m = /^\s*rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)\s*$/i.exec(texte);
  if (!m) return null;
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (r > 255 || g > 255 || b > 255) return null;
  return { r: r / 255, g: g / 255, b: b / 255 };
}

/** GRIS des modules NON affectés — jamais une couleur de groupe, jamais l'invisible. */
export const AFFECTATION_UNASSIGNED: Rgb01 = { r: 0.55, g: 0.56, b: 0.58 };

export { affectationGroupKey, affectationGroupLabel, identifiantsModulesParCellule } from './libellesAffectation'; // ACAL729 — extraits

export interface AffectationLegendEntry {
  key: string | null;
  label: string;
  color: Rgb01;
  count: number;
}

export interface AffectationColoring {
  /** Couleur de CHAQUE module nommé par la table (non affecté inclus : gris). */
  colorByModule: Map<string, Rgb01>;
  /** ACAL729 — libellé (« chaîne 2 ») des seuls modules AFFECTÉS. */
  labelByModule: Map<string, string>;
  /** Légende, groupes dans l'ordre de PREMIÈRE apparition, « Non affecté » en dernier. */
  legend: AffectationLegendEntry[];
}

/**
 * Construit la coloration à partir de la SEULE table d'affectation. Table vide ⇒ aucune
 * couleur et aucune légende (rien à teinter, comportement d'avant CAL126).
 */
export function buildAffectationColoring(
  rows: readonly AffectationRow[] | null | undefined,
  mode: AffectationMode,
): AffectationColoring {
  const colorByModule = new Map<string, Rgb01>();
  const labelByModule = new Map<string, string>(); // ACAL729
  const order: (string | null)[] = [];
  const parKey = new Map<string | null, AffectationLegendEntry>();
  for (const row of rows ?? []) {
    if (!row || typeof row.module !== 'string') continue;
    const key = affectationGroupKey(row, mode);
    let entry = parKey.get(key);
    if (!entry) {
      // ACAL286 — la couleur du groupe est celle de sa PREMIÈRE ligne servie (même valeur sur
      // toutes les lignes d'un groupe) ; sans couleur servie, le module reste gris.
      const servie = key == null ? null : lireCouleurServie(mode === 'chaine' ? row.couleur_chaine : row.couleur_mppt);
      const color = servie ?? AFFECTATION_UNASSIGNED;
      entry = { key, label: affectationGroupLabel(row, mode), color, count: 0 };
      parKey.set(key, entry);
      order.push(key);
    }
    entry.count += 1;
    colorByModule.set(row.module, entry.color);
    const libelle = libelleModuleAffecte(row, mode); // ACAL729
    if (libelle) labelByModule.set(row.module, libelle);
  }
  const legend = order
    .map((k) => parKey.get(k)!)
    .sort((a, b) => (a.key === null ? 1 : 0) - (b.key === null ? 1 : 0));
  return { colorByModule, labelByModule, legend };
}

/**
 * Fonction cellIndex → couleur, prête pour le canal `instanceColor` de la scène.
 * `moduleIdByCell` est fourni par l'appelant (il détient à la fois le document et le
 * résultat) : la scène ne devine JAMAIS quel module est quelle instance. Une cellule
 * dont le module est absent de la table est GRISE, comme un module non affecté.
 * Table vide ⇒ `null` : la coloration est simplement éteinte.
 */
export function affectationColorFn(
  coloring: AffectationColoring,
  moduleIdByCell: readonly (string | null | undefined)[],
): ((cellIndex: number) => Rgb01) | null {
  if (coloring.colorByModule.size === 0) return null;
  return (cellIndex: number) => {
    const id = moduleIdByCell[cellIndex];
    const c = id == null ? undefined : coloring.colorByModule.get(id);
    return c ?? AFFECTATION_UNASSIGNED;
  };
}

/** ACAL286 — la fonction cellule → couleur de la table SERVIE pour le pan actif (ou `null`). */
export function couleurParAffectation(
  coloring: AffectationColoring | null | undefined,
  cellules: readonly number[],
  libelle: string,
): ((cellIndex: number) => Rgb01) | null {
  if (!coloring) return null;
  return affectationColorFn(coloring, identifiantsModulesParCellule(cellules, libelle));
}

/** ACAL1516 — la clé de pan des modules servis (`'<zone.id>#<n>'`, `production.py::cle_de_pan`, ACAL265) : l'ID du
 *  pan, jamais son libellé — « Zone 1#3 » ne retrouvait aucune ligne « z1#3 », tous les modules restaient gris. */
export function clePanAffectation(aire: { id?: string | null } | null | undefined, activeAreaId?: string | null): string {
  return String(aire?.id || activeAreaId || '');
}


// ————————————————————————————————————————————————————————————————————————
// CAL104 — VUE 2D PLAN ORTHOGRAPHIQUE
//
// La scène est exclusivement une vue 3D sur carte : aucune projection PLAN cotée,
// orientée nord, imprimable. `projectPlanView` produit cette projection — PURE
// (aucun Three, aucun DOM) : un contour lng/lat et des rectangles de modules
// entrent, des coordonnées écran ORTHOGRAPHIQUES sortent, avec l'échelle qui a
// servi et les cotes mesurées.
//
// ORTHOGRAPHIQUE veut dire : pas de perspective, pas d'inclinaison. Les mètres
// est-ouest et nord-sud sont projetés à la MÊME échelle, donc une longueur lue sur
// le plan est la longueur réelle. NORD EN HAUT : l'axe Y écran descend quand la
// latitude monte, la convention d'un plan imprimé.
//
// IDENTITÉ AVEC LA 3D : cette fonction ne compte rien et ne pave rien — elle
// PROJETTE ce que la 3D a déjà posé. Le compte de modules de la vue 2D est donc
// celui de la 3D par construction : c'est la MÊME liste de rectangles.
// ————————————————————————————————————————————————————————————————————————

export interface PlanViewOptions {
  /** Zone de dessin (px). */
  widthPx: number;
  heightPx: number;
  /** Marge intérieure (px) — laisse la place aux cotes. */
  marginPx?: number;
}

export interface PlanViewCote {
  /** Longueur RÉELLE mesurée (m) — jamais arrondie ici. */
  lengthM: number;
  /** Segment en coordonnées écran. */
  from: [number, number];
  to: [number, number];
}

export interface PlanView {
  /** Contour projeté, dans l'ordre d'entrée. */
  outline: Array<[number, number]>;
  /** Modules projetés, dans l'ordre d'entrée — MÊME nombre qu'en 3D. */
  panels: Array<Array<[number, number]>>;
  /** Échelle appliquée (px par mètre), la MÊME sur les deux axes. */
  pxPerM: number;
  /** Envergures réelles de l'emprise (m). */
  spanEastWestM: number;
  spanNorthSouthM: number;
  /** Cotes de chaque côté du contour, mesurées sur la géométrie réelle. */
  cotes: PlanViewCote[];
  /** Compte de modules — celui de la 3D, recopié, jamais recalculé. */
  panelCount: number;
}


/**
 * Projette un contour et ses modules en vue PLAN orthographique, nord en haut,
 * ajustée à la zone de dessin. `null` si le contour n'a pas au moins 3 sommets ou
 * si la zone de dessin n'a pas de surface : rien à dessiner, jamais un plan inventé.
 */
export function projectPlanView(
  outline: readonly LngLat[] | null | undefined,
  panels: readonly PlanQuad[] | null | undefined,
  opts: PlanViewOptions,
): PlanView | null {
  const ring = outline ?? [];
  if (ring.length < 3) return null;
  const w = opts.widthPx;
  const h = opts.heightPx;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  const margin = Math.max(0, Math.min(Math.min(w, h) / 2 - 1, opts.marginPx ?? 24));

  // Repère métrique local (ENU), origine = premier sommet : est/nord en mètres.
  const lat0 = ring[0][1];
  const lng0 = ring[0][0];
  const cosLat = Math.max(1e-6, Math.cos(lat0 * PLAN_DEG2RAD));
  const toEN = (v: LngLat): [number, number] => [
    (v[0] - lng0) * PLAN_DEG2M * cosLat,
    (v[1] - lat0) * PLAN_DEG2M,
  ];

  const ringEN = ring.map(toEN);
  const panelsEN = (panels ?? []).map((q) => q.map(toEN));
  const all = [...ringEN, ...panelsEN.flat()];
  let minE = Infinity;
  let maxE = -Infinity;
  let minN = Infinity;
  let maxN = -Infinity;
  for (const [e, n] of all) {
    if (e < minE) minE = e;
    if (e > maxE) maxE = e;
    if (n < minN) minN = n;
    if (n > maxN) maxN = n;
  }
  const spanE = Math.max(1e-6, maxE - minE);
  const spanN = Math.max(1e-6, maxN - minN);
  // MÊME échelle sur les deux axes : c'est ce qui rend une cote lisible à la règle.
  const pxPerM = Math.min((w - 2 * margin) / spanE, (h - 2 * margin) / spanN);
  const offX = (w - spanE * pxPerM) / 2;
  const offY = (h - spanN * pxPerM) / 2;
  // NORD EN HAUT : la latitude croît vers le HAUT de l'écran, donc y décroît.
  const toPx = ([e, n]: [number, number]): [number, number] => [
    offX + (e - minE) * pxPerM,
    offY + (maxN - n) * pxPerM,
  ];

  const outlinePx = ringEN.map(toPx);
  const cotes: PlanViewCote[] = ringEN.map((a, i) => {
    const b = ringEN[(i + 1) % ringEN.length];
    return {
      lengthM: Math.hypot(b[0] - a[0], b[1] - a[1]),
      from: toPx(a),
      to: toPx(b),
    };
  });

  return {
    outline: outlinePx,
    panels: panelsEN.map((q) => q.map(toPx)),
    pxPerM,
    spanEastWestM: spanE,
    spanNorthSouthM: spanN,
    cotes,
    panelCount: panelsEN.length,
  };
}


export function createScene3d(ctx: Ctx, deps: Scene3dDeps): Scene3d {
  const { map, lowEnd, shadowSize } = deps;
  // Absent (ERP) → false : toutes les branches gardées ci-dessous sont inertes.
  const readOnly = deps.readOnly === true;
  const poignees3d = creerPoignees3d(map), dalleVivante = creerDalleVivante(ctx, map); // ACAL1185 — poignées des coins au haut des murs ; la dalle du pan actif suit le glissé d'un coin
  const opts = ctx.opts;
  const atelierErp = opts?.productionAtelier !== undefined; // ACAL1984 — `productionAtelier` : ERP seul (types.ts) ; site public : rendu inchangé
  const fmt1 = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const dimsLabel = (o: Obstacle) => `${fmt1(o.lengthM)} × ${fmt1(o.widthM)} m`;
  const liberation = creerLiberationDifferee(disposeObject); // ACAL1347 — matériaux purgés libérés APRÈS le rendu suivant (programmes GPU repris, pas recompilés)
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let sceneRoot: THREE.Group | null = null;
  let threeCamera: THREE.Camera | null = null;
  let sun: THREE.DirectionalLight | null = null;
  let modelMatrix: THREE.Matrix4 | null = null;
  let cadreSoleil: CadreSoleil | null = null; // lot 8 — où viser le soleil, posé par le dernier rendu complet
  const panelTex = makeCanadianPanelTexture();
  // ACAL433 — une texture de verre par rapport de panneau (arrondi 0,01), partagée ; lowEnd : l'unique d'avant.
  const panelTexParRapport = new Map<number, THREE.Texture>();
  const panelTexParJeu = new Map<string, THREE.Texture>(); // ACAL1839 — verre « présentation », par rapport
  const panelTexOf = (rapport: number, jeu: JeuPanneau = 'atelier'): THREE.Texture => {
    const k = Math.round(rapport * 100) / 100;
    if (jeu === 'presentation') {
      const cle = String(lowEnd || !(k > 0) ? 1.83 : k);
      let t = panelTexParJeu.get(cle);
      if (!t) panelTexParJeu.set(cle, (t = makeCanadianPanelTexture(Number(cle), jeu)));
      return t;
    }
    if (lowEnd || !(k > 0) || k === 1.83) return panelTex;
    let t = panelTexParRapport.get(k);
    if (!t) panelTexParRapport.set(k, (t = makeCanadianPanelTexture(k)));
    return t;
  };
  /** ACAL1839 — le jeu de matériaux de la scène : « presentation » quand la carte est montrée au client. */
  const jeuScene = (): JeuPanneau => jeuDeLaScene(opts, atelierErp && enPresentation(map)); // lot 8 : aussi le lien de confiance
  // Texture du profilé galvanisé PERFORÉ, PARTAGÉE par toutes les pièces de structure et
  // bakée une seule fois (patron W71 : jamais dans le chemin de rendu). En mode bas de
  // gamme on ne la fabrique PAS — le profilé garde une couleur galva unie : zéro canvas,
  // zéro upload GPU, zéro échantillonnage supplémentaire.
  const galvaTex: THREE.Texture | null = lowEnd ? null : makeGalvaProfileTexture();
  // Change B : photo satellite posée sur la face supérieure du toit. Texture mise en
  // cache par bbox (chargée UNE fois par tracé) ; matériau du deck courant suivi pour
  // l'appliquer dès l'arrivée de l'image. Repli silencieux (deck gris) si pas de token
  // Mapbox ou échec de chargement.
  let roofTex: THREE.Texture | null = null;
  let roofTexKey = '';
  let deckMaterial: THREE.MeshStandardMaterial | null = null;
  // ACAL1828 — dalles d'atelier (sans photo) à la teinte du thème, repeintes à la bascule.
  const teintesDalle = creerTeintesDalle();
  const racineTheme = (): Element | null => (typeof document !== 'undefined' ? document.documentElement ?? null : null);
  let debrancherTheme: () => void = () => {};
  const relancePhoto = creerRelancePhoto(); // lot 8 — une photo refusée est redemandée quelques fois, jamais à chaque rendu
  // W107 — lift de faîtière commune par zone (id → mètres), recalculé à chaque renderScene
  // dans la frame ENU de la zone active. Vide / 0 → rendu inchangé (pans isolés, toit plat).
  let ridgeLifts = new Map<string, number>();
  // CALX219 câblage — la couche électrique du lot 4. Elle est CONSTRUITE ailleurs
  // (`electrique3d.ts`) : ici on ne garde que sa référence pour la rattacher après chaque
  // reconstruction de scène. Jamais disposée ici (voir `disposeScene`).
  let groupeElectrique: THREE.Object3D | null = null;
  // CALX101 — retraits de rive RÉGLÉS (CAL76), lus à la demande. Absent → aucun acrotère.
  const parapetReglM = (): number => {
    const s = deps.setbacksOf?.();
    return typeof s?.parapetM === 'number' && Number.isFinite(s.parapetM) ? s.parapetM : 0;
  };
  function attacherCoucheElectrique() {
    (groupeElectrique?.userData.siOrigineChange as (() => void) | undefined)?.(); // ACAL1944 — dessinée à l'origine de la scène
    if (groupeElectrique && atelierErp) { // ACAL1839 — au client, aucun organe d'édition (onduleur, tracés) ; rendue à la sortie
      const client = jeuScene() === 'presentation' || !montreALEtape(map, 'electrique'); // suites v2 — l'onduleur est celui de la maquette Électrique
      if (client && groupeElectrique.visible) { groupeElectrique.visible = false; groupeElectrique.userData.tuAuClient = true; }
      else if (!client && groupeElectrique.userData.tuAuClient) { groupeElectrique.visible = calqueElectriqueVisible(groupeElectrique); groupeElectrique.userData.tuAuClient = false; } // T4-X7-015 — la case décochée reste décochée
    }
    if (groupeElectrique && sceneRoot && groupeElectrique.parent !== sceneRoot) sceneRoot.add(groupeElectrique);
  }

  const compose = makeCompose();

  /**
   * PV62 — comme `compose`, plus deux réglages LOCAUX (appliqués APRÈS l'orientation du
   * panneau, donc dans son propre repère) : `spinZ` = rotation autour de sa NORMALE (une
   * pose tournée de 90° = le même module en paysage au lieu de portrait) et une ÉCHELLE
   * locale (longueur de rail / de montant adaptée à cette pose). Sans ces réglages
   * (spinZ = 0, échelles = 1) le résultat est EXACTEMENT `compose` — les pavages
   * uniformes ne passent d'ailleurs jamais par ici.
   */
  const composeLocal = (
    px: number,
    py: number,
    pz: number,
    rotZ: number,
    rotX: number,
    spinZ: number,
    sx = 1,
    sy = 1,
    sz = 1,
  ): THREE.Matrix4 => {
    const m = compose(px, py, pz, rotZ, rotX);
    if (spinZ !== 0) m.multiply(new THREE.Matrix4().makeRotationZ(spinZ));
    if (sx !== 1 || sy !== 1 || sz !== 1) m.multiply(new THREE.Matrix4().makeScale(sx, sy, sz));
    return m;
  };

  // W71 — CACHE des matériaux + géométries STATIQUES du système panneau (verre/cadre/
  // dos/boîtier + profilé galvanisé perforé/platine/bordure béton de la structure, et la
  // TEXTURE de perforations). Avant le split ils étaient ré-alloués DANS buildZoneMeshes
  // à CHAQUE rendu (glissé du curseur d'inclinaison, déplacement d'obstacle, édition de
  // disposition) → chaque MeshPhysicalMaterial (verre, clearcoat) reprovoquait une
  // recompilation de shader. On les fabrique UNE fois ici (variantes active + `dim`,
  // distinctes car `dim` mute couleur/opacité en place) et on les réutilise tel quel.
  // disposeScene ne touche QUE les meshes par zone ; ce cache n'est libéré qu'à
  // onRemove (disposeSharedCache). Les matériaux bâtiment/dalle restent par rendu (la
  // dalle porte la photo satellite, et leur géométrie varie de toute façon par zone).
  // Les géométries panneau/rail/montant/traverse dépendent de grid (alongRow/slope/rise/
  // empreinte au sol) → restent par rendu ; seules les BoxGeometry à arêtes CONSTANTES
  // (boîtier, platine, bordure béton) sont cachées.
  // Ressources PARTAGÉES (matériaux + géométries cachés) : disposeObject ne doit JAMAIS
  // les libérer (un rendu suivant les réutilise) ; seul disposeSharedCache le fait.
  const sharedResources = new WeakSet<THREE.Material | THREE.BufferGeometry>();
  // ACAL1839 (suite) — les trois matériaux du décor des ouvertures : créés une fois, libérés à onRemove (cache partagé).
  let matsOuvertures: THREE.MeshStandardMaterial[] | null = null;
  /** Fenêtres et porte sur les murs réels de `ring`, EN PRÉSENTATION seulement (`teintes` : le jeu client) ; l'atelier : rien. La
   *  vue de départ est le trois-quarts : la porte va sur un mur qu'elle montre. */
  function poserOuvertures(ring: readonly (readonly [number, number])[], wallH: number, teintes: unknown) {
    if (!teintes) return;
    const geo = geometrieOuvertures(ring, ouverturesDesMurs(ring, wallH, (CAP_TROIS_QUARTS_DEG + 180) % 360));
    if (!geo) return;
    if (!matsOuvertures) { matsOuvertures = materiauxOuvertures(); for (const m of matsOuvertures) sharedResources.add(m); }
    const ouvertures = new THREE.Mesh(geo, matsOuvertures);
    ouvertures.name = 'ouvertures-murs';
    sceneRoot!.add(ouvertures);
  }
  interface PanelMatSet {
    glassMat: THREE.MeshPhysicalMaterial;
    frameMat: THREE.MeshStandardMaterial;
    backMat: THREE.MeshStandardMaterial;
    panelMats: THREE.Material[];
    jboxMat: THREE.MeshStandardMaterial;
    /** Profilé C galvanisé perforé — rails inclinés, montants, traverses ET platines. */
    rackMat: THREE.MeshStandardMaterial;
    /** Plot béton carré préfabriqué (le socle discontinu sous chaque pied). */
    socleMat: THREE.MeshStandardMaterial;
  }
  const buildPanelMatSet = (dim: boolean, rapport: number, jeu: JeuPanneau = 'atelier'): PanelMatSet => {
    const glassMat = materiauVerre(panelTexOf(rapport, jeu), verreEtOeilAtelier(opts)); // ACAL1984, LOT 6 (oeilCamera.ts)
    const frameMat = jeu === 'presentation' // ACAL1839 — cadre alu clair, pas un métal noirci sans reflet
      ? new THREE.MeshStandardMaterial({ color: TEINTES_PRESENTATION.cadre, metalness: 0.2, roughness: 0.5 })
      : new THREE.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 0.85, roughness: 0.35 });
    const backMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ee, metalness: 0.1, roughness: 0.6 });
    if (dim) {
      // Panneaux légèrement désaturés/assombris pour les zones non actives.
      glassMat.color.set(0xb8bcc6);
      frameMat.color.set(0x70757e);
      backMat.color.set(0xb0b3ba);
    }
    const jboxMat = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.3, roughness: 0.6 });
    // Galvanisé mate-brillant : la texture perforée porte la teinte (couleur neutre pour
    // ne pas l'assombrir) ; sans texture (lowEnd) on peint la même teinte galva en aplat.
    const rackMat = new THREE.MeshStandardMaterial({
      map: galvaTex,
      color: galvaTex ? 0xffffff : 0xb0b7be,
      metalness: 0.78,
      roughness: 0.38,
    });
    // Béton préfabriqué gris CLAIR (plot de chantier), totalement mat.
    const socleMat = new THREE.MeshStandardMaterial({ color: 0xc2c0b6, metalness: 0, roughness: 0.95 });
    for (const m of [glassMat, frameMat, backMat, jboxMat, rackMat, socleMat]) sharedResources.add(m);
    return { glassMat, frameMat, backMat, panelMats: [frameMat, frameMat, frameMat, frameMat, glassMat, backMat], jboxMat, rackMat, socleMat };
  };
  const panelMatsActive = new Map<string, PanelMatSet>();
  const panelMatsDim = new Map<string, PanelMatSet>();
  const panelMatSet = (dim: boolean, rapport: number, jeu: JeuPanneau = 'atelier'): PanelMatSet => {
    const cache = dim ? panelMatsDim : panelMatsActive;
    const k = Math.round(rapport * 100) / 100;
    let set = cache.get(`${jeu}:${k}`);
    if (!set) cache.set(`${jeu}:${k}`, (set = buildPanelMatSet(dim, k, jeu)));
    return set;
  };

  // Géométries STATIQUES (arêtes constantes) du système panneau : boîtier de jonction,
  // platine de pied, bordure béton. Indépendantes de grid → cachées une fois.
  let jboxGeoCache: THREE.BoxGeometry | null = null;
  let plateGeoCache: THREE.BoxGeometry | null = null;
  let socleGeoCache: THREE.BoxGeometry | null = null;
  const jboxGeoOf = (): THREE.BoxGeometry => {
    if (!jboxGeoCache) {
      jboxGeoCache = new THREE.BoxGeometry(0.4, 0.12, 0.035);
      jboxGeoCache.translate(0, 0, -(PANEL2_THICK_M / 2 + 0.02));
      sharedResources.add(jboxGeoCache);
    }
    return jboxGeoCache;
  };
  /** Platine acier plate (120 × 60 × 8 mm) boulonnée sous chaque pied de triangle. */
  const plateGeoOf = (): THREE.BoxGeometry => {
    if (!plateGeoCache) sharedResources.add((plateGeoCache = new THREE.BoxGeometry(PLATINE_L_M, PLATINE_W_M, PLATINE_T_M)));
    return plateGeoCache;
  };
  /** Plot béton préfabriqué CARRÉ (30 × 30 × 20 cm), un par pied. */
  const socleGeoOf = (): THREE.BoxGeometry => {
    if (!socleGeoCache) sharedResources.add((socleGeoCache = new THREE.BoxGeometry(SOCLE_L_M, SOCLE_W_M, SOCLE_H_M)));
    return socleGeoCache;
  };

  /** Libère le cache W71 (matériaux + géométries statiques partagés). Appelé UNIQUEMENT
   *  à onRemove — jamais par disposeScene (sinon le rendu suivant perdrait son cache). */
  function disposeSharedCache() {
    for (const set of [...panelMatsActive.values(), ...panelMatsDim.values()]) {
      set.glassMat.dispose();
      set.frameMat.dispose();
      set.backMat.dispose();
      set.jboxMat.dispose();
      set.rackMat.dispose();
      set.socleMat.dispose();
    }
    for (const t of [...panelTexParRapport.values(), ...panelTexParJeu.values()]) t.dispose();
    panelTexParJeu.clear();
    panelTexParRapport.clear();
    panelMatsActive.clear();
    panelMatsDim.clear();
    for (const m of matsOuvertures ?? []) m.dispose();
    matsOuvertures = null;
    jboxGeoCache?.dispose();
    plateGeoCache?.dispose();
    socleGeoCache?.dispose();
    jboxGeoCache = null;
    plateGeoCache = null;
    socleGeoCache = null;
  }

  // W89 — récupération de perte de contexte WebGL. Sur mobile (mise en arrière-plan /
  // retour au premier plan), le GPU peut PERDRE le contexte WebGL : sans gestionnaire,
  // la 3D reste DÉFINITIVEMENT blanche. On écoute `webglcontextlost` (preventDefault →
  // autorise la restauration) et `webglcontextrestored` (reconstruit le WebGLRenderer
  // sur le contexte frais + re-rend). `glLost` met `render` en no-op tant que le contexte
  // est perdu (rien à dessiner sans GPU).
  let glLost = false;
  let glCanvas: HTMLCanvasElement | null = null; let matriceEcran: ArrayLike<number> | null = null; // ACAL2121 — dernière matrice ENU → clip (cotes d'obstacle à l'écran)

  /** (Re)construit le WebGLRenderer Three.js sur le contexte GL fourni + (re)configure
   *  ses options de rendu. Extrait de onAdd pour être réutilisable à la restauration. */
  function buildRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: !lowEnd });
    configureShadowRenderer(renderer);
  }

  function onContextLost(e: Event) {
    // preventDefault impératif : sans cela le navigateur n'émettra JAMAIS
    // `webglcontextrestored` et la 3D resterait perdue à jamais.
    e.preventDefault();
    glLost = true;
    renderer?.dispose();
    renderer = null;
  }

  function onContextRestored() {
    if (!glCanvas) return;
    // Récupère le contexte frais du canvas MapLibre (même attributs) et reconstruit le
    // renderer ; la scène (meshes/lumières/soleil) survit en mémoire JS → un simple
    // re-rendu via triggerRepaint la repeint avec le GPU restauré.
    const gl = (glCanvas.getContext('webgl2') || glCanvas.getContext('webgl')) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;
    if (!gl) return;
    buildRenderer(gl);
    glLost = false;
    map.triggerRepaint();
  }

  const customLayer = {
    id: 'rp9-3d',
    type: 'custom' as const,
    renderingMode: '3d' as const,
    onAdd(_m: maplibregl.Map, gl: WebGLRenderingContext | WebGL2RenderingContext) {
      threeCamera = new THREE.Camera();
      scene = new THREE.Scene();
      sceneRoot = new THREE.Group();
      scene.add(sceneRoot);
      attacherCoucheElectrique(); // CALX219 — couche donnée AVANT le premier rendu
      scene.add(new THREE.AmbientLight(0xb9c8ee, 0.5));
      scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x20242e, 0.5));
      sun = new THREE.DirectionalLight(0xfff2d6, 2.5);
      sun.castShadow = true;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
      scene.add(sun, sun.target);
      debrancherTheme();
      debrancherTheme = suivreThemeDalles(racineTheme(), teintesDalle, () => map.triggerRepaint()); // ACAL1828
      buildRenderer(gl);
      // W89 — branche les gestionnaires de perte/restauration de contexte sur le canvas
      // MapLibre (un seul et même canvas WebGL partagé). preventDefault à la perte, rebuild
      // à la restauration.
      glCanvas = map.getCanvas(); installerCroche(() => ({ map, boites: ctx.obstacleMeshes, obstacles: ctx.obstacles, toit: ctx.vertices, m: matriceEcran, dims: dimsLabel })); declarerEtiquettesPosees(map, () => pastillesEcran([groupeChaines, groupeElectrique], matriceEcran, glCanvas)); // Lot 50 (b)
      glCanvas.addEventListener('webglcontextlost', onContextLost as EventListener, false);
      glCanvas.addEventListener('webglcontextrestored', onContextRestored as EventListener, false);
    },
    render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: maplibregl.CustomRenderMethodInput) {
      if (glLost) return; // W89 — contexte perdu : rien
      selonLaVue(sceneRoot, ctx.obstacleMeshes.values(), map.getPitch(), { map, boites: ctx.obstacleMeshes }); // ACAL2069 — en Plan, porteurs d'ombre muets ; obstacle 3D — une cote par vue
      if (!renderer || !scene || !threeCamera || !modelMatrix) return;
      const m = new THREE.Matrix4().fromArray(Array.from(args.defaultProjectionData.mainMatrix)).multiply(modelMatrix)
        .multiply(aplatirEnPlan(map.getPitch())); // T4-U1-017 — en Plan, la dalle retombe sur le contour tracé au sol
      poignees3d.suivre(m.elements); matriceEcran = m.elements; if (glCanvas) poserCotesBoites(ctx.obstacleMeshes.values(), m.elements, glCanvas.clientWidth, glCanvas.clientHeight); // Lot 52 — cote collée au haut de la boîte
      if (!(verreEtOeilAtelier(opts) && poserOeil(threeCamera, m))) threeCamera.projectionMatrix = m; // ACAL1984 — l'œil réel (oeilCamera.ts) ; LOT 6
      renderer.resetState(); renderer.setViewport(0, 0, _gl.drawingBufferWidth, _gl.drawingBufferHeight); // H1 : la carte a pu changer de taille
      renderer.render(scene, threeCamera); liberation.apresRendu(); // ACAL1347
    },
    // W70 — libère TOUTES les ressources GPU quand la couche est retirée (navigation
    // client Astro, démontage de la carte) : meshes/matériaux de scène (disposeScene),
    // textures partagées (panneau + photo de toit) et le WebGLRenderer lui-même. Sans
    // cela le renderer + ses textures fuient à chaque départ de la page.
    onRemove(_m: maplibregl.Map, _gl: WebGLRenderingContext | WebGL2RenderingContext) {
      debrancherTheme(); debrancherTheme = () => {}; // ACAL1828
      disposeScene();
      disposeSharedCache(); // W71 — cache matériaux/géométries partagés (jamais dans disposeScene)
      panelTex.dispose();
      galvaTex?.dispose(); // texture procédurale du profilé perforé (absente en lowEnd)
      roofTex?.dispose(); roofTex = null; retirerCroche(); liberation.apresRendu(); // ACAL2121 ; ACAL1347 : rien ne reste en attente
      renderer?.dispose();
      renderer = null;
      // W89 — détache les gestionnaires de perte/restauration de contexte (pas de fuite
      // d'écouteur sur le canvas après le démontage de la couche).
      if (glCanvas) {
        glCanvas.removeEventListener('webglcontextlost', onContextLost as EventListener, false);
        glCanvas.removeEventListener('webglcontextrestored', onContextRestored as EventListener, false);
        glCanvas = null;
      }
    },
  };

  /** Libère un objet (et sa géométrie/ses matériaux). L'étiquette d'obstacle porte
   *  une texture canvas UNIQUE par rendu → libérée ici ; les textures PARTAGÉES
   *  (texture de panneau, photo de toit en cache) ne sont jamais touchées. */
  /** ACAL2042 — l'ombre portée du BÂTIMENT sans fausse ombre sur la dalle du pan. La dalle est posée à +0,02 m au-dessus
   *  du sommet des murs (z = wallH) : un mur qui projette jusqu'à son dernier centimètre laisse, sur la carte d'ombre
   *  (bias -0,0005, normalBias 0,03, texel de plusieurs cm), une bande sombre le long du bord du toit opposé au soleil, et
   *  un trait sur le dessus du bâtiment (auto-ombre à 0 cm). Ce n'est pas une ombre réelle : rien ne se tient à 2 cm
   *  au-dessus de la dalle. Le bâtiment ne projette donc plus lui-même ; un volume invisible (`colorWrite: false`, enfant du
   *  bâtiment, mêmes murs) porte l'ombre, retiré de `RETRAIT_OMBRE_MURS_M` sous le sommet. Les murs ombrent toujours le sol
   *  et les voisins ; seul le dernier décimètre du mur (qui ne dépasse pas la dalle) n'est plus pris pour un obstacle. Un
   *  obstacle, un acrotère, une lucarne ou un bâtiment plus haut gardent leur `castShadow` : leurs ombres sur la dalle restent. */
  function poserOmbreDesMurs(building: THREE.Mesh, shape: THREE.Shape, depth: number) {
    const retrait = depth > 2 * RETRAIT_OMBRE_MURS_M ? RETRAIT_OMBRE_MURS_M : depth / 2;
    porterOmbreSousDalle(building, new THREE.ExtrudeGeometry(shape, { depth: depth - retrait, bevelEnabled: false }), 'ombre-murs');
  }

  /** ACAL2069 — la JUPE d'un pan en pente : même règle que les murs (ACAL2042). Elle ne projette plus ; un volume invisible, la même
   *  jupe descendue de `RETRAIT_OMBRE_MURS_M`, porte l'ombre des pignons (rien au-dessus de -0,10 : liseré en vue Plan, lot 43).
   *  Bande OUVERTE, sens d'anneau non normalisé : ses DEUX faces entrent dans la carte d'ombre (`shadowSide`). */
  function poserOmbreDeLaJupe(jupe: THREE.Mesh, ring: readonly (readonly [number, number])[], hauteurDalle: (x: number, y: number) => number) {
    porterOmbreSousDalle(jupe, geometrieJupe(ring, (x, y) => (hauteurDalle(x, y) > RETRAIT_OMBRE_MURS_M ? hauteurDalle(x, y) : 0)).translate(0, 0, -RETRAIT_OMBRE_MURS_M), 'ombre-jupe').material.shadowSide = THREE.DoubleSide;
  }

  /** ACAL2042 / ACAL2069 — `visible` ne projette plus ; `porteur` (invisible : seule la carte d'ombre le voit) projette à sa place. */
  function porterOmbreSousDalle(visible: THREE.Mesh, porteur: THREE.BufferGeometry, nom: string) {
    visible.castShadow = false;
    const casseur = new THREE.Mesh(porteur, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    casseur.name = nom;
    casseur.castShadow = true;
    casseur.receiveShadow = false;
    visible.add(casseur);
    return casseur;
  }

  function disposeObject(obj: THREE.Object3D) {
    const holder = obj as THREE.Mesh & { material?: THREE.Material | THREE.Material[] };
    const isSprite = (obj as THREE.Sprite).isSprite === true;
    // La géométrie d'un Sprite est PARTAGÉE (interne à three) → ne pas la libérer.
    // W71 — les géométries STATIQUES cachées (jbox/front/lest) sont partagées entre
    // rendus → jamais libérées ici (sinon corruption au rendu suivant) ; seul
    // disposeSharedCache les libère à onRemove. Les géométries par rendu (panneau/rail/
    // arrière, bâtiment/dalle, boîtes d'obstacle) restent libérées normalement.
    if (!isSprite && holder.geometry && !sharedResources.has(holder.geometry)) holder.geometry.dispose();
    const mat = holder.material;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of mats) {
      if (isSprite) (m as THREE.SpriteMaterial).map?.dispose?.(); // texture canvas unique
      // W71 — matériaux cachés (système panneau, active + dim) partagés → non libérés ici.
      if (!sharedResources.has(m)) m.dispose();
    }
  }

  function disposeScene() {
    if (!sceneRoot) return; liberation.rotation(); // ACAL1347
    teintesDalle.vider(); // ACAL1828 — les dalles purgées ne sont plus repeintes
    // CALX219 câblage — la couche électrique n'appartient PAS à la scène : on la DÉTACHE
    // avant la purge pour que ses géométries/matériaux survivent au re-rendu (elle est
    // rattachée en fin de `renderScene`). Sans ce détachement, chaque reconstruction de
    // scène libérerait des ressources GPU dont `electrique3d.ts` se croit propriétaire.
    if (groupeElectrique && groupeElectrique.parent === sceneRoot) sceneRoot.remove(groupeElectrique);
    for (const child of [...sceneRoot.children]) {
      liberation.differer(child); // ACAL1347 — libéré (arêtes/étiquettes enfants incluses) après le rendu suivant
      sceneRoot.remove(child);
    }
  }

  function setOrigin(origin: LngLat) {
    const mc = maplibregl.MercatorCoordinate.fromLngLat(origin, 0);
    const sUnit = mc.meterInMercatorCoordinateUnits();
    modelMatrix = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(sUnit, -sUnit, sUnit));
  }

  function makeIM(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], matrices: THREE.Matrix4[], cast = true, receive = false): THREE.InstancedMesh | null {
    if (!matrices.length) return null;
    const im = new THREE.InstancedMesh(geo, mat as THREE.Material, matrices.length);
    im.castShadow = cast;
    im.receiveShadow = receive;
    for (let i = 0; i < matrices.length; i++) im.setMatrixAt(i, matrices[i]);
    im.instanceMatrix.needsUpdate = true;
    return im;
  }

  /** UV de la face supérieure du toit = VRAIE position (Web Mercator) de chaque
   *  sommet dans l'étendue EXACTE de l'image satellite (calculée par
   *  roofImageRequest, et NON la bbox demandée — l'endpoint Static élargit la bbox).
   *  Le sommet, en ENU, est reprojeté en lng/lat via l'origine de la scène puis en
   *  UV. Le mesh ÉTANT le polygone tracé (ShapeGeometry), seule l'imagerie du
   *  contour est peinte, alignée au pixel près sur le calepinage et les obstacles. */
  function setDeckUVs(geo: THREE.BufferGeometry, origin: LngLat, extent: [number, number, number, number]) {
    const cosLat = Math.cos(origin[1] * DEG2RAD);
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const lng = origin[0] + pos.getX(i) / (DEG2M * cosLat);
      const lat = origin[1] + pos.getY(i) / DEG2M;
      const [u, v] = roofVertexUV(lng, lat, extent);
      uv[i * 2] = u;
      uv[i * 2 + 1] = v;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  /** Pose (ou réapplique) la photo satellite sur la face supérieure du toit. Image
   *  demandée par centre+zoom (étendue déterministe) → cachée par cette étendue,
   *  chargée une seule fois par tracé. Sans token Mapbox ou en cas d'échec : deck
   *  gris inchangé (gracieux). */
  function applyRoofPhoto(deck: THREE.Mesh, mat: THREE.MeshStandardMaterial, origin: LngLat) {
    deckMaterial = mat;
    if (!opts.mapboxToken || ctx.vertices.length < 3) return;
    const req = roofImageRequest(ringBBox(ctx.vertices));
    setDeckUVs(deck.geometry, origin, req.extent);
    const key = req.extent.map((n) => n.toFixed(6)).join(',');
    if (roofTexKey === key) { // lot 8 — UNE demande par emprise : en vol, chargée ou refusée, jamais redemandée à chaque rendu
      if (roofTex) { teintesDalle.oublier(mat); Object.assign(mat, { map: roofTex, needsUpdate: true }).color.set(0xffffff); } // ACAL1828 — la photo garde sa couleur
      return;
    }
    roofTex?.dispose(); roofTex = null; roofTexKey = key; // l'ancienne emprise n'est plus montée (deck reconstruit) : libérée
    const url = mapboxStaticRoofImageUrl(opts.mapboxToken, req.center, req.zoom, req.w, req.h);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (roofTexKey !== key) return; // une autre emprise a été demandée depuis (retracé) : image périmée
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      // W70 — libère l'ANCIENNE texture de toit avant de la remplacer (fuite GPU à chaque
      // re-tracé sur une nouvelle bbox). On NE libère QUE l'orpheline : si la texture courante
      // est encore montée sur le matériau du deck (.map), three la libérera à la prochaine
      // recomposition du matériau — la libérer ici corromprait le rendu en cours.
      if (roofTex && roofTex !== tex && roofTex !== deckMaterial?.map) roofTex.dispose();
      roofTex = tex;
      // Réapplique sur le deck COURANT (un bascule a pu le recréer entre-temps).
      if (deckMaterial) {
        teintesDalle.oublier(deckMaterial); // ACAL1828 — la photo garde sa couleur
        deckMaterial.map = tex;
        deckMaterial.color.set(0xffffff);
        deckMaterial.needsUpdate = true;
        map.triggerRepaint();
      }
    };
    img.onerror = () => relancePhoto.echec(key, () => { if (roofTexKey === key && renderer) img.src = url; }); // indisponible : deck gris ; quelques essais espacés et plafonnés (relancePhoto.ts)
    img.src = url;
  }

  /** CHEMIN DE CONSTRUCTION UNIQUE d'une zone : bâtiment + dalle (deck) + panneaux
   *  (+ triangles de structure et bordures béton en toit plat, rien en pose
   *  affleurante). Utilisé par renderScene pour la zone ACTIVE
   *  (offX=offY=0, dim=false → octet pour octet identique à avant) ET par
   *  appendOtherZones pour les AUTRES zones (offset GPS→ENU + dim=true subdué). Tout
   *  est ajouté à `sceneRoot`. NE touche PAS `setOrigin`/`disposeScene` (renderScene
   *  en reste propriétaire) ni la photo satellite (zone active uniquement). En dim, les
   *  obstacles de la zone (depuis `plan.obstacles`) sont rendus en boîtes subduées sans
   *  étiquette ni enregistrement (non manipulables). Renvoie la dalle (+ son matériau,
   *  pour la photo) et l'anneau TRANSLATÉ (pour l'enveloppe d'ombre). */
  function buildZoneMeshes(
    plan: ZoneRenderPlan,
    offX: number,
    offY: number,
    dim: boolean,
    occupiedSet?: Set<number>,
    // `isOtherZone` = « ce n'est PAS le pan actif ». C'était jusqu'ici la même
    // chose que `dim` (seuls les autres pans étaient atténués) et le défaut le
    // garde tel quel — les deux appelants historiques passent donc exactement la
    // même valeur qu'avant. Les deux notions ne se séparent qu'en mode
    // VISIONNEUSE, où les autres pans ne sont plus atténués mais restent « autres »
    // (ils ne doivent ni voler la référence de pick des panneaux à la zone active,
    // ni perdre leurs propres obstacles).
    isOtherZone: boolean = dim,
  ): { deck: THREE.Mesh; deckMat: THREE.MeshStandardMaterial; ring: [number, number][]; dessusDalle?: (x: number, y: number) => number } {
    const { pack, grid, tiltDeg, family, flush } = plan;
    const wallH = hauteurExtrusion(plan.batiment).hauteurM; // CALX100 — saisie, sinon dessin
    const ring: [number, number][] = pack.ringENU.map(([x, y]) => [x + offX, y + offY]);
    // W107 — lift de faîtière commune : le pan incliné monte de `ridgeLiftM` (sans changer
    // de pente) pour rejoindre la faîtière partagée d'un pan voisin. CAL61 — un pan PLAT
    // accolé à un pan en pente reçoit le MÊME champ (`plan.ridgeLiftM`), calculé par
    // `computeMixedAltitudeOffsets` pour amener son dessus au niveau du dessous du toit en
    // pente voisin — 0 (défaut / pan isolé / aucun voisin en pente) → rendu inchangé, octet
    // pour octet (même formule qu'avant pour les cas 100 % pente).
    const ridgeLiftM = Math.max(0, plan.ridgeLiftM ?? 0);

    // Bâtiment
    const shape = formeDuContour(ring); // ACAL1503
    if (!shape) {
      // Anneau posable vidé par les retraits : rien à extruder ni à paver ; la note du pan vide (motifPanVide) le dit.
      const vide = new THREE.MeshStandardMaterial();
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
      return { deck: new THREE.Mesh(geo, vide), deckMat: vide, ring };
    }
    const jeu = jeuScene(); // ACAL1839
    const teintes = teintesBatiment(jeu, flush);
    const buildingMat = new THREE.MeshStandardMaterial({ color: teintes?.mur ?? 0xe2e7f2, roughness: 0.85, metalness: 0, ...eclatPresentation(teintes?.mur) });
    if (dim) {
      // Zone NON active : bâtiment subdué (plus sombre + légèrement transparent) pour
      // que la zone ACTIVE (en cours d'édition) ressorte clairement.
      buildingMat.color.set(0x9aa3b4);
      buildingMat.transparent = true;
      buildingMat.opacity = 0.55;
    }
    // CAL61 — un pan PLAT (non flush) accolé à un pan en pente relevé par
    // `computeMixedAltitudeOffsets` monte de `ridgeLiftM` : le mur s'étire d'autant pour
    // qu'aucun vide ne reste sous la dalle relevée (le toit en pente, lui, ferme ce même
    // vide avec sa jupe périmétrique, plus bas). 0 par défaut → wallH inchangé, octet pour
    // octet.
    const building = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: wallH + (flush ? 0 : ridgeLiftM), bevelEnabled: false }),
      buildingMat,
    );
    building.receiveShadow = true;
    poserOmbreDesMurs(building, shape, wallH + (flush ? 0 : ridgeLiftM)); // ACAL2042
    sceneRoot!.add(building);
    if (!dim) poserOuvertures(ring, wallH, teintes); // ACAL1839 (suite)

    // CAL61 — pan PLAT : `ridgeLiftM` est inclus ICI (dans baseZ), donc chaque usage plus
    // bas (dalle, panneaux, rails, platines…) en hérite automatiquement. Pan EN PENTE :
    // baseZ reste `wallH + DECK_THK` (inchangé) — son lift est ajouté séparément là où il
    // l'était déjà (`baseZ + ridgeLiftM` pour flushPanelCenterAt), donc AUCUN changement
    // pour les cas 100 % pente d'aujourd'hui.
    const baseZ = wallH + DECK_THK + (flush ? 0 : ridgeLiftM);
    // FIX 1 (V6) — en pente (flush), réf. d'égout (le point le plus AVAL du tracé) :
    // la pente monte à partir de l'égout, rien ne passe sous le toit.
    const pitchEaveCoord = flush ? eaveUpSlopeCoord(ring, pack.azimuthDeg) : 0;
    const deckMat = new THREE.MeshStandardMaterial({ color: teintes?.dalle ?? 0xb9bfca, roughness: 0.95, metalness: 0 });
    if (dim) {
      deckMat.color.set(0x8b9099);
      deckMat.transparent = true;
      deckMat.opacity = 0.7;
    }
    // ACAL1828 — atelier (aucune teinte de présentation) : la dalle suit le thème (voile de nuit en sombre).
    if (!teintes) teintesDalle.poser(deckMat, dim ? 0x8b9099 : 0xb9bfca, racineSombre(racineTheme()));
    // CALX102 — la forme du PAN, PERCÉE de l'emprise de chaque lucarne (chien-assis à
    // hauteur SAISIE). Forme NEUVE : l'anneau `shape` ci-dessus continue d'extruder le
    // bâtiment intact. Sans lucarne à hauteur saisie, elle est identique à `shape`.
    const lucarnes = lucarnesDuPan(plan.obstacles, pack.origin, offX, offY); // CALX102
    const deckGeo = new THREE.ShapeGeometry(percerPanLucarnes(ring, lucarnes).shape);
    if (flush) {
      // FIX 1 (V6) — la SURFACE DE TOIT elle-même devient un plan INCLINÉ : chaque
      // sommet de la dalle est relevé à la hauteur du plan (pente × distance à
      // l'égout). La photo détourée, mappée par position HORIZONTALE (applyRoofPhoto),
      // reste géo-alignée. Plat : dalle horizontale (inchangé).
      const dpos = deckGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dpos.count; i++) {
        // W107 — + ridgeLiftM : tout le plan incliné monte vers la faîtière commune.
        dpos.setZ(i, pitchedDeckZ(dpos.getX(i), dpos.getY(i), pitchEaveCoord, ridgeLiftM, tiltDeg, pack.azimuthDeg));
      }
      dpos.needsUpdate = true;
      deckGeo.computeVertexNormals();
    }
    const deck = new THREE.Mesh(deckGeo, deckMat);
    // CAL61 — pan plat relevé : la dalle suit le mur étiré ci-dessus (même `ridgeLiftM`).
    // Pan en pente : inchangé (son relief est déjà porté par les sommets, pitchedDeckZ).
    deck.position.z = wallH + 0.02 + (flush ? 0 : ridgeLiftM);
    deck.receiveShadow = true; deck.name = NOM_DALLE; if (!isOtherZone) dalleVivante.retenir(deck, building); // ACAL2143 — la surface où s'assoient les boîtes d'obstacle ; dalle vivante
    sceneRoot!.add(deck);
    /** z monde du dessus de dalle au point (x, y) — plan incliné en pente, plat sinon. */
    const dessusDalle = (x: number, y: number) => (flush ? wallH + 0.02 + pitchedDeckZ(x, y, pitchEaveCoord, ridgeLiftM, tiltDeg, pack.azimuthDeg) : deck.position.z);

    // CALX101 — bandeau d'ACROTÈRE : un VOLUME (pas seulement un recul), qui porte une
    // vraie ombre de rive. Il n'existe que si une hauteur de relevé est SAISIE dans le
    // panneau Bâtiment ET qu'un retrait d'acrotère est réglé (CAL76) — sinon `null`, et la
    // scène garde EXACTEMENT les maillages d'aujourd'hui. Toit en pente (`flush`) : aucun
    // bandeau, un acrotère est un ouvrage de toit-terrasse.
    const acrotere = flush // CALX101
      ? null
      : construireAcrotere(ring, acrotereDuBatiment(plan.batiment, plan.parapetM), deck.position.z, dim);
    if (acrotere) sceneRoot!.add(acrotere);

    // CALX102 — le VOLUME des lucarnes (deux versants), posé sur le plan du pan à l'endroit
    // exact où il vient d'être percé. Liste vide (aucune hauteur saisie) → rien d'ajouté.
    for (const m of construireLucarnes(lucarnes, deck.position.z, dim)) sceneRoot!.add(m); // CALX102

    // W90 — MASSING DU TOIT EN PENTE (pignons/jupe de rive). En pente (flush) la dalle
    // est un PLAN INCLINÉ posé au-dessus du toit plat du bâtiment (z = wallH) : sans rien
    // d'autre, le coin amont « flotte » au-dessus d'une boîte à toit plat. On ferme le
    // volume en bâtissant une JUPE périmétrique : pour chaque arête (a→b) de l'anneau, un
    // quadrilatère vertical du toit plat (wallH) jusqu'au dessous de la dalle inclinée
    // (wallH + pitchedDeckZ au sommet). Le pan aval (où la dalle touche presque wallH) n'a
    // qu'un mince mur ; le pan amont monte en triangle → lecture « pignon/croupe » fermée
    // pour toute empreinte tracée. Toit PLAT : non exécuté → INCHANGÉ.
    if (flush) {
      // z du dessous de la dalle inclinée à un sommet (repère local du mur, base z=0).
      // W107 — + ridgeLiftM : la jupe monte jusqu'à la dalle relevée vers la faîtière commune.
      const deckRiseAt = (x: number, y: number) =>
        0.02 + ridgeLiftM + pitchedDeckZ(x, y, pitchEaveCoord, 0, tiltDeg, pack.azimuthDeg);
      // Deux triangles par arête (geometrieJupe, la même que pour un pan nu) ; double face pour rester visible quel que
      // soit le sens de parcours de l'anneau.
      const skirtGeo = geometrieJupe(ring, deckRiseAt);
      // Murs de pignon = même teinte que le bâtiment (continuité du volume), double face.
      const skirtMat = new THREE.MeshStandardMaterial({
        color: dim ? 0x9aa3b4 : teintes?.pignon ?? 0xe2e7f2,
        roughness: 0.85,
        metalness: 0,
        side: THREE.DoubleSide,
        ...eclatPresentation(dim ? undefined : teintes?.pignon), // ACAL1839
        transparent: dim,
        opacity: dim ? 0.55 : 1,
      });
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.position.z = wallH; // base posée sur le toit plat du bâtiment
      skirt.receiveShadow = true;
      poserOmbreDeLaJupe(skirt, ring, deckRiseAt); // ACAL2069
      sceneRoot!.add(skirt); if (!isOtherZone) dalleVivante.retenirJupe(skirt); // lot 65 — la jupe suit aussi le glissé d'un coin
    }

    // CALX94 câblage — le CONTOUR du pan actif, peint segment par segment à la couleur de
    // son type d'arête RETENU : une arête corrigée à la main dans l'atelier (`manuel`)
    // l'emporte sur la déduction, exactement comme dans le document. Sans ce trait, la
    // correction n'était visible nulle part en 3D. La décision est PURE (`couleursAretes`,
    // edges.ts) : rien n'est re-déduit ici. Pan non actif, ou anneau ENU et contour
    // lng/lat désaccordés (aucun appariement à deviner) ⇒ rien n'est ajouté, rendu
    // inchangé. Le trait est posé à ras de la dalle (convention de dessin).
    if (!isOtherZone) { // CALX94 câblage
      const actif = teintes ? null : ctx.activeArea(); // ACAL1839 — aucun trait d'édition montré au client
      const contour = ctx.vertices.length >= 3 ? ctx.vertices : (actif?.vertices ?? []);
      if (actif && contour.length === ring.length) {
        const pourDeduction = (a: AreaRecord, v: LngLat[]): EdgeDeductionZone => ({
          vertices: v,
          roofType: a.roofType,
          facingAzimuthDeg: a.facingAzimuthDeg,
          ...(Number.isFinite(a.pitchDeg) ? { pitchDeg: a.pitchDeg } : {}),
        });
        const couleurs = couleursAretes(
          pourDeduction(actif, contour),
          ctx.areas.filter((a) => a.id !== actif.id).map((a) => pourDeduction(a, a.vertices)),
          actif.edges,
        );
        const zDalle = (x: number, y: number) => dessusDalle(x, y) + EDGE_LINE_LIFT_M;
        couleurs.forEach((couleur, i) => {
          const [ax, ay] = ring[i];
          const [bx, by] = ring[(i + 1) % ring.length];
          const geo = new THREE.BufferGeometry();
          geo.setAttribute(
            'position',
            new THREE.BufferAttribute(
              new Float32Array([ax, ay, zDalle(ax, ay), bx, by, zDalle(bx, by)]),
              3,
            ),
          );
          const ligne = new THREE.Line(
            geo,
            new THREE.LineBasicMaterial({ color: couleur, transparent: true, opacity: 0.95 }),
          );
          ligne.renderOrder = 4;
          sceneRoot!.add(ligne); dalleVivante.retenirArete(ligne); // lot 66 — l'arête suit aussi le glissé d'un coin
        });
      }
    }

    // Axes de visée à partir de l'azimut de la famille.
    const azRad = pack.azimuthDeg * DEG2RAD;
    const f: [number, number] = [Math.sin(azRad), Math.cos(azRad)];
    const u: [number, number] = [-f[1], f[0]];
    const rowAngleRad = Math.atan2(u[1], u[0]);
    const ca = Math.cos(rowAngleRad);
    const sa = Math.sin(rowAngleRad);
    const rx = (lx: number, ly: number): [number, number] => [lx * ca - ly * sa, lx * sa + ly * ca];
    /** Monde → repère local de la pose (inverse EXACTE de `rx`) : abscisse le long de la
     *  rangée, puis profondeur. Sert à regrouper les panneaux par rangée. */
    const invRx = (wx: number, wy: number): [number, number] => [wx * ca + wy * sa, -wx * sa + wy * ca];

    const alongRow = grid.rowWidthM;
    const slope = grid.slopeLenM;
    const tilt = tiltDeg * DEG2RAD;
    const rise = slope * Math.sin(tilt);
    const depthFootprint = slope * Math.cos(tilt);
    // Hauteur libre du pied AVANT (m) = la PILE réelle sous le rail incliné : plot béton
    // carré (20 cm) + platine (8 mm) + demi-section du profilé C (20,5 mm) ≈ 0,229 m, sur la
    // cote de plot 30 × 30 × 20 cm donnée par le fondateur le 18/08. Le montant arrière suit
    // mécaniquement (0,62 m de montée + la pile) sur un module de 2,40 m incliné à 15°.
    const frontStrut = SOCLE_H_M + PLATINE_T_M + PROFILE_M / 2;
    const halfAlong = alongRow / 2;
    const halfDepth = depthFootprint / 2;

    // W71 — matériaux du système panneau réutilisés depuis le cache (variante active ou
    // `dim`) au lieu d'être ré-alloués à chaque rendu (plus de recompilation de shader
    // MeshPhysicalMaterial sur un simple glissé). Rendu visuel identique.
    const { glassMat, frameMat, backMat, panelMats, jboxMat, rackMat, socleMat } = panelMatSet(dim, alongRow / slope, jeu);
    const panelGeo = new THREE.BoxGeometry(alongRow, slope, PANEL2_THICK_M);
    const jboxGeo = jboxGeoOf();

    // Cellules POSÉES : disposition personnalisée explicite (zone active en mode
    // calepinage → ces cellules exactes, possiblement non contiguës) sinon les
    // `plan.count` premières cellules du pavage (comportement historique).
    // W88 — on garde aussi l'INDEX de lattice de chaque panneau rendu (ordre des instances),
    // pour relier un panneau 3D survolé/tapé à sa cellule (highlight + suppression ciblée).
    const panelCellIndices: number[] = [];
    const masquee = poseMasqueeSurCoque(); // ACAL1945 (revue) — étape Toit (Guidé) : aucune cellule, même au premier dessin
    const panels = grid.panels.filter((_, i) => {
      const keep = celluleDessinee(i, occupiedSet, plan.count, masquee);
      if (keep) panelCellIndices.push(i);
      return keep;
    });
    const panelMatsArr: THREE.Matrix4[] = [];
    const railMats: THREE.Matrix4[] = []; // hypoténuses — rails inclinés porteurs
    const backMats: THREE.Matrix4[] = []; // montants arrière VERTICAUX
    const crossMats: THREE.Matrix4[] = []; // traverses basses horizontales au sol
    const plateMats: THREE.Matrix4[] = []; // platines acier aux deux pieds
    const socleMats: THREE.Matrix4[] = []; // bordures béton sous chaque pied
    // Les TROIS profilés du triangle sont bâtis LONGS SUR Y (`stretchProfileUVs` en dépend)
    // et leur longueur suit grid/tilt (pente, empreinte au sol, montée) → géométries PAR
    // RENDU. Platine et bordure béton ont des arêtes CONSTANTES → cache W71.
    const railGeo = new THREE.BoxGeometry(PROFILE_M, slope, PROFILE_M);
    stretchProfileUVs(railGeo, slope);
    const backGeo = new THREE.BoxGeometry(PROFILE_M, frontStrut + rise, PROFILE_M);
    stretchProfileUVs(backGeo, frontStrut + rise);
    const crossGeo = new THREE.BoxGeometry(PROFILE_M, depthFootprint, PROFILE_M);
    stretchProfileUVs(crossGeo, depthFootprint);
    const plateGeo = plateGeoOf();
    const socleGeo = socleGeoOf();
    // Toit plat : les panneaux posés, en coordonnées LOCALES, d'où l'on déduira ensuite les
    // jointures. En pose affleurante (toit en pente) la liste reste vide → aucun triangle.
    const feet: PanelFoot[] = [];
    // PV62 — pavage MIXTE : un panneau peut porter SA pose (`orient`), différente de la
    // pose DOMINANTE qui a dimensionné les géométries partagées. C'est le MÊME module,
    // tourné de 90° dans son plan : on fait tourner son instance autour de sa propre
    // normale et on adapte par ÉCHELLE la longueur du rail et du montant arrière. Sur un
    // pavage uniforme (`orient` absent) `swapped` est toujours faux → rendu inchangé.
    const dominantIsPortrait = slope >= alongRow;

    for (const p of panels) {
      const cx = p.cx + offX;
      const cy = p.cy + offY;
      const swapped = !!p.orient && (p.orient === 'portrait') !== dominantIsPortrait;
      const slopeP = swapped ? alongRow : slope;
      const alongRowP = swapped ? slope : alongRow;
      const riseP = swapped ? slopeP * Math.sin(tilt) : rise;
      const halfAlongP = swapped ? alongRowP / 2 : halfAlong;
      const halfDepthP = swapped ? (slopeP * Math.cos(tilt)) / 2 : halfDepth;
      const spinZ = swapped ? Math.PI / 2 : 0;
      // Pour l'Est-Ouest : le sens d'inclinaison vient de la FACE du panneau
      // (chevrons dos à dos faces E/O), fournie par le cerveau. Sud : tilt simple.
      const signedTilt = family === 'eastwest' ? (p.face === 'E' ? -tilt : tilt) : tilt;
      // Toit plat : panneau surélevé sur châssis (frontStrut + montée d'ombre).
      // Toit en pente (flush) : FIX 1 (V6) — panneau COPLANAIRE, AFFLEURANT sur le
      // plan incliné. compose(yaw, tilt) donne déjà au panneau la normale du toit
      // (donc tous les panneaux sont coplanaires) ; flushPanelCenterAt pose le CENTRE
      // sur le plan + un décalage CONSTANT le long de la normale → le centre monte
      // avec la pente (vrai plan incliné, pas un calepinage plat de panneaux inclinés).
      if (flush) {
        // W107 — baseZ + ridgeLiftM : les panneaux montent avec le plan vers la faîtière commune.
        const c = flushPanelCenterAt(p.cx, p.cy, pitchEaveCoord, baseZ + ridgeLiftM, tiltDeg, pack.azimuthDeg, PITCHED_FLUSH_STANDOFF_M);
        panelMatsArr.push(composeLocal(c.x + offX, c.y + offY, c.z, rowAngleRad, signedTilt, spinZ));
      } else {
        const pZ = baseZ + frontStrut + riseP / 2 + 0.07;
        panelMatsArr.push(composeLocal(cx, cy, pZ, rowAngleRad, signedTilt, spinZ));
      }
      // Toit plat : la structure ne se dessine PAS ici. On mémorise seulement le panneau
      // dans le repère local de la pose ; les triangles seront placés APRÈS la boucle, aux
      // JOINTURES entre panneaux voisins (un triangle porte les deux bords à la fois).
      if (!flush) {
        const [la, ld] = invRx(cx, cy);
        feet.push({ la, ld, halfA: halfAlongP, slopeP, riseP, halfDepthP, signedTilt });
      }
    }

    // ── TRIANGLES À CHAQUE JOINTURE (toit plat uniquement) ────────────────────────────
    // Sur les chantiers TAQINOR le triangle est posé à CHAQUE jointure de panneaux ET aux
    // deux extrémités de rangée, chaque triangle portant le bord de ses deux voisins :
    // N panneaux CONTIGUS donnent N+1 triangles, d'où l'entraxe d'une largeur de module
    // (~1,15 m) mesuré sur les photos. Chaque triangle = 3 pièces boulonnées en profilé C
    // galvanisé perforé (rail incliné, montant arrière vertical, traverse basse au sol),
    // 2 platines et 2 bordures béton — jamais un bac lesté continu.
    if (!flush && feet.length) {
      // Rangées : les panneaux d'une même rangée partagent leur profondeur locale, arrondie
      // au décimètre (le pavage aligne les rangées à la maille près).
      const rows = new Map<number, PanelFoot[]>();
      for (const ft of feet) {
        const key = Math.round(ft.ld * 10) / 10;
        const bucket = rows.get(key);
        if (bucket) bucket.push(ft);
        else rows.set(key, [ft]);
      }
      /** Pose les 7 pièces d'UN triangle à l'abscisse `xa` de la rangée du panneau `r`. */
      const addTriangle = (xa: number, r: PanelFoot) => {
        // Côté BAS (aval) = celui vers lequel le panneau descend ; l'inclinaison signée d'un
        // chevron Est-Ouest retourne simplement le triangle, sans autre changement.
        const lowDepth = r.signedTilt >= 0 ? -r.halfDepthP : r.halfDepthP;
        const highDepth = -lowDepth;
        const axis = rx(xa, r.ld); // milieu de la traverse / du rail incliné
        const foot = rx(xa, r.ld + lowDepth); // pied AVANT
        const heel = rx(xa, r.ld + highDepth); // pied ARRIÈRE (sous le montant)
        // 1. HYPOTÉNUSE — le rail incliné qui PORTE le panneau ; longueur = pente du module
        //    (échelle locale en y quand ce panneau n'est pas dans la pose dominante).
        const railZ = baseZ + frontStrut + r.riseP / 2;
        const railScale = r.slopeP / slope;
        railMats.push(
          composeLocal(axis[0], axis[1], railZ, rowAngleRad, r.signedTilt, 0, 1, railScale, 1),
        );
        // 2. MONTANT ARRIÈRE VERTICAL — du sol jusqu'au bout haut du rail. `rotX = π/2`
        //    DRESSE le profilé (bâti long sur Y) sans changer sa perforation ; sa hauteur
        //    dérive de la montée du panneau, donc de l'inclinaison signée.
        const backH = frontStrut + r.riseP;
        const backScale = backH / (frontStrut + rise);
        backMats.push(
          composeLocal(heel[0], heel[1], baseZ + backH / 2, rowAngleRad, Math.PI / 2, 0, 1, backScale, 1),
        );
        // 3. TRAVERSE BASSE HORIZONTALE — relie le pied avant au pied du montant, posée sur
        //    les deux platines : d'où z = baseZ + frontStrut, la hauteur exacte de la pile
        //    bordure + platine + demi-profilé.
        const crossScale = depthFootprint > 0 ? (2 * r.halfDepthP) / depthFootprint : 1;
        crossMats.push(
          composeLocal(axis[0], axis[1], baseZ + frontStrut, rowAngleRad, 0, 0, 1, crossScale, 1),
        );
        // 4. PLATINES acier plates (120 × 60 mm) boulonnées aux DEUX pieds, sur la bordure.
        const plateZ = baseZ + SOCLE_H_M + PLATINE_T_M / 2;
        plateMats.push(compose(foot[0], foot[1], plateZ, rowAngleRad, 0));
        plateMats.push(compose(heel[0], heel[1], plateZ, rowAngleRad, 0));
        // 5. SOCLES DISCONTINUS — un plot béton CARRÉ (30 × 30 × 20 cm) sous le pied AVANT,
        //    un sous le pied ARRIÈRE. Un plot de 30 cm pour un entraxe de ~1,15 m : la ligne
        //    de socles est franchement interrompue, comme sur les poses réelles TAQINOR.
        const socleZ = baseZ + SOCLE_H_M / 2;
        socleMats.push(compose(foot[0], foot[1], socleZ, rowAngleRad, 0));
        socleMats.push(compose(heel[0], heel[1], socleZ, rowAngleRad, 0));
      };
      // Bord AMONT de chaque tronçon contigu, les jointures internes, le bord AVAL : N+1 triangles
      // pour N panneaux — ACAL579 : seulement les jointures portantes quand une portée est SAISIE
      // sur le pan actif (jamais dans le visionneur client).
      const portee = isOtherZone ? null : porteeAppliquee(readOnly, ctx.activeArea?.()?.porteeEntrePieds);
      for (const row of rows.values()) poserTrianglesDeRangee(row, CONTIG_GAP_M, portee, addTriangle);
    }

    const panelIM = makeIM(panelGeo, panelMats, panelMatsArr, true, false);
    // UN InstancedMesh par TYPE de pièce (7 au plus en toit plat, 2 en pose affleurante) :
    // le nombre de draw-calls ne dépend pas du nombre de panneaux. Seules les bordures
    // béton reçoivent l'ombre — elles sont la seule pièce posée à même la dalle.
    const meshes = [
      panelIM,
      makeIM(jboxGeo, jboxMat, panelMatsArr, true, false),
      makeIM(railGeo, rackMat, railMats, true, false),
      makeIM(backGeo, rackMat, backMats, true, false),
      makeIM(crossGeo, rackMat, crossMats, true, false),
      makeIM(plateGeo, rackMat, plateMats, true, false),
      makeIM(socleGeo, socleMat, socleMats, true, true),
    ];
    for (const me of meshes) if (me) sceneRoot!.add(me);
    // CALX111 — étiquettes de NUMÉRO sur les modules rendus, lues depuis le document (jamais
    // depuis l'index du tableau). Bascule « Numéroter » éteinte par défaut ⇒ aucun objet ajouté.
    poserEtiquettesNumeros({ three: TROIS_ETIQUETTES, racine: sceneRoot, panId: ctx.activeAreaId, modules: panels, matrices: panelMatsArr, zoom: deps.map?.getZoom?.() ?? null, autreZone: isOtherZone, hote: ctx.dom.areasWindowEl, repeint: () => deps.map?.triggerRepaint?.() });

    // W88 — pick/highlight des panneaux : SEULEMENT pour la zone ACTIVE (non dim). On dote
    // l'InstancedMesh des panneaux d'un buffer instanceColor (tous blancs = teinte d'origine ;
    // MeshStandardMaterial multiplie sa couleur par instanceColor) pour pouvoir surligner un
    // panneau sans recréer le mesh, et on mémorise sur ctx le mesh + le mapping instance→cellule
    // afin que l'éditeur de disposition relie un panneau 3D à sa cellule de lattice.
    if (!isOtherZone) {
      if (panelIM) {
        panelIM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(panelCellIndices.length * 3).fill(1), 3);
        panelIM.instanceColor.needsUpdate = true;
      }
      ctx.activePanelMesh = panelIM;
      ctx.activePanelCellIndex = panelCellIndices;
      teinterAllees(ctx, panelIM, panelCellIndices); // CALX403 câblage
      if (ctx.affectationColoration || canal.accesActive()) rafraichirAffectation(); // ACAL286, ACAL1621 — mesh reconstruit : accès d'abord
    }

    // Zones NON actives : obstacles rendus en boîtes subduées (sans étiquette ni drag),
    // à leur vraie position relative. La zone active gère ses obstacles vivants ailleurs.
    // En VISIONNEUSE (autre pan non atténué), les mêmes boîtes prennent la teinte
    // « vive » de la zone active — l'unique différence, et elle est cohérente : le
    // client voit tous ses pans avec le même rendu.
    if (isOtherZone && plan.obstacles.length) {
      const cosLat = Math.cos(pack.origin[1] * DEG2RAD);
      for (const o of obstaclesSurLeToit(plan.obstacles, pansDuToit(ctx))) { // ACAL2143 — hors du toit : aucune boîte flottante
        const ox = (o.centerLng - pack.origin[0]) * DEG2M * cosLat + offX;
        const oy = (o.centerLat - pack.origin[1]) * DEG2M + offY;
        const tint = dim ? 0xc06464 : 0xff6b6b;
        // CAL66 — hauteur SAISIE, sinon le repli visuel ; ACAL1820 — assise sur la dalle et ombres (atelier ERP).
        const mesh = boiteObstacle(o, { x: ox, y: oy, murM: wallH, dessusDalleM: dessusDalle, teinte: tint, opacite: dim ? 0.3 : 0.42, opaciteAretes: dim ? 0.6 : 0.95, ombres: ombresObstacles(opts) });
        sceneRoot!.add(mesh);
      }
    }

    return { deck, deckMat, ring, dessusDalle };
  }

  /** W78 — bâtiment SUBDUÉ « nu » (sans panneaux) d'une zone qui n'a pas encore de
   *  `renderPlan` : une zone finie posée à 0 panneau (placedCount===0) est comptée dans
   *  les totaux mais n'aurait, sans cela, AUCUN mesh → elle disparaîtrait de la vue
   *  multi-zones (totaux et 3D en désaccord). On bâtit alors au moins son VOLUME depuis
   *  `vertices` (lng/lat → ENU relatif à l'origine active), même teinte subduée que les
   *  autres zones. Renvoie l'anneau ENU translaté (pour l'enveloppe d'ombre), ou null si
   *  le tracé n'a pas au moins 3 sommets. */
  function buildBareZoneRing(
    vertices: LngLat[],
    activeOrigin: LngLat,
    // CALX100 — hauteur d'extrusion de CE pan (saisie du document, sinon dessin). Absente
    // (appelant antérieur à CALX100) = hauteur de dessin, le rendu d'aujourd'hui.
    hauteurMurM: number = HAUTEUR_DESSIN_M,
    // ACAL1839 — pan EN PENTE sans panneaux (atelier ERP) : sa dalle inclinée et ses pignons, plus une boîte à toit plat.
    pente: { tiltDeg: number; azimuthDeg: number } | null = null,
  ): [number, number][] | null {
    if (vertices.length < 3) return null;
    const cosLat = Math.cos(activeOrigin[1] * DEG2RAD);
    const ring: [number, number][] = vertices.map(([lng, lat]) => [
      (lng - activeOrigin[0]) * DEG2M * cosLat,
      (lat - activeOrigin[1]) * DEG2M,
    ]);
    const wallH = hauteurMurM; // CALX100
    const shape = formeDuContour(ring)!; // ACAL1503 — même forme, garde « < 3 sommets » ci-dessus
    // Zone NON active sans panneaux : bâtiment subdué (même teinte que les autres zones).
    const enPente = atelierErp && pente != null && pente.tiltDeg > 0;
    const teintes = teintesBatiment(jeuScene(), enPente); // ACAL1839 — client : mêmes teintes que le pan actif
    const buildingMat = new THREE.MeshStandardMaterial({ color: teintes?.mur ?? 0x9aa3b4, roughness: 0.85, metalness: 0, transparent: !teintes, opacity: teintes ? 1 : 0.55, ...eclatPresentation(teintes?.mur) });
    const building = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: wallH, bevelEnabled: false }), buildingMat);
    building.receiveShadow = true;
    poserOmbreDesMurs(building, shape, wallH); // ACAL2042
    sceneRoot!.add(building);
    poserOuvertures(ring, wallH, teintes); // ACAL1839 (suite)
    // Dalle nue subduée posée sur le toit (lecture « toit plat sans panneaux »).
    const deckMat = new THREE.MeshStandardMaterial({ color: teintes?.dalle ?? 0x8b9099, roughness: 0.95, metalness: 0, transparent: !teintes, opacity: teintes ? 1 : 0.7 });
    if (!teintes) teintesDalle.poser(deckMat, 0x8b9099, racineSombre(racineTheme())); // ACAL1828
    const deck = new THREE.Mesh(new THREE.ShapeGeometry(shape), deckMat);
    deck.position.z = wallH + 0.02;
    deck.receiveShadow = true; deck.name = NOM_DALLE; // ACAL2143 — la surface où s'assoient les boîtes d'obstacle
    sceneRoot!.add(deck);
    if (enPente) {
      const egout = eaveUpSlopeCoord(ring, pente.azimuthDeg);
      const monte = (x: number, y: number) => pitchedDeckZ(x, y, egout, 0, pente.tiltDeg, pente.azimuthDeg);
      const pos = deck.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, monte(pos.getX(i), pos.getY(i)));
      deck.geometry.computeVertexNormals();
      const dessous = (x: number, y: number) => 0.02 + monte(x, y);
      const jupe = new THREE.Mesh(geometrieJupe(ring, dessous), new THREE.MeshStandardMaterial({
        color: teintes?.pignon ?? 0x9aa3b4, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, transparent: !teintes, opacity: teintes ? 1 : 0.55, ...eclatPresentation(teintes?.pignon) }));
      jupe.position.z = wallH;
      poserOmbreDeLaJupe(jupe, ring, dessous); // ACAL2069
      sceneRoot!.add(jupe);
    }
    return ring;
  }

  /** W107/CAL61 — (re)calcule le lift d'altitude de CHAQUE zone (id → m), recensant TOUS les
   *  pans (actif + autres avec renderPlan, plats ET en pente) dans la frame ENU de la zone
   *  active, puis appariant les pans connectés (`computeMixedAltitudeOffsets` : les pans en
   *  pente reçoivent EXACTEMENT le lift W107 d'avant, les pans plats accolés montent au niveau
   *  du dessous du toit en pente voisin). Pans isolés → 0. Appelée une fois en tête de
   *  renderScene ; lue par buildZoneMeshes via `ridgeLifts`. */
  function computeAllRidgeLifts(activeOrigin: LngLat, activePack: PackResult, activeTiltDeg: number, activeFlush: boolean) {
    ridgeLifts = new Map<string, number>();
    const cosLat = Math.cos(activeOrigin[1] * DEG2RAD);
    const entries: { id: string; pan: MixedRidgePan }[] = [];
    // Zone ACTIVE (offset nul) — plate ou en pente.
    entries.push({
      id: ctx.activeAreaId,
      pan: {
        ringENU: activePack.ringENU.map(([x, y]) => [x, y]),
        facingAzimuthDeg: activePack.azimuthDeg,
        tiltDeg: activeTiltDeg,
        pitched: activeFlush,
      },
    });
    // Autres zones avec un renderPlan (plates OU en pente), translatées dans la frame active.
    for (const a of ctx.areas) {
      if (a.id === ctx.activeAreaId) continue;
      const plan = a.renderPlan;
      if (!plan) continue;
      const offX = (plan.pack.origin[0] - activeOrigin[0]) * DEG2M * cosLat;
      const offY = (plan.pack.origin[1] - activeOrigin[1]) * DEG2M;
      entries.push({
        id: a.id,
        pan: {
          ringENU: plan.pack.ringENU.map(([x, y]) => [x + offX, y + offY]),
          facingAzimuthDeg: plan.pack.azimuthDeg,
          tiltDeg: plan.tiltDeg,
          pitched: plan.flush,
        },
      });
    }
    if (entries.length < 2) return; // pan isolé → aucun lift (rendu inchangé)
    const lifts = computeMixedAltitudeOffsets(entries.map((e) => e.pan));
    entries.forEach((e, i) => ridgeLifts.set(e.id, lifts[i]));
  }

  /** Re-dessine TOUTES les zones SAUF l'active, à leur vraie position relative (« toutes
   *  les zones empilées »). Pour chaque zone disposant d'un `renderPlan`, on calcule
   *  l'offset ENU entre son origine GPS et celle de la zone active, puis on construit ses
   *  meshes (subdués) via le MÊME chemin que la zone active. W78 — pour une zone SANS
   *  `renderPlan` mais finie (≥ 3 sommets), on bâtit au moins son volume nu depuis ses
   *  `vertices`, pour qu'une zone comptée à 0 panneau reste VISIBLE en 3D (parité totaux ↔
   *  vue). N'appelle JAMAIS disposeScene/setOrigin (propriété de renderScene). Renvoie les
   *  anneaux TRANSLATÉS des autres zones, pour étendre l'enveloppe d'ombre. No-op (→ [])
   *  tant qu'il n'y a qu'une zone ou qu'aucune autre n'est dessinable. */
  function appendOtherZones(activeOrigin: LngLat): [number, number][][] {
    if (!sceneRoot) return [];
    const rings: [number, number][][] = [];
    const cosLat = Math.cos(activeOrigin[1] * DEG2RAD);
    for (const a of ctx.areas) {
      if (a.id === ctx.activeAreaId) continue;
      if (a.renderPlan) {
        const plan = a.renderPlan;
        const offX = (plan.pack.origin[0] - activeOrigin[0]) * DEG2M * cosLat;
        const offY = (plan.pack.origin[1] - activeOrigin[1]) * DEG2M;
        // W107 — applique le lift de faîtière commune de cette zone (copie superficielle pour
        // ne pas muter le renderPlan stocké). 0 par défaut → rendu inchangé.
        // CALX100/101 — ce pan extrude la hauteur SAISIE de SON bâtiment (CAL59
        // `buildingId` → `buildings[]`), et porte le retrait d'acrotère réglé.
        const liftedPlan: ZoneRenderPlan = {
          ...plan,
          ridgeLiftM: ridgeLifts.get(a.id) ?? 0,
          batiment: batimentDuPan(ctx.batiments, a.buildingId), // CALX100
          parapetM: parapetReglM(), // CALX101
        };
        // VISIONNEUSE : `dim` false → ce pan est bâti avec les MÊMES matériaux que
        // le pan actif (verre, cadres, rails, châssis) ; `isOtherZone` reste true →
        // il ne touche pas la référence de pick et garde ses propres obstacles.
        const built = buildZoneMeshes(liftedPlan, offX, offY, !readOnly && jeuScene() === 'atelier', undefined, true); // ACAL1839 — client : tous les pans au même rendu
        rings.push(built.ring);
      } else {
        // W78 — pas de plan de rendu (zone finie à 0 panneau) : on dessine son volume nu.
        // CALX100 — à la hauteur SAISIE de son bâtiment, sinon la hauteur de dessin.
        const bare = buildBareZoneRing(
          a.vertices,
          activeOrigin,
          hauteurExtrusion(batimentDuPan(ctx.batiments, a.buildingId)).hauteurM, // CALX100
          a.roofType === 'flat' ? null : { tiltDeg: a.pitchDeg, azimuthDeg: a.facingAzimuthDeg }, // ACAL1839
        );
        if (bare) rings.push(bare);
      }
    }
    return rings;
  }

  /** CAL99 — mois en toutes lettres pour dire QUAND l'auto-ombrage commence. */
  const MONTHS_FR = [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
  ];

  /**
   * CAL86 — publie le pas inter-rangées APPLIQUÉ et la famille de pose. Le bloc est créé
   * s'il n'existe pas dans la page (aucune page à modifier) ; absent de tout DOM (harness
   * jsdom minimal), c'est un no-op. Le pas AFFICHÉ est exactement `grid.rowPitchM`, celui
   * qui a produit les rangées : changer l'inclinaison met donc à jour pas, compte et 3D
   * ensemble, parce qu'ils viennent du MÊME plan.
   */
  function publishRowPitch(grid: PanelGrid, tiltDeg: number, family: ConfigFamily, flush: boolean, azimuthDeg: number) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    let el = document.getElementById('rp9-row-pitch');
    if (!el) {
      const host = document.getElementById('rp9-setback-note')?.parentElement ?? document.getElementById('rp9-3d');
      if (!host) return;
      el = document.createElement('p');
      el.id = 'rp9-row-pitch';
      el.className = 'rp9-note';
      host.appendChild(el);
    }
    const d = publierPas(el, {
      rowPitchM: grid.rowPitchM,
      latitudeDeg: ctx.centroidLat, lieu: lieuDeRepli(ctx)?.libelle ?? null, // T4-X2-005 — le lieu de la simulation, nommé
      flush,
      configFamily: family,
    });
    let texte = `${d.label} Inclinaison appliquée : ${tiltDeg.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}°.`;
    // CAL99 — VÉRIFICATION de l'auto-ombrage sur la pose réellement posée (le pas est
    // calculé par formule ; ici on le MESURE, au même lancer de rayons que CAL94). Seule
    // la pose lestée inclinée plein sud est concernée : affleurante = rangées jointives,
    // est-ouest = chevrons dos à dos (autre géométrie, CAL167/CAL87).
    if (!flush && family === 'south' && grid.slopeLenM > 0 && tiltDeg > 0) {
      const r = rowSelfShading(ctx.centroidLat, {
        rowPitchM: grid.rowPitchM,
        panelSlopeLenM: grid.slopeLenM,
        tiltDeg,
        facingAzimuthDeg: azimuthDeg,
      });
      texte += r.firstShaded
        ? ` Auto-ombrage entre rangées : première occurrence vers ${MONTHS_FR[r.firstShaded.monthIndex]}, ` +
          `${Math.floor(r.firstShaded.hour)} h (soleil à ${r.firstShaded.sunElevationDeg.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}°) — ` +
          `${r.shadedHours} heure(s) concernée(s) dans l’année. Augmentez le pas pour repousser ce moment.`
        : ' Auto-ombrage entre rangées : aucun sur l’année échantillonnée, au pas appliqué.';
    }
    el.textContent = texte;
  }

  // — Rendu d'une config (Sud sur châssis OU Est-Ouest en chevrons). `flush` (V3,
  //   toit en pente) pose les panneaux AFFLEURANTS sur la pente : pas de châssis ni
  //   de lest, panneau couché à l'inclinaison du toit. flush=false ⇒ rendu toit plat
  //   octet pour octet identique à pro-5. —
  // ACAL1839 — la scène se reconstruit à l'entrée et à la sortie de la présentation (jeu de matériaux) ; caméra intacte.
  let derniereScene: Parameters<RenderSceneFn> | null = null;
  for (const sur of [surPresentation, surEtape]) sur(map, () => { if (derniereScene && atelierErp) renderScene(...derniereScene); }); // suites v2 — l'étape aussi
  function renderScene(pack: PackResult, grid: PanelGrid, tiltDeg: number, family: ConfigFamily, maxCount: number, flush = false, occupiedSet?: Set<number>) {
    derniereScene = [pack, grid, tiltDeg, family, maxCount, flush, occupiedSet];
    if (!sceneRoot || !sun) return;
    // W69 — un rendu SANS occupation explicite vient de l'optimiseur : on mémorise le
    // plan gagnant (pack/grid/tilt/family/flush) + le comptage optimal, pour pouvoir
    // re-rendre une disposition PERSONNALISÉE (occupation non contiguë) sur le MÊME plan.
    if (!occupiedSet) {
      ctx.layoutPlan = { pack, grid, tiltDeg, family, flush };
      ctx.layoutOptimalCount = Math.max(0, Math.min(grid.panels.length, Math.round(maxCount)));
      // Un rendu optimiseur = le PLAN a (peut-être) changé : la disposition personnalisée
      // courante n'a plus de sens (cellules différentes) → on la repart de l'optimum.
      ctx.layoutState = null;
      ctx.layoutSel = null;
    }
    // CAL86 — le pas inter-rangées EXISTE depuis toujours et pilote les rangées ; il
    // n'était simplement jamais affiché, et la famille de pose jamais nommée. On PUBLIE
    // ici le pas RÉELLEMENT appliqué par ce plan (`grid.rowPitchM`, la source unique) —
    // aucun second calcul de pas n'est introduit.
    publishRowPitch(grid, tiltDeg, family, flush, pack.azimuthDeg);
    setOrigin(pack.origin);
    ctx.sceneOrigin = pack.origin;
    ctx.obstacleMeshes.clear();
    // W88 — l'ancien InstancedMesh des panneaux va être libéré (disposeScene) : on oublie sa
    // référence + son mapping avant le re-rendu (buildZoneMeshes les ré-attribue pour la zone
    // active). Évite de garder un pick/highlight sur un mesh disposé.
    ctx.activePanelMesh = null;
    ctx.activePanelCellIndex = [];
    disposeScene();

    // CALX100 — la hauteur du pan ACTIF vient du bâtiment que son `buildingId` désigne
    // dans `buildings[]` (contrat CALX84) ; sans saisie, la hauteur de DESSIN annoncée.
    const batimentActif = batimentDuPan(ctx.batiments, ctx.activeArea()?.buildingId); // CALX100
    const wallH = hauteurExtrusion(batimentActif).hauteurM;

    // W69 — disposition personnalisée : si un ensemble d'index occupés est fourni, on
    // rend EXACTEMENT ces cellules (potentiellement non contiguës) ; sinon on garde le
    // comportement historique (les `maxCount` premières cellules du pavage).
    const drawnPanels = occupiedSet
      ? grid.panels.filter((_, i) => occupiedSet.has(i))
      : grid.panels.slice(0, Math.max(0, maxCount));

    // W107 — recense les pans EN PENTE connectés (active + autres) et calcule leur lift de
    // faîtière commune AVANT de bâtir les meshes (lu par buildZoneMeshes via `ridgeLifts`).
    computeAllRidgeLifts(pack.origin, pack, tiltDeg, flush);

    // Bâtiment + dalle + panneaux de la zone ACTIVE : MÊME chemin de construction que les
    // autres zones (buildZoneMeshes), à offset NUL et sans atténuation → octet pour octet
    // identique à avant. Les obstacles VIVANTS (tinte sélection + étiquette + drag) et la
    // photo satellite restent gérés ici car ils dépendent de l'état d'édition courant.
    const activePlan: ZoneRenderPlan = { pack, grid, tiltDeg, family, flush, count: drawnPanels.length, obstacles: ctx.obstacles, ridgeLiftM: ridgeLifts.get(ctx.activeAreaId) ?? 0, batiment: batimentActif, parapetM: parapetReglM() };
    const built = buildZoneMeshes(activePlan, 0, 0, false, occupiedSet);
    // Change B : pose la photo satellite (géo-alignée, détourée au tracé) sur la
    // face supérieure. L'origine de la scène sert à reprojeter les sommets en lng/lat.
    if (jeuScene() === 'atelier') applyRoofPhoto(built.deck, built.deckMat, pack.origin); // ACAL1839 — client : le toit à sa couleur

    // Obstacles marqués (Change C) : volume SEMI-TRANSPARENT à la VRAIE taille
    // (largeur E-O × longueur N-S), posé sur le toit, avec une arête visible — la
    // photo satellite dessous (le vrai climatiseur/cheminée) transparaît, ce qui
    // confirme que la boîte est bien posée dessus. Sélectionné → teinte or. Zone active
    // uniquement : étiquette de taille + enregistrement pour le glissé en direct.
    if (ctx.obstacles.length) {
      const cosLat = Math.cos(pack.origin[1] * DEG2RAD);
      for (const o of obstaclesSurLeToit(ctx.obstacles, pansDuToit(ctx))) { // ACAL2143 — hors du toit : aucune boîte flottante
        const ox = (o.centerLng - pack.origin[0]) * DEG2M * cosLat;
        const oy = (o.centerLat - pack.origin[1]) * DEG2M;
        const selected = o.id === ctx.selectedObsId;
        const tint = selected ? 0xf3cc66 : 0xff6b6b;
        // CAL66 — hauteur SAISIE, sinon le repli visuel ; ACAL1820 — assise sur la dalle, porte et reçoit les ombres (ERP).
        const boxH = o.heightM ?? OBSTACLE_BOX_H_M;
        const client = jeuScene() === 'presentation'; // ACAL1839 — au client : une cheminée en brique, sans cote
        const mesh = boiteObstacle(o, { x: ox, y: oy, murM: wallH, dessusDalleM: built.dessusDalle, teinte: client ? TEINTES_PRESENTATION.cheminee : tint, opacite: client ? 1 : selected ? 0.5 : 0.42, ombres: ombresObstacles(opts) });
        // Change B : taille affichée SUR la boîte, en 3D (plus de libellé « en
        // dessous » sur la carte). Enfant du mesh → suit la boîte au déplacement.
        // VISIONNEUSE : aucune étiquette de cote — c'est une aide au PLACEMENT
        // (l'obstacle lui-même reste visible, à sa vraie taille).
        if (!readOnly && !client) {
          mesh.add(coteBoite(dimsLabel(o))); // Lot 52 — posée face à l'écran à chaque image (poserCotesBoites)
        }
        sceneRoot.add(mesh);
        ctx.obstacleMeshes.set(o.id, mesh);
      }
    }

    // WJ19 — obstructions DÉDUITES des ombres tracées (arbres/immeubles voisins) :
    // volume gris translucide à sa VRAIE hauteur estimée, posé AU SOL (l'ombre a été
    // tracée au sol), qui PROJETTE une vraie ombre Three.js sur le bâtiment et les
    // panneaux — la preuve visuelle du dérate horaire. Liste vide → rendu inchangé.
    if (ctx.shadeObstructions.length) {
      const cosLat = Math.cos(pack.origin[1] * DEG2RAD);
      for (const o of ctx.shadeObstructions) {
        const ox = (o.base[0] - pack.origin[0]) * DEG2M * cosLat;
        const oy = (o.base[1] - pack.origin[1]) * DEG2M;
        const h = Math.max(0.5, o.heightM);
        const side = Math.max(0.6, o.halfWidthM * 2);
        const geo = new THREE.BoxGeometry(side, side, h);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x6b7280,
          metalness: 0,
          roughness: 0.9,
          transparent: true,
          opacity: 0.35,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(ox, oy, h / 2); // posé au sol (z = 0), pas sur le toit
        mesh.castShadow = true; // la vraie ombre portée Three.js
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: 0x8f9bb8, transparent: true, opacity: 0.8 }),
        );
        mesh.add(edges);
        sceneRoot.add(mesh);
      }
    }

    // CAL67 — objets d'ENVIRONNEMENT (arbres/bâtiments voisins posés hors contour) : un
    // arbre sans hauteur/diamètre saisi ne se dessine PAS (rien à montrer, jamais une
    // taille inventée) ; posé au SOL comme les obstructions déduites d'ombre ci-dessus,
    // il projette une vraie ombre Three.js. Liste vide/absente → rendu inchangé.
    if (ctx.environment?.length) {
      const cosLat = Math.cos(pack.origin[1] * DEG2RAD);
      for (const o of ctx.environment) {
        const diameterM = o.kind === 'arbre' ? o.crownDiameterM : (o.lengthM ?? o.widthM);
        if (!diameterM || diameterM <= 0 || !o.heightM || o.heightM <= 0) continue; // rien de saisi → rien à dessiner
        const ox = (o.centerLng - pack.origin[0]) * DEG2M * cosLat;
        const oy = (o.centerLat - pack.origin[1]) * DEG2M;
        const h = o.heightM;
        const isTree = o.kind === 'arbre';
        const geo = isTree
          ? new THREE.CylinderGeometry(diameterM / 2, diameterM / 2, h, 12)
          : new THREE.BoxGeometry(o.lengthM ?? diameterM, o.widthM ?? diameterM, h);
        const mat = new THREE.MeshStandardMaterial({
          color: isTree ? 0x3f7d4a : 0x8f9bb8,
          metalness: 0,
          roughness: 0.9,
          transparent: true,
          opacity: 0.55,
        });
        const mesh = new THREE.Mesh(geo, mat);
        if (isTree) mesh.rotation.x = Math.PI / 2; // cylindre THREE = axe Y, scène = axe Z « haut »
        mesh.position.set(ox, oy, h / 2); // posé au sol
        mesh.castShadow = true;
        sceneRoot.add(mesh);
      }
    }

    // W-MULTI : mémorise le plan de re-rendu de la zone ACTIVE pour que les AUTRES
    // zones puissent être re-dessinées (subduées) à leur vraie position relative.
    const aRec = ctx.activeArea();
    if (aRec) aRec.renderPlan = { pack, grid, tiltDeg, family, flush, count: drawnPanels.length, obstacles: ctx.obstacles.map((o) => ({ ...o })) };

    // — Soleil d'affichage (matin clair, élévation liée à la latitude) —
    // Bornes d'ombre = enveloppe de TOUTES les zones rendues (active + autres), pour que
    // l'ombre ne soit pas tronquée quand plusieurs zones coexistent. `appendOtherZones`
    // (appelée plus bas) ajoute les anneaux translatés des autres zones à cette liste.
    const shadowRings: [number, number][][] = [built.ring];
    const otherRings = appendOtherZones(pack.origin);
    for (const r of otherRings) shadowRings.push(r);
    const { minX, minY, maxX, maxY } = ringsBBox(shadowRings);
    const cxm = (minX + maxX) / 2;
    const cym = (minY + maxY) / 2;
    const span = Math.max(maxX - minX, maxY - minY, wallH) + 8;
    // Aucun « tapis » sombre : le fond satellite réel (les vrais environs) reste
    // visible autour du bâtiment, qui se lit comme un volume 3D posé dans son
    // contexte, son toit texturé sur le dessus (détouré au tracé). La photo du toit
    // (surélevée) et le sol viennent de la même imagerie source.
    cadreSoleil = { cx: cxm, cy: cym, z: wallH + 0.5, span: cadreOmbreClient(opts, span, shadowRings, wallH), lat: pack.origin[1] }; // W87 ; lot 8 : élargi au sol (confiance)
    poserSoleil(false); // lot 8 — le soleil seul (threeShared.ts::placerSoleilScene) : un pas de lecture ne rejoue que lui

    attacherCoucheElectrique(); // CALX219 câblage — la couche électrique revient sur la scène
    if (scene) poignees3d.poser(scene, !readOnly && ctx.closed ? ctx.vertices : [], pack.origin, wallH); // ACAL1185
    for (const m of [...construireMaillagesPose(ctx.surfacesPose, pack.origin, readOnly), ...solOmbreClient(opts, shadowRings, wallH)]) sceneRoot!.add(m); // CALX124 — surfaces de pose : volumes et ombres portées ; aucune surface ⇒ rien d'ajouté ; lot 8 — sol qui reçoit les ombres (lien de confiance)
    map.triggerRepaint();
  }

  /** Lot 8 — le SOLEIL seul (lumière, cadre d'ombre, ciel) à `ctx.sunDay`/`ctx.sunHour`, sans reconstruire un maillage. */
  function poserSoleil(repeindre = true) {
    if (!sun || !cadreSoleil) return;
    const lat = cadreSoleil.lat, realSun = sunDirection(lat, ctx.sunDay, ctx.sunHour); // W87 — le VRAI soleil
    if (cielSuitLeSoleil(readOnly, opts)) appliquerCiel(map, realSun.elevationDeg, lowEnd); // ACAL431 — ciel selon le soleil ; visionneuse standard et bas de gamme : inchangés
    placerSoleilScene(sun, cadreSoleil, { azimuthDeg: realSun.azimuthDeg, elevationDeg: realSun.elevationDeg });
    if (repeindre) map.triggerRepaint();
  }

  /** Réinitialise la photo de toit + la matrice modèle (« Effacer »/clearEditorState).
   *  Mêmes opérations qu'avant le split : libère la texture de toit, oublie sa clé et
   *  le matériau du deck, et remet la matrice modèle à null (la scène a déjà été vidée
   *  par disposeScene appelé par l'entrée). */
  function resetTextures() {
    roofTex?.dispose();
    roofTex = null;
    roofTexKey = '';
    deckMaterial = null;
    modelMatrix = null;
  }

  /**
   * PV31 — GAIN du surlignage. `instanceColor` MULTIPLIE la couleur diffuse, et la texture
   * d'un panneau photovoltaïque est quasi NOIRE (dégradé #0c0c0f→#050507, soit ~0,05 en
   * linéaire — voir `panelTexture.ts`). Une teinte « or » de 0,78 y donnait donc 0,05 × 0,78
   * ≈ 0,04 : un noir imperceptiblement plus chaud. C'est la raison RÉELLE pour laquelle le
   * fondateur ne voyait NI sa sélection, NI le clignotement rouge de refus — pas un problème
   * de CSP (la 3D est une couche WebGL Three.js, elle ne passe par aucun worker).
   *
   * On multiplie donc la teinte par ce gain pour repasser au-dessus du noir : 0,05 × 14 ≈ 0,66,
   * un or franchement lisible. Le rendu utilise ACESFilmicToneMapping (voir le renderer), qui
   * absorbe en douceur les valeurs > 1 du cadre alu — le panneau sélectionné « s'allume » au
   * lieu de se cramer. Les panneaux NON sélectionnés restent à 1 (teinte d'origine intacte).
   */
  const HIGHLIGHT_GAIN = GAIN_TEINTE_PANNEAU; // ACAL1408 — une définition, partagée avec la carte d'accès
  /** Teintes de surlignage, AVANT gain (lisibles telles quelles). */
  const TINT_SELECTED: [number, number, number] = [1.0, 0.78, 0.32]; // laiton
  const TINT_HOVER: [number, number, number] = [1.0, 0.92, 0.72]; // laiton clair
  const TINT_REFUSED: [number, number, number] = [1.0, 0.36, 0.32]; // rouge (refus)
  /** Applique une teinte gainée à l'instance `i`. */
  function setTint(col: THREE.InstancedBufferAttribute, i: number, tint: [number, number, number]) {
    col.setXYZ(i, tint[0] * HIGHLIGHT_GAIN, tint[1] * HIGHLIGHT_GAIN, tint[2] * HIGHLIGHT_GAIN);
  }

  /** W88 — surligne (or) l'instance de panneau dont la cellule de lattice est `cellIndex`,
   *  toutes les autres à la teinte du canal (carte d'accès, chaînes, sinon d'origine). `cellIndex`
   *  null → aucun panneau surligné (R26-4 : la carte d'accès reste). No-op sans mesh de panneaux. */
  function setPanelHighlight(cellIndex: number | null) {
    const mesh = ctx.activePanelMesh;
    if (!mesh || !mesh.instanceColor) return;
    const col = mesh.instanceColor as THREE.InstancedBufferAttribute;
    const map = ctx.activePanelCellIndex;
    ecrireTeintesPanneaux(col, map, canal.teinte(couleurAffectation), !readOnly); // R26-4 — sous le surlignage, la teinte du canal (carte d'accès, chaînes), jamais 1,1,1
    for (let i = 0; i < map.length; i++) {
      if (cellIndex != null && map[i] === cellIndex) setTint(col, i, TINT_SELECTED); // teinte laiton (GOLD) : panneau sélectionné/survolé bien visible.
    }
    col.needsUpdate = true;
    map3dRepaint();
  }

  /**
   * PV29 — surligne une SÉLECTION (plusieurs cellules) + le panneau SURVOLÉ, en un seul
   * passage sur le buffer d'instances. `setPanelHighlight` ci-dessus ne connaît qu'UNE
   * cellule : la sélection multiple / la rangée étaient donc invisibles en 3D (elles ne
   * vivaient que dans le mini-plan tactile). On garde `setPanelHighlight` intact (c'est
   * le chemin du survol seul, W88) et on ajoute CETTE fonction pour l'éditeur.
   *
   *  - `selected` : cellules de la sélection → laiton (GOLD), la même teinte que W88 ;
   *  - `hover`    : cellule survolée → laiton CLAIR (elle reste distinguable dans un
   *                 groupe déjà doré) ;
   *  - `refused`  : true → la sélection vire au ROUGE (refus visible d'un déplacement
   *                 impossible ; l'appelant la remet à sa teinte normale après un délai).
   * Tout le reste reprend la teinte du canal (R26-4). No-op sans mesh de panneaux.
   */
  function setPanelSelection(
    selected: readonly number[] | null,
    hover: number | null = null,
    refused = false,
  ) {
    const mesh = ctx.activePanelMesh;
    if (!mesh || !mesh.instanceColor) return;
    const col = mesh.instanceColor as THREE.InstancedBufferAttribute;
    const map = ctx.activePanelCellIndex;
    const sel = new Set(selected ?? []);
    // R26-4 — sous la sélection, la teinte du canal (carte d'accès, chaînes), jamais 1,1,1 : `renderCustomLayout` repeint ici
    ecrireTeintesPanneaux(col, map, canal.teinte(couleurAffectation), !readOnly);
    for (let i = 0; i < map.length; i++) {
      const cell = map[i];
      if (sel.has(cell)) {
        // ROUGE = refus (rien n'a bougé), sinon laiton (sélectionné).
        setTint(col, i, refused ? TINT_REFUSED : TINT_SELECTED);
      } else if (hover != null && cell === hover) {
        setTint(col, i, TINT_HOVER); // laiton clair = survol
      } // sinon : la teinte du canal, écrite juste avant (R26-4)
    }
    col.needsUpdate = true;
    map3dRepaint();
  }

  // Demande croisée (ACAL1621) — un canal, deux sources (canalTeinte.ts) : la carte d'accès allumée passe avant les chaînes.
  const canal = creerCanalTeinte((c) => {
    if (ctx.activePanelMesh?.instanceColor) ecrireTeintesPanneaux(ctx.activePanelMesh.instanceColor as THREE.InstancedBufferAttribute, ctx.activePanelCellIndex, c, !readOnly); // ACAL1408 / ACAL1515 (atelier seulement)
    poserEtiquettesChaines(c != null && c === derniereChaines); // ACAL1944 — les étiquettes suivent la teinte des chaînes
    map3dRepaint();
  });
  let derniereChaines: CouleurDe = null; // ACAL1944
  let groupeChaines: THREE.Group | null = null;
  /** ACAL1944 — « Chaîne n » au-dessus de chaque chaîne SERVIE du pan actif, tant que sa teinte est montrée (atelier). */
  function poserEtiquettesChaines(montrer: boolean) {
    if (groupeChaines) { groupeChaines.removeFromParent(); groupeChaines.traverse(disposeObject); groupeChaines = null; }
    const col = ctx.affectationColoration;
    const mesh = ctx.activePanelMesh;
    if (!montrer || !col || !mesh || !sceneRoot || jeuScene() !== 'atelier' || !montreALEtape(map, 'electrique') || !calqueElectriqueVisible(groupeElectrique)) return; // T4-X7-015 — case Électrique décochée : pas d'étiquette // suites v2 — maquette Électrique
    const ids = identifiantsModulesParCellule(ctx.activePanelCellIndex, clePanAffectation(ctx.areas.find((a) => a.id === ctx.activeAreaId), ctx.activeAreaId));
    const parChaine = new Map<string, ChaineAPoser & { points: [number, number, number][] }>();
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    ctx.activePanelCellIndex.forEach((cellule, i) => {
      const id = ids[cellule];
      const libelle = id ? col.labelByModule.get(id) : null;
      const couleur = id ? col.colorByModule.get(id) : null;
      if (!libelle || !couleur) return;
      const nom = libelle.charAt(0).toUpperCase() + libelle.slice(1);
      mesh.getMatrixAt(i, m);
      v.setFromMatrixPosition(m);
      if (!parChaine.has(nom)) parChaine.set(nom, { libelle: nom, couleur, points: [] });
      parChaine.get(nom)!.points.push([v.x, v.y, v.z]);
    });
    groupeChaines = etiquettesChaines([...parChaine.values()]);
    sceneRoot.add(groupeChaines);
  }
  const couleurAffectation = () => (derniereChaines = jeuScene() === 'presentation' || !calqueElectriqueVisible(groupeElectrique) ? null : couleurParAffectation(ctx.affectationColoration, ctx.activePanelCellIndex, clePanAffectation(ctx.areas.find((a) => a.id === ctx.activeAreaId), ctx.activeAreaId))); // ACAL1516
  /** WJ21 — teinte les instances de panneaux de la zone active par leur accès solaire ; `null` l'éteint (la teinte par
   *  chaîne revient, sinon la teinte d'origine). Réutilise le buffer instanceColor. */
  function setSolarAccessHeatmap(colorFor: CouleurDe) { canal.acces(colorFor, couleurAffectation); }

  /** CAL126 — MÊME écriture de buffer que `setSolarAccessHeatmap`, alimentée par la
   *  table d'affectation du serveur. Aucun nouveau mécanisme de rendu : on repasse par
   *  le canal existant, avec une autre source de vérité. */
  function setStringColoring(colorFor: CouleurDe) { canal.chaines(colorFor); }

  /** ACAL286 — la table servie (ctx.affectationColoration) appliquée au pan actif ; absente ⇒
   *  teinte d'origine (comportement d'avant). */
  function rafraichirAffectation() { canal.chaines(couleurAffectation()); }

  /** Repeint la scène 3D (déclenché après un changement de couleur d'instance). */
  function map3dRepaint() {
    map.triggerRepaint();
  }

  /** W115 / ACAL87 — instantané PNG de la scène 3D. Le renderer Three.js partage le
   *  canvas MapLibre (map.getCanvas()), donc toDataURL renvoie la carte + la 3D composées.
   *  La carte est créée SANS preserveDrawingBuffer : lire juste après triggerRepaint lisait
   *  un tampon déjà présenté (PNG 100 % transparent, preuve locale 379 626/379 626 pixels
   *  (0,0,0,0)). La lecture se fait donc dans le rappel `render` du rendu demandé
   *  (`capturerApresRendu`), et une image entièrement transparente rend null. */
  function snapshot(): Promise<string | null> {
    const canvas = renderer?.domElement ?? (glCanvas as HTMLCanvasElement | null) ?? null;
    if (!canvas || typeof canvas.toDataURL !== 'function') return Promise.resolve(null);
    const rendre = poignees3d.masquer(); // ACAL1185 — jamais de poignée dans une image
    return capturerApresRendu(map, canvas, lireRgbaCanvas).finally(rendre);
  }

  /**
   * CAL180 — rendu HORS ÉCRAN. On construit un renderer JETABLE sur son propre canvas
   * (jamais celui de MapLibre : le toucher ferait clignoter l'atelier), on rend la MÊME
   * scène avec la MÊME caméra — la matrice de projection de MapLibre ne dépend pas de la
   * résolution, donc le cadrage est identique, seulement plus fin — puis on dispose tout.
   * Le fond reste transparent : c'est la scène, pas une capture d'écran maquillée.
   */
  async function renderOffscreen(
    scale: number,
  ): Promise<{ blob: Blob; width: number; height: number; scale: number } | null> {
    if (glLost || !scene || !threeCamera) return null;
    const src = (renderer?.domElement ?? (glCanvas as HTMLCanvasElement | null)) ?? null;
    const target = hdTargetSize(src?.width ?? 0, src?.height ?? 0, scale);
    if (!target) return null;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    let off: THREE.WebGLRenderer | null = null;
    try {
      off = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      off.setSize(target.width, target.height, false);
      off.outputColorSpace = THREE.SRGBColorSpace;
      off.toneMapping = THREE.ACESFilmicToneMapping;
      off.toneMappingExposure = 1.05;
      off.shadowMap.enabled = true;
      off.shadowMap.type = THREE.PCFSoftShadowMap;
      const rendre = poignees3d.masquer(); // ACAL1185
      off.render(scene, threeCamera);
      rendre();
      const blob = await new Promise<Blob | null>((resolve) => {
        if (typeof canvas.toBlob !== 'function') {
          resolve(null);
          return;
        }
        canvas.toBlob((b) => resolve(b), 'image/png');
      });
      if (!blob) return null;
      return { blob, width: target.width, height: target.height, scale: target.scale };
    } catch {
      return null; // WebGL refusé/saturé : pas d'image, jamais une exception qui casse l'atelier
    } finally {
      off?.dispose();
    }
  }

  /** ACAL537 — exporte la racine de la scène (repère local, jamais Mercator) ; `null` si vide. */
  async function exporterSceneGltf(): Promise<{ blob: Blob } | null> {
    if (glLost || !sceneRoot || !sceneRoot.children.length) return null;
    try {
      return { blob: await groupeVersGlb(sceneRoot) };
    } catch {
      return null; // export refusé : pas de fichier, jamais une exception qui casse l'atelier
    }
  }

  // CALX219 câblage — l'atelier donne sa couche électrique à la scène ; la scène l'attache
  // tout de suite si elle existe déjà, et la ré-attache après chaque `renderScene`.
  function setCoucheElectrique(groupe: THREE.Object3D | null) {
    if (groupeElectrique && groupeElectrique !== groupe && groupeElectrique.parent === sceneRoot) {
      sceneRoot?.remove(groupeElectrique); // détaché, jamais disposé : il ne nous appartient pas
    }
    groupeElectrique = groupe;
    brancherCalqueElectrique(groupe, attacherCoucheElectrique, rafraichirAffectation); // T4-X7-015 — la case « Électrique » de Calques redit aussi les chaînes
  }

  /** ACAL1839 — le VOLUME de la maison d'après ses DONNÉES, connu avant le premier rendu : chaque sommet de pan à la
   *  hauteur de sa dalle (mur saisi ou de dessin + montée du plan incliné), et le haut de chaque obstacle saisi. */
  const volumeScene = (): [number, number, number][] => {
    if (!atelierErp) return [];
    const points: [number, number, number][] = [];
    for (const a of ctx.areas) {
      if (a.vertices.length < 3) continue;
      const [o0, o1] = a.vertices[0];
      const cos = Math.cos(o1 * DEG2RAD);
      const enu = ([lng, lat]: LngLat): [number, number] => [(lng - o0) * DEG2M * cos, (lat - o1) * DEG2M];
      const ring = a.vertices.map(enu);
      const mur = hauteurExtrusion(batimentDuPan(ctx.batiments, a.buildingId)).hauteurM;
      const enPente = a.roofType !== 'flat' && a.pitchDeg > 0;
      const egout = enPente ? eaveUpSlopeCoord(ring, a.facingAzimuthDeg) : 0;
      const dalle = ([x, y]: [number, number]) => mur + (enPente ? pitchedDeckZ(x, y, egout, 0, a.pitchDeg, a.facingAzimuthDeg) : 0);
      a.vertices.forEach((v, i) => points.push([v[0], v[1], dalle(ring[i])]));
      for (const o of a.id === ctx.activeAreaId ? ctx.obstacles : a.obstacles ?? []) {
        if (o.heightM) points.push([o.centerLng, o.centerLat, dalle(enu([o.centerLng, o.centerLat])) + o.heightM]);
      }
    }
    return points;
  };
  return { volumeScene, customLayer, disposeScene, setOrigin, appendOtherZones, renderScene, poserSoleil: () => poserSoleil(), resetTextures, setCoucheElectrique, setPanelHighlight, setPanelSelection, setSolarAccessHeatmap, setStringColoring, rafraichirAffectation, snapshot, renderOffscreen, exporterSceneGltf, positionsPoigneesEcran: poignees3d.ecran };
}

/* ════════════════════════════════════════════════════════════════════════════
   CAL89 — LE CHAMP AU SOL DANS L'ATELIER, POSÉ PAR LE MOTEUR ET PAR PERSONNE
   D'AUTRE.
   ----------------------------------------------------------------------------
   Constat : tout le tracé de l'atelier suppose un TOIT ; aucun mode terrain
   n'existe. Ce bloc ajoute le mode terrain SANS toucher une ligne du chemin
   toiture : c'est une construction géométrique PURE (plan du moteur en entrée,
   placements 3D en sortie), montée par la même scène, avec les mêmes boîtes.

   LA RÈGLE QUI GOUVERNE TOUT CE BLOC : le PAS INTER-RANGÉES N'EST PAS CALCULÉ
   ICI. Il est MESURÉ sur les rangées que le moteur a réellement posées
   (`plans[].rangees[].y0` consécutifs) — le moteur, lui, le tire de CAL88
   (`core/calepinage/surfaces/sol.py`, politique anti-ombrage à la latitude).
   Une seconde formule de pas côté client, c'est la garantie mathématique de
   deux champs qui divergent ; il n'y en a donc aucune. Moins de deux rangées
   ⇒ le pas n'est PAS mesurable, et on rend `null` plutôt qu'un chiffre.

   LE TAUX D'OCCUPATION (GCR) EST UNE SORTIE : emprises des tables RENDUES par
   le moteur ÷ surface du terrain TRACÉE. Jamais une saisie, jamais un objectif.

   LA PENTE DU TERRAIN EST SAISIE : l'altitude d'une table s'en déduit
   (z = hauteur libre + avancée × tan(pente)). Pente non renseignée ⇒ terrain
   horizontal, jamais une pente supposée.
   ══════════════════════════════════════════════════════════════════════════ */

/** CAL89 — une TABLE posée par le moteur (`plans[].tables[]`), en mètres. */
export interface TableMoteur {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  kit?: string;
}

/** CAL89 — une RANGÉE posée par le moteur (`plans[].rangees[]`). */
export interface RangeeMoteur {
  y0: number;
  modules?: number;
}

/** CAL89 — le plan d'UNE surface, tel que `POST /calepinage/moteur/pose/` le rend. */
export interface PlanMoteurSurface {
  surface?: string;
  modules?: number;
  tables?: readonly TableMoteur[];
  rangees?: readonly RangeeMoteur[];
}

export interface OptionsChampPose {
  /** Inclinaison des tables (degrés), SAISIE. */
  tiltDeg: number;
  /** Pente du terrain (degrés), SAISIE. Absente/nulle → terrain horizontal. */
  penteTerrainDeg?: number | null;
  /** Hauteur libre sous la structure (m), SAISIE. Absente → tables au sol. */
  hauteurLibreM?: number | null;
  /** Surface du terrain tracée (m²) — dénominateur du taux d'occupation. */
  aireTerrainM2?: number | null;
}

/** CAL89 — une table placée dans la scène (repère local du moteur, mètres). */
export interface TablePlacee {
  cx: number;
  cy: number;
  largeurM: number;
  profondeurM: number;
  /** Altitude du pied de la table (m) : hauteur libre + pente du terrain. */
  z: number;
  inclinaisonRad: number;
  kit: string | null;
}

export interface ChampPose {
  tables: TablePlacee[];
  /** Modules POSÉS, tels que le moteur les compte (jamais recomptés ici). */
  modules: number | null;
  /** Pas inter-rangées MESURÉ sur le plan du moteur (m), `null` si non mesurable. */
  pasInterRangeeM: number | null;
  /** Emprise totale des tables rendues par le moteur (m²). */
  empriseTablesM2: number;
  /** Taux d'occupation du sol — SORTIE. `null` si la surface du terrain manque. */
  tauxOccupation: number | null;
  /** Ce qui n'a pas pu être mesuré, dit plutôt que comblé. */
  nonMesure: string[];
}

const POSE_DEG2RAD = Math.PI / 180;

/**
 * CAL89 — le pas inter-rangées MESURÉ sur les rangées du moteur (m).
 *
 * On prend le plus petit écart entre deux `y0` consécutifs DISTINCTS : c'est
 * l'entraxe appliqué par le moteur. Moins de deux rangées distinctes ⇒ `null`
 * (non mesurable), jamais une valeur de remplacement.
 */
export function pasInterRangeeMesure(rangees: readonly RangeeMoteur[] | undefined): number | null {
  const y = Array.from(
    new Set((rangees ?? []).map((r) => r?.y0).filter((v): v is number => Number.isFinite(v))),
  ).sort((a, b) => a - b);
  if (y.length < 2) return null;
  let min = Infinity;
  for (let i = 1; i < y.length; i++) min = Math.min(min, y[i] - y[i - 1]);
  return Number.isFinite(min) && min > 0 ? min : null;
}

/**
 * CAL89 — construit le champ (tables placées + chiffres de sortie) À PARTIR du
 * plan rendu par le moteur. Aucun pavage, aucun pas, aucun compte n'est
 * (re)calculé ici : cette fonction PLACE, elle ne décide pas.
 */
export function construireChampPose(
  plan: PlanMoteurSurface | null | undefined,
  opts: OptionsChampPose,
): ChampPose {
  const nonMesure: string[] = [];
  const tablesMoteur = plan?.tables ?? [];
  const inclinaisonRad = (Number.isFinite(opts.tiltDeg) ? opts.tiltDeg : 0) * POSE_DEG2RAD;
  const penteDeg = Number.isFinite(opts.penteTerrainDeg as number)
    ? (opts.penteTerrainDeg as number)
    : null;
  if (penteDeg === null) nonMesure.push('pente du terrain non renseignée : terrain rendu horizontal');
  const tanPente = penteDeg === null ? 0 : Math.tan(penteDeg * POSE_DEG2RAD);
  const hauteurLibre = Number.isFinite(opts.hauteurLibreM as number)
    ? (opts.hauteurLibreM as number)
    : 0;

  // Le pied du terrain : la rangée la plus « basse » du plan sert d'altitude 0.
  let yRef = Infinity;
  for (const t of tablesMoteur) if (Number.isFinite(t?.y0)) yRef = Math.min(yRef, t.y0);
  if (!Number.isFinite(yRef)) yRef = 0;

  let empriseTablesM2 = 0;
  const tables: TablePlacee[] = [];
  for (const t of tablesMoteur) {
    if (!t || ![t.x0, t.x1, t.y0, t.y1].every((v) => Number.isFinite(v))) continue;
    const largeurM = Math.abs(t.x1 - t.x0);
    const profondeurM = Math.abs(t.y1 - t.y0);
    empriseTablesM2 += largeurM * profondeurM;
    const cy = (t.y0 + t.y1) / 2;
    tables.push({
      cx: (t.x0 + t.x1) / 2,
      cy,
      largeurM,
      profondeurM,
      z: hauteurLibre + (cy - yRef) * tanPente,
      inclinaisonRad,
      kit: typeof t.kit === 'string' ? t.kit : null,
    });
  }
  if (!tables.length) nonMesure.push('aucune table rendue par le moteur');

  const pasInterRangeeM = pasInterRangeeMesure(plan?.rangees);
  if (pasInterRangeeM === null) {
    nonMesure.push('pas inter-rangées non mesurable (moins de deux rangées posées)');
  }

  const aire = Number.isFinite(opts.aireTerrainM2 as number) ? (opts.aireTerrainM2 as number) : null;
  let tauxOccupation: number | null = null;
  if (aire !== null && aire > 0 && tables.length) tauxOccupation = empriseTablesM2 / aire;
  else nonMesure.push('taux d’occupation non calculable (surface du terrain manquante)');

  return {
    tables,
    modules: Number.isFinite(plan?.modules as number) ? (plan?.modules as number) : null,
    pasInterRangeeM,
    empriseTablesM2,
    tauxOccupation,
    nonMesure,
  };
}

/* ════════════════════════════════════════════════════════════════════════════
   CAL91 — L'OMBRIÈRE (CARPORT) EST UNE SURFACE DE POSE, PAS UN OUVRAGE CHIFFRÉ.
   ----------------------------------------------------------------------------
   Constat : rien dans le dépôt ne traitait l'ombrière (grep `carport|ombrière` :
   zéro) alors que c'est une demande courante des clients tertiaires. Elle pave
   comme un toit incliné et se totalise avec le reste du site — donc elle
   réutilise TELLE QUELLE la construction de CAL89 : le plan vient du moteur,
   l'atelier le place.

   CE QUI CHANGE PAR RAPPORT AU SOL, ET RIEN D'AUTRE : la HAUTEUR LIBRE. Au sol,
   une hauteur absente vaut 0 — c'est le sol, et c'est juste. Sous une ombrière,
   une hauteur absente ne vaut RIEN : on ne pose pas une couverture à une
   hauteur supposée. `construireOmbriere` refuse donc de deviner : la couverture
   reste à 0 et le manque est DIT (`nonMesure`), jamais comblé.

   AUCUNE CHARGE, AUCUNE STRUCTURE : ni descente de charges, ni section de
   poteau, ni masse. Ce bloc place des tables ; il ne dimensionne aucun ouvrage
   (la tâche l'exige explicitement, et un test relit la source pour le tenir).
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * CAL91 — le champ d'une OMBRIÈRE, posé à sa hauteur libre SAISIE.
 *
 * Hauteur libre absente ⇒ la couverture n'est pas levée (z = pente du terrain
 * seule) et `nonMesure` le dit : une ombrière sans hauteur mesurée n'est pas
 * une ombrière à 2,50 m « par défaut ».
 */
export function construireOmbriere(
  plan: PlanMoteurSurface | null | undefined,
  opts: OptionsChampPose,
): ChampPose {
  const hauteurConnue = Number.isFinite(opts.hauteurLibreM as number)
    && (opts.hauteurLibreM as number) > 0;
  const champ = enMotsDOmbriere(construireChampPose(plan, {
    ...opts,
    hauteurLibreM: hauteurConnue ? opts.hauteurLibreM : 0,
  }));
  if (hauteurConnue) return champ;
  return {
    ...champ,
    nonMesure: [
      ...champ.nonMesure,
      'hauteur libre non renseignée : la couverture n’est pas levée (aucune hauteur supposée)',
    ],
  };
}

/* ════════════════════════════════════════════════════════════════════════════
   CAL106 — GRANDS CHAMPS : L'INSTANCIATION ET LE TRI DE VISIBILITÉ, MESURABLES.
   ----------------------------------------------------------------------------
   La borne de cette tâche porte sur le COÛT PUR — construire le plan, préparer
   les matrices d'instances, trier ce qui est visible — et JAMAIS sur le rendu
   WebGL, que vitest/jsdom ne mesure pas et qu'un seuil chiffré décrirait donc
   en mentant.

   Ces trois fonctions sont exactement cette part mesurable :
     * `matricesInstanciees` remplit UN tableau typé de 16 flottants par table
       (la matrice de transformation que `InstancedMesh.instanceMatrix` attend),
       sans créer un seul objet Three ;
     * `tablesVisibles` élague par emprise rectangulaire (culling) — la part
       hors cadre n'a aucune raison d'être instanciée ;
     * `plafonnerSelection` borne une sélection de masse.

   ZÉRO CHIFFRE DE CALEPINAGE N'Y CHANGE : rien ici ne pave, ne compte ni ne
   décide. Ce sont des transformations de présentation.
   ══════════════════════════════════════════════════════════════════════════ */

/** Emprise rectangulaire (mètres, repère du moteur) pour l'élagage. */
export interface CadreVisible {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

/**
 * CAL106 — les matrices d'instances des tables, en UN tableau typé (16 flottants
 * par table, colonne-majeur, la convention de Three). Aucun objet intermédiaire
 * n'est alloué : c'est la partie du coût qu'un grand champ fait exploser.
 *
 * Rotation autour de l'axe X (l'inclinaison de la table), mise à l'échelle par
 * l'emprise de la table, translation au centre posé.
 */
export function matricesInstanciees(tables: readonly TablePlacee[]): Float32Array {
  const out = new Float32Array(tables.length * 16);
  for (let i = 0; i < tables.length; i++) {
    const t = tables[i];
    const c = Math.cos(t.inclinaisonRad);
    const s = Math.sin(t.inclinaisonRad);
    const o = i * 16;
    // Colonne 0 : X mis à l'échelle de la largeur.
    out[o] = t.largeurM; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 0;
    // Colonne 1 : Y tourné de l'inclinaison, à l'échelle de la profondeur.
    out[o + 4] = 0; out[o + 5] = t.profondeurM * c; out[o + 6] = t.profondeurM * s; out[o + 7] = 0;
    // Colonne 2 : Z tourné de l'inclinaison.
    out[o + 8] = 0; out[o + 9] = -s; out[o + 10] = c; out[o + 11] = 0;
    // Colonne 3 : translation au centre posé.
    out[o + 12] = t.cx; out[o + 13] = t.cy; out[o + 14] = t.z; out[o + 15] = 1;
  }
  return out;
}

/**
 * CAL106 — indices des tables dont l'emprise INTERSECTE le cadre (culling).
 * Une table à cheval sur le bord est GARDÉE : élaguer ce qui se voit à moitié
 * ferait clignoter le champ au moindre déplacement de caméra.
 */
export function tablesVisibles(
  tables: readonly TablePlacee[],
  cadre: CadreVisible,
): Uint32Array {
  const gardes = new Uint32Array(tables.length);
  let n = 0;
  for (let i = 0; i < tables.length; i++) {
    const t = tables[i];
    const demiX = t.largeurM / 2;
    const demiY = t.profondeurM / 2;
    if (t.cx + demiX < cadre.xMin || t.cx - demiX > cadre.xMax) continue;
    if (t.cy + demiY < cadre.yMin || t.cy - demiY > cadre.yMax) continue;
    gardes[n++] = i;
  }
  return gardes.subarray(0, n);
}

/**
 * CAL106 — PLAFOND DE SÉLECTION : au-delà, une sélection de masse coûte plus
 * cher à surligner qu'elle ne rend service. On garde les `plafond` premiers, et
 * on RETOURNE le nombre écarté pour que l'appelant le DISE — jamais une
 * sélection silencieusement tronquée.
 */
export function plafonnerSelection(
  indices: readonly number[],
  plafond: number,
): { retenus: number[]; ecartes: number } {
  if (!Number.isFinite(plafond) || plafond < 0 || indices.length <= plafond) {
    return { retenus: indices.slice(), ecartes: 0 };
  }
  return { retenus: indices.slice(0, plafond), ecartes: indices.length - plafond };
}
