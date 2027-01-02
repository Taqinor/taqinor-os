/**
 * Contexte partagé qui ponte la fermeture (« god closure ») de
 * `initRoofToolPro8` vers les modules roofPro11 extraits (split modulaire
 * 2026-06-20). Chaque champ d'état MUTABLE est exposé par accesseur
 * (get/set) afin que le code resté dans `roof-tool-pro11.ts` continue d'utiliser
 * ses `let` bruts tandis que les modules extraits lisent/écrivent via `ctx.*` —
 * comportement INCHANGÉ.
 *
 * L'interface grandit module par module ; on n'ajoute ici QUE ce qu'un module
 * extrait référence réellement.
 */
import * as THREE from 'three';
import type * as maplibregl from 'maplibre-gl';
import { type SvgBox, type ProductionScope, type ProductionSource } from '../../lib/productionWindow';
import { type SpecificDateProfile, type ScaledProduction, type PerKwcProduction } from '../../lib/productionEngine';
import { type LngLat } from '../../lib/roof';
import { type Obstacle } from '../../lib/obstacles';
import { type LiveSolveResult } from '../../lib/estimatorBrainV7';
import { type PitchedLiveResult, type PitchedLayoutAxis, type PitchedMarginAxis } from '../../lib/estimatorBrainV8';
import { type Recommendation, type ConfigFamily } from '../../lib/estimatorBrainV2';
import { type PitchedRecommendation } from '../../lib/estimatorBrainV3';
import { type MatrixSortKey, type MatrixV6Result } from '../../lib/estimatorBrainV6';
import { type Appliance, type HourlyCurve } from '../../lib/applianceConsumption';
import { type ChargeAvenir } from './chargesAvenir';
import { type LayoutState } from '../../lib/layoutVariability';
import { type FreeLayoutState, type FreeMargins } from '../../lib/freeLayout';
import { type ShadeObstruction } from '../../lib/shadingEngine';
import { type Measurement } from './mesureUi';
import { type EnvironmentObject } from './environment';
import { type ExclusionZone, type ExclusionNature } from './zones';
import { type Batiment } from './batiment';
import { type PoseLibreFigee } from './freeMode';
import {
  type InitOptions,
  type RoofType,
  type AreaRecord,
  type LayoutPlan,
  type TiltMode,
  type OrientMode,
  type AzimuthMode,
  type MarginMode,
} from './types';

/** Axes que l'utilisateur a explicitement épinglés (toit plat) — ref STABLE. */
export type PinnedAxis = 'family' | 'tilt' | 'orient' | 'azimuth' | 'margin';
/** Sélection d'affichage des puces (miroir du gagnant courant / des verrous). */
export interface SelState {
  family: ConfigFamily;
  tilt: TiltMode;
  orient: OrientMode;
  azimuth: AzimuthMode;
  margin: MarginMode;
}
/** Verrous pose/marge du toit en pente (W35) — ref STABLE (objet muté en place). */
export interface PitchedLocks {
  layout?: PitchedLayoutAxis;
  margin?: PitchedMarginAxis;
}

/** Références DOM partagées avec les modules extraits (sous-ensemble du DOM du
 * builder ; chaque champ peut être null — le harness jsdom ne fournit pas tout). */
export interface CtxDom {
  // — « Plusieurs zones » —
  addAreaBtn: HTMLButtonElement | null;
  areasWindowEl: HTMLElement | null;
  areasListEl: HTMLElement | null;
  areasTotalPanelsEl: HTMLElement | null;
  areasTotalKwcEl: HTMLElement | null;
  areasTotalProdEl: HTMLElement | null;
  areasTotalSavingsEl: HTMLElement | null;
}

export interface Ctx {
  // — Options d'initialisation (figées au boot) —
  readonly opts: InitOptions;

  // — Constantes de rendu graphes (figées au boot) —
  readonly svgBox: SvgBox;

  // — Références DOM (figées au boot) —
  readonly dom: CtxDom;

  // — Géométrie du tracé courant (mutable) —
  /** Sommets lng/lat du tracé du toit actif. */
  vertices: LngLat[];
  /** Le tracé de la zone active est-il fermé ? */
  closed: boolean;
  /** Obstacles (zones d'exclusion) de la zone active. */
  obstacles: Obstacle[];
  /** Centroïde lng/lat du tracé fermé. */
  centroid: LngLat;

  // — Obstacles : sélection + glissé-dessin + glissé-déplacement (mutable) —
  /** Identifiant de l'obstacle sélectionné, ou null. */
  selectedObsId: string | null;
  /** Le mode « ajout d'obstacle » est-il actif ? */
  obstacleMode: boolean;
  /** Glissé-dessin d'un obstacle en cours (point de départ) ou null. */
  drawStart: { lngLat: LngLat; point: maplibregl.Point } | null;
  /** Un glissé-dessin est-il en cours ? */
  drawing: boolean;
  /** Ignorer le « click » de synthèse émis après un glissé. */
  suppressClick: boolean;
  /** Dernier point pointé pendant un glissé-dessin (replis tactile). */
  lastDraw: LngLat | null;
  /** Glissé-déplacement d'un obstacle existant (delta lng/lat) ou null. */
  moveObs:
    | { id: string; startLng: number; startLat: number; centerLng: number; centerLat: number; moved: boolean }
    | null;
  /** W92 — glissé-déplacement d'un SOMMET du tracé (index + delta lng/lat) ou null. */
  moveVertex:
    | { idx: number; startLng: number; startLat: number; vLng: number; vLat: number; moved: boolean }
    | null;

  // — Scène 3D partagée avec le déplacement d'obstacle en direct —
  /** Meshes 3D des obstacles, par id (ref STABLE — Map remplie par renderScene). */
  readonly obstacleMeshes: Map<string, THREE.Mesh>;
  /** Origine ENU de la scène 3D courante (lng/lat du pack actif). */
  sceneOrigin: LngLat;
  /** W88 — InstancedMesh des panneaux de la zone ACTIVE (rempli par renderScene) pour le
   *  pick/highlight 3D, ou null. */
  activePanelMesh: THREE.InstancedMesh | null;
  /** W88 — mapping instance i → index de cellule de la lattice (ordre des panneaux posés
   *  rendus), pour relier un panneau 3D survolé/tapé à sa cellule (highlight + suppression). */
  activePanelCellIndex: number[];

  // — Type/pente/face du toit actif (mutable) —
  roofType: RoofType;
  pitchDeg: number;
  facingAzimuthDeg: number;
  /** W106 — la face du pan actif a-t-elle été fixée À LA MAIN (override par zone) ? */
  facingManual: boolean;
  /** W109 — débord panneaux autorisé au-delà de la rive (m), saisi par l'utilisateur. 0 par
   *  défaut → calepinage/solve inchangés. Change la CAPACITÉ géométrique, jamais le cap besoin. */
  overhangM: number;
  /** CAL102 — mesures posées sur le pan actif (distance/surface/angle), persistables avec le
   *  calepinage. Optionnel : un `ctx` antérieur à CAL102 n'en porte pas — `createMesureUi`
   *  l'initialise à la première pose (`ensure()`), jamais lu en aveugle. */
  measurements?: Measurement[];
  /** ACAL593 — repères de chantier (clé racine `reperesChantier`, contrat ACAL599) ; absent/[] ⇒ aucune clé. */
  reperesChantier?: import('./reperesChantier').RepereChantier[];
  /** CAL100 — photographie TOUT l'atelier (tracé/obstacles/zones/pose) pour l'annuler/
   *  rétablir GÉNÉRALISÉ. `createLayoutEditor` s'auto-enregistre ici à sa construction (le
   *  seul module qui possède l'historique) ; `obstaclesUi.ts`/toute autre mutation l'appelle
   *  AVANT de muter `ctx` pour que le geste devienne annulable. Optionnel : absent (layout
   *  editor pas encore monté, ou tests unitaires isolés) → no-op, comportement inchangé. */
  pushWorkshopHistory?: () => void;
  /** P101-00 — jette la dernière photo d'« Annuler » (glissé repris par un second doigt). */
  jeterPhotoAtelier?: () => void;
  /** P102-01 — retire des panneaux du pan ouvert (annulable, jamais le pan entier) et redessine la pose : posé par
   *  `createLayoutEditor`, lu par `panneauxEnDouble.ts`. */
  poseALaMain?: { retirer: (rangs: readonly number[]) => number; redessiner: () => void };
  /** Dalle vivante — repose la dalle grise (et le volume du bâtiment) du pan actif sur `vertices`, sans re-pavage :
   *  posé par la scène 3D (`dalleVivante.ts`), appelé à chaque pas du glissé d'un coin. Absent = rien. */
  dalleSuitContour?: () => void;
  /** ACAL413 — montre le bandeau « <message> — Annuler » (posé par l'atelier ; absent = rien). */
  bandeauAnnuler?: (message: string) => void;
  /** ACAL1901 — Annuler / Rétablir « comme Ctrl+Z » (restauration + redessin + statut), posés par
   *  `annulerAtelier.ts` ; les boutons de la barre les appellent hors mode disposition. Absent = undo seul. */
  annulerGeste?: { annuler: () => boolean; retablir: () => boolean };
  /** CAL75 — écart LATÉRAL entre panneaux d'une même rangée EN POSE OPTIMISÉE (m), saisi par
   *  la société. Optionnel : absent/non fini → PANEL_SIDE_GAP_M (2 cm, valeur d'étude),
   *  calepinage identique à aujourd'hui. Un `ctx` antérieur à CAL75 ne porte pas ce champ —
   *  jamais lu en aveugle (même garde que `freeMargins`, cf. layoutEditor.ts `margins()`).
   *  Jusqu'ici réglable SEULEMENT en placement libre (freeMargins). */
  colGapM?: number;
  /** CAL75 — écart SUPPLÉMENTAIRE entre rangées EN POSE OPTIMISÉE (m), AU-DESSUS du pas
   *  minimal anti-ombrage (jamais réduit — la physique reste tenue). Optionnel : absent/0 →
   *  calepinage identique à aujourd'hui. */
  rowGapExtraM?: number;
  // — R105-12 : réglages de pose qui vivaient dans des fermetures privées, invisibles d'Annuler / Rétablir —
  /** CAL87 — faîtage et écart entre chevrons de l'est-ouest SAISIS (m) ; `null`/absent = valeur par défaut affichée. */
  ewRidgeGapM?: number | null;
  ewInterTentGapM?: number | null;
  /** CAL105 — priorité de remplissage choisie (absente = « Aucune ») et le décalage de pavage qu'elle a donné. */
  prioriteRemplissage?: import('./optimizer').PrioriteRemplissage;
  decalageRemplissage?: import('./reglagesPose').DecalageRemplissage;
  /** W106 — la face courante vient-elle d'être déduite d'un pan voisin ? Pilote la note de face. */
  facingAutoInferred?: boolean;
  /** Dernière carte peinte, et la ligne de comparaison affichée (`null` = la pose du solveur vivant). */
  carteAffichee?: (import('./types').CardData & { factureInconnue: boolean; sourceLabel?: string }) | null;
  configAffichee?: import('./types').RenderConfigOpts | null;
  /** Le geste de réglage en cours (`gesteReglage.ts`) : sa photo d'avant, empilée au plus une fois. */
  gesteReglage?: import('./gesteReglage').GesteReglage | null;

  // — Besoin « panneaux nécessaires » de la zone active (mutable) —
  neededPanels: number;
  neededAuto: boolean;
  /**
   * L2 — vrai dès que le boot a hydraté depuis un DEVIS (ou une affaire AO), figé pour
   * toute la session d'édition (jamais réinitialisé par un nouveau tracé/zone). Sert de
   * garde-fou : « panneaux nécessaires » à 0 en mode devis est une CIBLE VENDUE (le devis
   * ne porte aucune ligne panneau), jamais une invite au remplissage-au-mieux — voir
   * optimizer.ts `placedFor`/`buildPitchedLocks`. En mode LEAD/estimateur (false), 0
   * garde le comportement historique (remplir ce qui tient). Read-only depuis les modules
   * consommateurs : seul roof-tool-pro11.ts (l'hydratation) l'écrit. */
  readonly devisMode: boolean;
  /**
   * CAL37 — en mode document (`devisMode`), ce document porte-t-il une cible VENDUE ?
   * Vrai pour un devis/une affaire AO (comportement L2 inchangé : besoin nul = zéro
   * vendu, on ne pose rien). Faux pour un CALEPINAGE sans devis lié : il n'y a aucune
   * vente derrière, donc un besoin nul veut dire « aucune cible », et l'optimiseur pose
   * ce qui tient. Read-only : seul roof-tool-pro11.ts (l'hydratation) l'écrit. */
  readonly cibleVendue: boolean;
  /** R2-13 — le nombre de panneaux du DEVIS lié (`null` = aucun compte) : lu à l'hydratation (roof-tool-pro11.ts) et relu par `majChiffrage` (optimizer.ts). */
  panneauxDevis?: number | null;

  // — Recommandation/optimum courant + flag « caler sur la reco » (mutable) —
  rec: Recommendation | null;
  useRecommended: boolean;
  /** Recommandation pente courante (V3) — partagée avec l'optimiseur pente. */
  pitchedRec: PitchedRecommendation | null;

  // — Sélection/verrous de l'optimiseur (partagés avec les handlers DOM de l'entrée) —
  /** Miroir d'affichage des puces (gagnant courant / valeurs verrouillées). */
  sel: SelState;
  /** Axes épinglés (toit plat) — Set à ref STABLE, muté en place. */
  readonly pinned: Set<PinnedAxis>;
  /** Verrous pose/marge (toit en pente) — objet à ref STABLE, muté en place. */
  readonly pitchedLocks: PitchedLocks;

  // — Affinages PVGIS (rendement par kWc), partagés entrée ↔ optimiseur (mutable) —
  /** Rendement PVGIS (kWh/kWc/an) du plan plat recommandé, ou null = repli table. */
  pvgisPerKwc: number | null;
  /** Rendement PVGIS (kWh/kWc/an) du plan en pente (pose « building »), ou null. */
  pitchedPvgisPerKwc: number | null;

  // — Caches PVGIS (refs STABLES, vidés par l'entrée, lus/écrits par l'optimiseur) —
  /** Cache production (kWh) par config plate — clé lat,lon|famille|tilt|azimut. */
  readonly pvgisCache: Map<string, number | null>;
  /** Cache rendement spécifique (kWh/kWc/an) par (tilt|aspect), pose 'free'. */
  readonly v4YieldCache: Map<string, number | null>;
  /** Cache rendement spécifique (kWh/kWc/an) par (pente|face), pose 'building'. */
  readonly pitchedYieldCache: Map<string, number | null>;

  // — Résultats vivants des optimiseurs (mutable) —
  liveResult: LiveSolveResult | null;
  pitchedLiveResult: PitchedLiveResult | null;

  // — V6 MATRICE (toit plat) : balayage complet + tri/filtre (mutable) —
  matrixResult: MatrixV6Result | null;
  /** Lot 69 (D4) — panneaux que le remplissage AUTOMATIQUE pose sur ce toit ; `undefined` = pas encore résolu. */
  poseAuto?: number;
  matrixSort: { key: MatrixSortKey; dir: 'asc' | 'desc' };
  matrixFilter: string;

  // — « Plusieurs zones » —
  /** Liste des enregistrements de zone (mutée en place dans roof-tool-pro11.ts). */
  readonly areas: AreaRecord[];
  /** Identifiant de la zone active. */
  activeAreaId: string;
  /** Enregistrement de la zone active (ou undefined). */
  activeArea: () => AreaRecord | undefined;

  // — État de la fenêtre de production (mutable) —
  /** Portée de la fenêtre (année / mois / jour). */
  prodScope: ProductionScope;
  /** Index 0–11 du mois sélectionné dans la fenêtre de production. */
  prodMonth: number;
  /** Jour sélectionné (1-based) ou null = jour TYPE du mois. */
  prodDay: number | null;
  /** Jeton anti-course pour les requêtes /api/roof-production. */
  prodToken: number;
  /** Production PAR 1 kWc (pour rescale client) ou null. */
  prodPerKwc: PerKwcProduction | null;
  /** Profil de la date précise (mis à l'échelle) ou null = jour TYPE du mois. */
  prodSpecificDate: SpecificDateProfile | null;
  /** Source de la production courante (pvgis / estimate…). */
  prodSource: ProductionSource;
  /** Production mise à l'échelle (panneaux courants) ou null. */
  prodScaled: ScaledProduction | null;
  /** Nombre de panneaux du plan de production courant. */
  prodPanels: number;
  /** Besoin annuel (kWh) pour les économies plafonnées. */
  prodTarget: number;
  /** Clé d'identité du plan de production courant. */
  prodPlaneKey: string;
  /** Latitude du centroïde du tracé (pour le dimensionnement). */
  centroidLat: number;
  /** W87 — heure solaire (0–24) pilotant le VRAI soleil de la scène 3D (midi = 12). */
  sunHour: number;
  /** W87 — jour de l'année (1–365) pour la saison du soleil (solstice d'hiver = 355). */
  sunDay: number;

  // — WJ19 « Ombres voisines » (shadow-tracing → dérate honnête de la production) —
  /** Obstructions déduites d'ombres tracées — ref STABLE (tableau muté en place). */
  readonly shadeObstructions: ShadeObstruction[];
  /** CAL67 — objets d'environnement (arbres/bâtiments voisins) posés HORS contour —
   *  ref STABLE (tableau muté en place, comme `shadeObstructions`). Optionnel : absent
   *  sur un `ctx` antérieur à CAL67 (tests unitaires isolés) → traité comme vide. */
  environment?: EnvironmentObject[];
  // CAL69 — zones INTERDITE/RESERVEE/PREFEREE tracées dans l'atelier, persistées telles
  // quelles sous `exclusionZones` (contrat CAL68). Absentes = aucune zone.
  exclusionZones?: ExclusionZone[];
  /** Nature en attente de tracé : posée par le panneau, lue par `endDraw`. */
  pendingZoneNature?: ExclusionNature | null;
  /** CALX84/CALX100 — les BÂTIMENTS du site tels que le DOCUMENT les décrit (hauteur,
   *  étages, hauteur d'étage, provenance, relevé d'acrotère). Jusqu'ici la hauteur CAL60
   *  vivait dans une `Map` locale de `shadingUi.ts` et n'était JAMAIS sérialisée : rouvrir
   *  le dossier la perdait. Optionnel : absent (ctx antérieur à CALX100, tests unitaires
   *  isolés) = aucun bâtiment décrit → la 3D reste sur sa hauteur de DESSIN annoncée
   *  (`batiment.ts` `HAUTEUR_DESSIN_M`), comportement d'aujourd'hui. */
  batiments?: Batiment[];
  /** Matrice 12×24 des facteurs d'ombrage horaires, ou null = aucun ombrage tracé. */
  shadeFactors: number[][] | null;
  /** Facteur d'ombrage ANNUEL (0–1], 1 = aucun dérate — appliqué aux chiffres annuels. */
  shadeAnnualFactor: number;
  /** CAL93 — profil d'horizon LOINTAIN (CAL92, PVGIS, ou saisi à la main), ou null/absent
   *  si aucun n'est renseigné. Optionnel : un `ctx` antérieur à CAL93 n'en porte pas —
   *  `createShadingUi` l'initialise à null au premier calcul, jamais lu en aveugle. TOUJOURS
   *  un POSTE DE PERTE SÉPARÉ de `shadeFactors`/`shadeAnnualFactor` (l'ombrage PROCHE) —
   *  les deux ne se mélangent jamais dans la même matrice. */
  horizonProfile?: import('../../lib/horizonEngine').HorizonProfile | null;
  /** CAL93 — matrice 12×24 du dérate d'horizon LOINTAIN, calculée depuis `horizonProfile`
   *  (null tant qu'aucun profil n'est renseigné → chiffres inchangés). */
  horizonFactors?: number[][] | null;
  /** CAL93 — facteur d'horizon ANNUEL (0–1], 1 = aucun profil renseigné. Appliqué EN PLUS
   *  de `shadeAnnualFactor` (les deux se multiplient, jamais l'un à la place de l'autre). */
  horizonAnnualFactor?: number;

  // — WJ22 « Pertes climatiques honnêtes » (fourchette de confiance, opt-in) —
  /** La couche de pertes climatiques (dérate thermique/salissure/brume → fourchette)
   *  est-elle activée ? Défaut false → chiffre unique inchangé (comportement historique). */
  climateBandOn: boolean;

  // — W69 « Personnaliser la disposition » (lecture pour la fenêtre de production) —
  /** Le mode disposition personnalisée est-il actif ? */
  layoutMode: boolean;
  /** Lattice de disposition (occupation éditée) ou null. */
  layoutState: LayoutState | null;
  /** Pavage gagnant courant (re-rendu de la 3D avec occupation personnalisée). */
  layoutPlan: LayoutPlan | null;
  /** Comptage de l'optimiseur (sert à la réinitialisation de la disposition). */
  layoutOptimalCount: number;
  /** Index du panneau sélectionné (repli tactile) ou null. */
  layoutSel: number | null;

  // — PV30 « Placement libre » (second mode d'édition, en parallèle de la lattice) —
  /** Le mode PLACEMENT LIBRE est-il actif ? false = mode lattice (le défaut). */
  freeMode: boolean;
  /** Panneaux posés librement (coordonnées ENU continues) ou null tant que le mode
   *  n'a jamais été activé sur ce pan. */
  freeState: FreeLayoutState | null;
  /** Marges RELÂCHABLES courantes (retrait de rive + écart entre panneaux), en mètres.
   *  Initialisées sur les valeurs de l'étude ; l'utilisateur a le droit de les baisser. */
  freeMargins: FreeMargins;
  /** ACAL1528 — la géométrie FIGÉE de la pose libre d'un pan (sens des modules, inclinaison de pose) : celle avec
   *  laquelle la pose a été faite ou enregistrée, que le re-pavage tient (`freeMode.ts::verrousPoseLibre`). */
  poseLibreFigee?: PoseLibreFigee | null;
  /** ACAL425 — aimantation du glissé libre (touche A) ; absent = allumée. */
  aimantationActive?: boolean;

  // — W68 « Affiner ma consommation » (mutable) —
  /** Le panneau « Affiner » est-il ouvert ? */
  consMode: boolean;
  /** Courbe horaire (24 h) de consommation effectivement utilisée. */
  consCurve: HourlyCurve;
  /** L'utilisateur a-t-il édité la courbe à la main (override) ? */
  consHandEdited: boolean;
  /** Appareils ajoutés au calculateur de consommation. */
  consAppliances: Appliance[];
  /** ACAL780 — charges à venir (voiture, PAC) : absent tant que l'écran n'y a pas touché (le document relu parle alors). */
  consCharges?: ChargeAvenir[];
  /** Socle journalier (kWh) dérivé de la facture. */
  consDailyTarget: number;
  /** Compteur d'appareils « autre » ajoutés. */
  consApplCounter: number;
  /** W95 — le profil saisonnier (été ≠ hiver) est-il activé ? */
  consSeasonal: boolean;
  /** W95 — facteur multiplicatif de la conso l'été (mois juin→sept.). */
  consSummerFactor: number;
  /** W95 — facteur multiplicatif de la conso l'hiver. */
  consWinterFactor: number;
  /** CALX123 — les SURFACES DE POSE tracées dans l'atelier (champ au sol, ombrière,
   *  façade), telles que le contrat `poseSurfaces[]` les décrit. Optionnel : absent
   *  (ctx antérieur à CALX123, tests unitaires isolés) = aucune surface de pose, et
   *  le document repart inchangé, octet pour octet. Le PLAN de pose vit sous
   *  `engine` et vient du moteur serveur : l'atelier ne le recalcule jamais. */
  surfacesPose?: import('./poseSurfaces').SurfacePose[];
  /** CALX219-223 / ACAL26 — la couche électrique du document (organes + cheminements),
   *  écrite par `electrique3d.ts` et RELUE au boot par `appliquerHydratationAuCtx`.
   *  Absente/null = le document ne porte pas de couche électrique. */
  electrical?: import('./electrique3d').DocumentElectrique | null;
  /** ACAL26 — provenance RELUE du bloc `consumption` (`source.origine`/`source.saisi_le`).
   *  Tant qu'elle est posée, `serializeConsumption` la réémet telle quelle : rouvrir puis
   *  enregistrer sans geste ne réhorodate jamais la saisie. null/absent = aucune relue. */
  consSource?: import('./prefill').SourceConsommation | null;
  /** T4-U4-025 — l'horodatage de la consommation NON relue, pris à la première sérialisation de la session et réémis
   *  tel quel ensuite (jamais lu ailleurs : `consSource` garde seule le sens « relue »). */
  consSignatureSession?: string;
  /** ACAL31 — un geste sur la consommation a-t-il eu lieu dans la session ? Tant que non,
   *  la courbe relue du document n'est jamais recomposée. */
  consGesteSession?: boolean;
  /** R100 F3 — le socle `consDailyTarget` vient-il du SEUL repli d'affichage (facture du lead
   *  servie à l'atelier, ACAL1913) ? Vrai : ce n'est pas une saisie, `serializeConsumption` ne
   *  l'écrit pas. Posé par `consumption.ts::rebuildConsCurve`. */
  consCibleRepli?: boolean;
  /** ACAL26 — la matrice d'ombrage 12×24 ENREGISTRÉE dans le document rouvert. Elle prime
   *  sur le recalcul tant qu'aucune source d'ombrage (ombres tracées, obstacles à hauteur,
   *  environnement) n'a changé dans la session : `signature` est l'empreinte de ces sources
   *  au premier calcul (null tant qu'il n'a pas eu lieu). Remise à null pour de bon dès la
   *  première modification. */
  ombrageEnregistre?: { matrice: number[][]; signature: string | null } | null;
  /** Lot 69 — la matrice 12×24 écrite au DOCUMENT (`shading12x24`) : distincte de `shadeFactors` (qui suit le pan affiché), elle ne change que si les entrées du pan regardé changent (`suivreMatriceDocument`). Absente (undefined) : `shadeFactors` fait foi, comme avant. */
  matriceDocument?: number[][] | null;
  /** Lot 69 (reprise, C2) — qui a écrit `matriceDocument` : le pan actif d'alors et la signature du site (horizon). Le pan
   *  supprimé ou le site changé la rendent périmée (`shadingUi.matriceDocumentPerimee`). Absent / null : document relu. */
  matriceDocumentAuteur?: { pan: string; site: string } | null;
  /** Lot 69 (reprise) — l'EMPREINTE de la pose vivante du pan actif prise à la FIN du rejeu de sa pose enregistrée
   *  (`rejouerPoseEnregistree`), et seulement là. Remise à null par tout chemin qui peut changer des panneaux (recalc,
   *  rendu actif, optimum, écriture du plan, annuler / geste). « Voir » ne garde le document que si elle est encore
   *  posée ET égale à l'empreinte de la pose vivante ; dans le doute (null, absente), la pose est capturée. */
  poseRejouee?: string | null;
  /** ACAL2167 — les pans sans géométrie au document, seulement regardés dans la séance (`besoinDuPanVu.ts`). */
  pansVus?: Record<string, import('./besoinDuPanVu').PanVu>;
  /** ACAL27 — les entrées `shadeObstructions[]` RELUES que l'atelier ne sait pas recalculer
   *  (un `contour`, un `centre` sans bout d'ombre) : transmises telles quelles au document. */
  shadeObstructionsNonLues?: Array<Record<string, unknown>>;
  /** ACAL29 — le bloc `choixConception` RELU (ses clés inconnues sont retransmises). */
  choixConceptionRelu?: Record<string, unknown> | null;
  /** ACAL30 — les entrées `modules[]` du document relu (fusionnées en lecture seule au
   *  catalogue de la société : un produit archivé reste résoluble, jamais remplacé par 720 Wc). */
  modulesDuDocument?: Array<Record<string, unknown>>;
  /** ACAL31 — le document RELU (copie), source de ce que l'atelier réémet sans geste. */
  documentRelu?: Record<string, unknown> | null;
  /** ACAL31 — les retraits de rive RÉGLÉS (référence stable de l'atelier), relus du document. */
  setbacks?: import('../../lib/roofPro2').PerimeterSetbacks;
  /** ACAL31 — le calque de fond du document (contrat CALX86), réémis par `underlayPourDocument`. */
  underlay?: unknown;
  /** ACAL233 — la parcelle tracée (clé racine `parcelle`), ou null : réémise par `serializeLayout`. */
  parcelle?: import('./parcelle').Parcelle | null;
  /** ACAL258 — l'allée technique de CE calepinage (clé racine `alleeTechnique`), ou null : réémise par `serializeLayout`. */
  alleeTechnique?: { largeurM: number; source: string; [cle: string]: unknown } | null;
  /** ACAL286 — la table d'affectation SERVIE (couleurs de chaîne / MPPT), ou null : teinte la zone active. */
  affectationColoration?: import('./scene3d').AffectationColoring | null;
  /** ACAL1641 (rejeu 8) — la table d'affectation a été SERVIE (un tableau, même vide) : vide, aucun module n'est raccordé. */
  affectationServie?: boolean;
  /** D-ACAL-426 — les pans câblés À LA MAIN d'après la dernière table servie (lignes périmées comprises). */
  pansCablesMain?: ReadonlySet<string>;
}
