/**
 * Estimateur de toiture PILOTÉ PAR LA FACTURE — preview privé
 * /preview/toiture-3d-pro-11 (CERVEAUX V7 + V8 — W34 + W35).
 *
 * COPIE de roof-tool-pro10.ts : pro-3..pro-10 restent des baselines INTACTES. W35 ajoute
 * l'OPTIMISEUR CONTRAINT VIVANT au TOIT EN PENTE via estimatorBrainV8 (`solveLivePitched`),
 * jumeau de l'optimiseur plat V7 (W34, conservé ici tel quel) avec deux différences
 * imposées par la physique de la pose affleurante : PAS d'axe inclinaison (l'inclinaison
 * = la pente) et orientation FIXÉE « aligné toit » (azimut = la face ; plein sud / Est-
 * Ouest impossibles, donc omis). Axes LIBRES en pente : pose (portrait/paysage), marge de
 * rive, et la cible « panneaux nécessaires ». Verrouiller un axe le TIENT et re-résout les
 * autres (verrous cumulatifs) ; chaque axe montre sa valeur « Recommandé » ; production
 * PVGIS au (pente, face) réels, pose `mountingplace='building'`, repli table « estimé ».
 * La pose affleurante COPLANAIRE et la 3D du toit en pente sont INCHANGÉES (modèle V6).
 *
 * W34 (toit plat) reste tel quel : `renderSelection()` = alias de `liveResolveFlat()`
 * (estimatorBrainV7), chaque groupe verrouille son axe et re-résout en direct au GPS exact.
 *
 * pro-9 (estimatorBrainV6) corrigeait DEUX choses de pro-8, sans toucher V2/V3/V4/V5 :
 *
 *  FIX 1 — TOIT EN PENTE = VRAI PLAN INCLINÉ. pro-8 gardait le calepinage plat et se
 *  contentait d'incliner chaque panneau : tous restaient à la même hauteur (montage
 *  lesté à plat). Ici, en pente (`flush`), la SURFACE DE TOIT elle-même devient un
 *  plan incliné (sommets de la dalle relevés via `pitchedDeckZ`, la photo reste
 *  géo-alignée) et chaque panneau est posé COPLANAIRE et AFFLEURANT dessus
 *  (`flushPanelCenterAt`, décalage constant le long de la normale) — AUCUN châssis
 *  triangulaire (gardé par `flush`), aucun espacement inter-rangées (coplanaire).
 *  La géométrie pure + ses tests vivent dans estimatorBrainV6 (le build ne voit pas
 *  la carte rendue : tout est ancré sur du vérifiable).
 *
 *  FIX 2 — L'OPTIMISEUR BALAIE *ET AFFICHE* LA MATRICE COMPLÈTE (toit plat).
 *  `fineGridMatrixV6` balaie dense (inclinaison 0→35° pas 5°, azimut sud ±45° pas
 *  15° + aligné toit + Est-Ouest, portrait/paysage, marge gardée/retirée), production
 *  PVGIS au GPS exact (repli table), et RENVOIE toutes les lignes. Le tableau les
 *  AFFICHE — triable (kWh/an, panneaux, % besoin), filtrable par orientation/pose,
 *  l'optimum réel épinglé en tête et badgé « Recommandé ».
 *
 * Reprend le rendu haute fidélité (vrais panneaux Canadian Solar 720 W, Three.js dans
 * une couche MapLibre, vrai sud géo-ancré, soleil/ombres). Le diagnostic enrichi est
 * seulement PRÉ-REMPLI (jamais de lead posté). Aucune nouvelle dépendance.
 *
 * Voir apps/web/BRAIN_V6_NOTES.md, BRAIN_V5_NOTES.md, BRAIN_V4_NOTES.md.
 */
import * as maplibregl from 'maplibre-gl';
import maplibreCssUrl from 'maplibre-gl/dist/maplibre-gl.css?url';
import * as THREE from 'three';
import {
  recommend,
  billToAnnualKwh,
  neededPanelsForTarget,
  TILT_SWEEP_MIN,
  type Recommendation,
  type PackResult,
  type PanelGrid,
  type ConfigFamily,
} from '../lib/estimatorBrainV2';
import {
  PANEL2_LONG_M,
  PANEL2_SHORT_M,
  PANEL2_WATT,
  PERIMETER_SETBACK_M,
  WINTER_SOLSTICE_DAY,
  uniformSetbacks,
  readSetbackInput,
  type PerimeterSetbacks,
} from '../lib/roofPro2';
import {
  reoptimize, phraseFaceDeBiais, // face incompatible — la note de face dit l'écart à l'égout
  type FlatPins,
  type PitchedRecommendation,
} from '../lib/estimatorBrainV3';
import {
  type MatrixSortKey,
  type MatrixV6Result,
} from '../lib/estimatorBrainV6';
import {
  type LiveSolveResult,
} from '../lib/estimatorBrainV7';
import {
  type PitchedLayoutAxis,
  type PitchedLiveResult,
  type PitchedMarginAxis,
} from '../lib/estimatorBrainV8';
import { isSimplePolygon, roofAreaLabel, zoomToFitRing, type LngLat } from '../lib/roof'; import { refusContour } from './roofPro11/traceValide'; // E110-3
import { inferZoneFacingAmong } from '../lib/roofAdjacency';
import { type Obstacle } from '../lib/obstacles';
import { brancherRepliImagerie, imageryAttribution, resolveImageryProvider, styleDeDepart } from '../lib/roofConfig';
import { type RoofTypeSelect } from '../lib/roofTypeSelect';
import { type ScaledProduction, type PerKwcProduction, type SpecificDateProfile } from '../lib/productionEngine';
import {
  cycleMonth,
  cycleDay,
  daysInMonth,
  DEFAULT_GRAPH_BOX,
  type ProductionScope,
  type ProductionSource,
  type SvgBox,
} from '../lib/productionWindow';
import {
  emptyCurve,
  type Appliance,
  type HourlyCurve,
} from '../lib/applianceConsumption';
import { type LayoutState } from '../lib/layoutVariability';
import { type FreeLayoutState, type FreeMargins } from '../lib/freeLayout';
import { departDuPas } from './roofPro11/besoinRouvert'; import { DEFAULT_FREE_MARGINS, freeGeomFrom, phraseToitPoseLibre, poseLibreEnregistree } from './roofPro11/freeMode'; import { paverEnTenant, recalculerEnTenant, redessinerEnTenant, reprendrePose } from './roofPro11/poseRejouee'; import { rendreBesoinAuto } from './roofPro11/besoinRouvert'; // O106-6
import { statutSurfaceTropPetite } from './roofPro11/statutPanVide'; import { phraseBesoinRefuse } from './roofPro11/affichageErp'; // ACAL1966 ; lot 69

import {
  type InitOptions,
  type TiltMode,
  type OrientMode,
  type AzimuthMode,
  type MarginMode,
  type CardData,
  type ZoneRenderPlan,
  type AreaRecord,
  type RenderConfigOpts,
  obstructionClearancesFor,
  anneauxObstruction, // CALX103/104 câblage — la FORME réelle d'un obstacle fait foi
} from './roofPro11/types';
import {
  GOLD,
  MOROCCO_CENTER,
  PITCH_VIEW,
} from './roofPro11/constants';
import { $, fmt, fmtMad, esc } from './roofPro11/dom';
import { type Ctx } from './roofPro11/context';
import { createGraphs } from './roofPro11/graphs';
import { createPrefill } from './roofPro11/prefill';
import { lireJeuReglages, avecPoseDeclaree, appliquerJeuAuPan, mentionJeuReglages, type JeuReglages, type ValeursJeuPan } from './roofPro11/jeuReglages'; // ACAL308, R2-15
import {
  createZones,
  exclusionObstructionRings, exclusionColor,
  exclusionZoneRing,
  empriseModuleENU, // CALX403 câblage
  type ModulePose, // CALX403 câblage
  nouveauPanDepuisContour, // ACAL71
  panVierge,
  poserModuleDeDepart, ajoutDePanEnCours, monterToitGriseSousTrace, // ACAL1273, ACAL1329
} from './roofPro11/zones';
import { avecPartiesCommunes, sansInterdire, zonesCommunes } from './roofPro11/recouvrementPans'; import { avecAutresPans, casesPermises, horsPartieCommune } from './roofPro11/poseCommune'; // P102-01
import { garderMargeSaisie, montrerSelonToit, motsDuToit, monterAlignementRangees, phraseRetraits, pavageCellulesDe, pavagePoseDe, retraitAlignementM } from './roofPro11/alignementRangees'; // ACAL584
import { gesteCurseurPente, gesteTypeDeToit, motifPanVerrouille, refuserGestePente } from './roofPro11/panVerrouille'; // ACAL520, ACAL574, D-ACAL-196
import { monterCotesAretes } from './roofPro11/cotesAretes'; // ACAL1328
import { monterObjetsSite } from './roofPro11/objetsSite'; // ACAL533
// CALX109/CALX110 câblage — le catalogue de modules de la société (`opts.modulesDisponibles`)
// et le module posé sur chaque pan (`AreaRecord.moduleId`) : c'est ce couple qui part dans le
// document à chaque sérialisation (`SerializeMeta.modules`). Sans cette ligne, `modules[]` et
// `zones[].geometry.moduleId` n'étaient JAMAIS écrits et le choix se perdait au rechargement.
import { affectationDesPans, lireModulesDisponibles, moduleDeDepart, moduleUnique } from './roofPro11/moduleSelect';
import { remplacerParPanVierge } from './roofPro11/repriseModule'; // ACAL1416
import { cibleFermetureToit, ZOOM_MAX_CARTE_ATELIER } from './roofPro11/vueFermetureToit'; // ACAL1422
import { refleterTypeDeToit } from './roofPro11/refleterTypeDeToit'; // P1
import { reafficherEpingleApresEffacement } from './roofPro11/repriseEpingle'; // ACAL1423
import { epingleAReposer } from './roofPro11/epingleSite'; // ACAL1926
import { enregistrerOrbite } from './roofPro11/videoOrbite'; // ACAL896
import { factureCarteDe, lireFactureSaisie } from './roofPro11/factureCarte'; // ACAL777
import { bandesDuPan, enveloppeAccesSolaire, type MemoAcces } from './roofPro11/bandesAcces'; // ACAL721
import { etiquette, registreAtelier } from './roofPro11/numerotation'; // CALX403 câblage — le repère d'un module vient du DOCUMENT
import { poserSourceCellulesSurAllees } from './roofPro11/teinteAllees'; // CALX403 câblage
import { creerInfoBulleOmbrage } from './roofPro11/infoBulleOmbrage'; // CALX122 câblage
import { brancherSurvolModules, poserAffectationChaines } from './roofPro11/survolModules'; import { brancherPoseDuPanActif } from './roofPro11/motifPanVide'; // ACAL1641 — survol et affectation, testables ; pan ouest
import { fondDuDocument, motifFondRefuse, semerFondDepuisDocument } from './roofPro11/fondDocument'; // CALX107 câblage
import { monterAtelierPose } from './roofPro11/poseSurfaces'; // ACAL26 — liste rafraîchie après hydratation
import {
  appliquerHydratationAuCtx,
  hydratationDeSection,
  reporterContact,
  serialiserDocumentAtelier,
  type CleSectionAtelier,
  type HydratationAtelier,
} from './roofPro11/hydratation'; // ACAL26 — une seule hydratation pour les deux boots
import { reinitialiserDepuisTraceClient } from './roofPro11/edges'; // ACAL78
import { appliquerObjectifsConserves, besoinAutoRelu, repartirCibleVendue } from './roofPro11/cible'; import { heriterDuPanDecoupe, tailleAutoPermise } from './roofPro11/tailleAuto'; // ACAL99, ACAL367, ACAL1448, lot 18
import { createConsumption } from './roofPro11/consumption';
import { createProdWindow } from './roofPro11/prodWindow';
import { createMatrix, estLigneRecommandee } from './roofPro11/matrix';
import { createLayoutEditor, resnapEnMasse } from './roofPro11/layoutEditor';
import { creerBandeauDuPlan, modulesAnnoncesParLePlan, phrasePlanApplique } from './roofPro11/layoutResnap'; // R75 — le bandeau d'« Appliquer ce plan »
import { pointsProches, DECALAGE_COTE_OBSTACLE } from './roofPro11/snap'; // ACAL926 ; ACAL2121
// CALX3 — l'entrée du moteur de calepinage, composée depuis la scène vivante.
import {
  composerEntreeMoteur,
  centresDepuisPlan,
  versLocal,
  versRepereDuPack,
  construireRaccourcis,
  calquesDisponibles,
  type SceneMoteur,
  type KitScene,
  type DocumentMoteur,
} from './roofPro11/entreeMoteur';
import { createObstaclesUi, gestesObstacle, obstaclesSurLeToit, pansDuToit, obstaclesDuPan } from './roofPro11/obstaclesUi'; // ACAL2143, D-ACAL-317
import {
  createMesureUi,
  formatMeasure,
  gestesMesure, // CALX128 câblage
  isMeasureValid,
  type Measurement,
  type MeasureKind,
} from './roofPro11/mesureUi';
import { createParcelleUi } from './roofPro11/parcelle'; import { poserPlansEnregistres } from './roofPro11/poseEnregistree'; // ACAL233, T4-X2-010
import { type ModeClavier } from './roofPro11/clavier'; // CALX128 câblage
import { createShadingUi } from './roofPro11/shadingUi'; import { ajouterLegendeAuPng } from './roofPro11/legendeAcces'; // ACAL1621
import { createMapDraw } from './roofPro11/mapDraw';
import { createEdgesUi } from './roofPro11/edgesUi'; // CALX94 câblage
import { confirmerPenteDuPan, idsDeLaDecoupe, monterFormesToit } from './roofPro11/formesToit'; // ACAL410, ACAL1735
import { creerBarreSelection } from './roofPro11/barreSelection'; // ACAL411
import { creerAnnulerAtelier } from './roofPro11/annulerAtelier'; import { brancherPhotoReglages, creerRendrePose } from './roofPro11/gesteReglage'; // ACAL412, R105-12
import { appliquerHypotheses, etatHypotheses, sourcePenteClic, type EtatHypotheses } from './roofPro11/hypotheses'; // ACAL417
import { monterAidePente } from './roofPro11/penteAide'; // ACAL416
import { type TableOmbrage } from './roofPro11/tableOmbrage'; // ACAL459
import { type FacteurVueCiel } from './roofPro11/vueCiel'; // ACAL460
import { consigneTrace, creerEtatVide, memoriserCarteVierge, pointeurTactile, statutCalculPret } from './roofPro11/etatVide'; // ACAL420
import { creerBandeauAnnuler, demanderEffacer, fermerAuProchainGeste } from './roofPro11/bandeauAnnuler'; // ACAL413
import { CLE_COTES_TOIT, avecCotesToit, monterToitParCotes } from './roofPro11/toitParCotes'; // ACAL422 · ACAL1706
import { optionsGestesCarte, geleDefilementPendantGeste, poserGardeDeuxDoigts } from './roofPro11/gestesCarte'; // ACAL952, P101-00
import { coinsDuPlanCale, type RessourceFond } from './roofPro11/underlay'; // CALX108 câblage
import {
  createCalageFondUi,
  deltaMetresFond,
  gesteFond,
  rotationDepuisMolette,
  surLeFond,
} from './roofPro11/calageFondUi'; // CALX108 câblage
import { createScene3d, projectPlanView, panelQuadsLngLat, type AffectationMode, type AffectationRow } from './roofPro11/scene3d';
import {
  createOptimizer,
  departagerRemplissage,
  PRIORITES_REMPLISSAGE,
  type PrioriteRemplissage,
  type EntreeDepartage,
  clampNeeded, // ACAL79 — la borne unique
  besoinVendu, poseDessineeDuPanActif, // ACAL79 ; pan ouest — la pose tenue du pan actif
} from './roofPro11/optimizer';
import { creerCoucheElectrique } from './roofPro11/electrique3d';
import { bootCaptureOnly, type CaptureOptions } from './roofPro11/captureBoot';
import { hydrateFromLead, hydrateFromDevis, serializeLayout, geometrieZoneActive, selectionSansChangement, poseVivanteIntacte, empreintePoseVivante, referenceContourRing, deserializeHorizonProfileFromLayout, documentPorteUnePose } from './roofPro11/prefill';
import { chargerSansRetailler, modeDuBesoinApresChargement, noterPanVu, panActifSeulementVu, quitterPanVu } from './roofPro11/besoinDuPanVu';
import { cadrerSurLeRepli, deplacerEpingleALaMain, latitudeDuCalcul, localiserSiTraceVisible, oublierEpingleDeplacee } from './roofPro11/provenanceEpingle'; // ACAL593 — sorti de prefill.ts ; T4-U4-013, T4-X2-005
import { masquerMarqueur, retirerMarqueur } from './roofPro11/epingleClient'; // ACAL972
import { createReperesUi } from './roofPro11/reperesChantier'; // ACAL593
import { refleterPrioriteRemplissage, translaterPavage } from './roofPro11/prioriteRemplissage'; import { REGLAGE_ECART_TEXTE, REGLAGE_TEXTE_ZONE, remonterEtiquettes } from './roofPro11/etiquettesEcran'; import { anneauxCoupuresDuPanActif, monterChampsCoupures } from './roofPro11/coupuresPavage'; import { monterChampPortee } from './roofPro11/piedsChassis'; import { monterChampsChassis } from './roofPro11/chassisPavage'; import { grouperStructurePose } from './roofPro11/structurePose'; // ACAL576, ACAL579, ACAL585, ACAL1522
import { createSoleilPlayer, curseurSoleil, type SoleilPlayer } from './roofPro11/soleilPlay';
import { apiCamera, appliquerVue, sceneDessinee, sceneReprise } from './roofPro11/cadrageToit'; // ACAL435 + F6 (cadrage du toit)
import { cibleDepuisCarte, phraseCible } from './roofPro11/cibleProduction'; // ACAL470, ACAL1618
import { majBadgesReco } from './roofPro11/recoBadges'; // ACAL562
import { poserRetraitsPuisRecalculer } from './roofPro11/fermetureDuPan'; // ACAL562
import { poserRetraitsSurPansDecoupes } from './roofPro11/retraitsSociete'; // ACAL1504
import { ensureMixedOrientChip } from './roofPro11/puceMixte'; // PV62
import { marquerSensDePose } from './roofPro11/orientationOmbre'; // lot 20 — « Au mieux » reste le choix enfoncé
import { changerSensSiPermis, repartirSansSensChoisi, reposerSensDuPan } from './roofPro11/orientationDocument'; // lot 21
import { atelierEnLectureSeule, avecApiGardee, gardeRaccourcis } from './roofPro11/lectureSeule';

let booted = false;

export function initRoofToolPro8(optsHote: InitOptions | CaptureOptions): void {
  const opts = avecApiGardee(optsHote);
  if (booted) return;
  booted = true;
  // ACAL68 — le singleton du fond demandé repart à zéro à chaque nouveau document : un
  // atelier ouvert sans document n'hérite jamais du fond d'un calepinage précédent.
  semerFondDepuisDocument(null);

  // W112 — mode CAPTURE CLIENT (/devis/mon-toit) : carte + géocodeur + pin/tracé
  // SEULEMENT. On dévie AVANT toute construction lourde (createScene3d /
  // createOptimizer / createMatrix ne sont jamais appelés ici), donc aucun panneau,
  // aucune 3D, aucune carte de production ne peut apparaître. Le boot complet ci-
  // dessous reste octet pour octet identique quand le drapeau est absent/false.
  // WJ41 — `opts` peut porter `strings` (localisation des messages carte/géocodeur),
  // lu par `bootCaptureOnly`/`createMapDraw` ; ignoré du boot complet ci-dessous.
  // WJ47 — les 3 pages mon-toit.astro n'importent plus DU TOUT ce module : elles
  // appellent `roofPro11/captureBoot`.`bootCaptureOnly` directement (import
  // dynamique séparé), pour ne jamais charger scene3d/optimizer/matrix/three
  // dans le chunk public. Cette branche `captureOnly` reste ici pour les
  // appelants qui importent encore `initRoofToolPro8` au complet (aucun
  // aujourd'hui) et pour la doc historique — le code est inchangé, jamais
  // exécuté depuis mon-toit.astro.
  if (opts.captureOnly) {
    bootCaptureOnly(opts as CaptureOptions);
    return;
  }

  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
    throw new Error('WebGL indisponible');
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowEnd = (nav.deviceMemory != null && nav.deviceMemory <= 4) || (navigator.hardwareConcurrency || 8) <= 4;
  const shadowSize = lowEnd ? 1024 : 2048;

  const cssLink = document.createElement('link');
  cssLink.rel = 'stylesheet';
  cssLink.href = maplibreCssUrl;
  document.head.appendChild(cssLink);

  const mapEl = $('rp9-map');
  const statusEl = $('rp9-status');
  const billEl = $<HTMLInputElement>('rp9-bill');
  const billKwhEl = $('rp9-bill-kwh');
  const finishBtn = $<HTMLButtonElement>('rp9-finish');
  const clearBtn = $<HTMLButtonElement>('rp9-clear');
  // W92 — « Annuler le dernier point » : visible pendant le tracé, masqué dès la fermeture/reset.
  const undoPointBtn = $<HTMLButtonElement>('rp9-undo-point');
  // — Recherche d'adresse (rp9-search / rp9-address) : DOM piloté par roofPro11/mapDraw.ts —
  const configPanel = $('rp9-config');
  // W1 : groupe AZIMUT, masqué quand le toit n'est pas tourné (cf. syncAzimuthGroupVisibility).
  const azimuthGroup = $('rp9-azimuth-group');
  const compassArrow = $('rp9-compass-arrow');
  const areaValueEl = $('rp9-area-value');
  const needInputEl = $<HTMLInputElement>('rp9-need-input');
  const needMinusEl = $<HTMLButtonElement>('rp9-need-minus');
  const needPlusEl = $<HTMLButtonElement>('rp9-need-plus');
  const needNoteEl = $('rp9-need-note'), viderCarte = memoriserCarteVierge(); // W3c
  // V2 : contrôle d'inclinaison (curseur 5–35° + bouton « reco »).
  const tiltRangeEl = $<HTMLInputElement>('rp9-tilt-range');
  const tiltValueEl = $('rp9-tilt-value');
  const tiltRecoBtn = $<HTMLButtonElement>('rp9-tilt-reco');
  // W87 — soleil réel : curseur d'heure solaire + bascule saison qui pilotent
  // ctx.sunHour / ctx.sunDay (la scène 3D positionne un VRAI soleil et son ombre).
  const sunHourEl = $<HTMLInputElement>('rp9-sun-hour');
  const sunHourValueEl = $('rp9-sun-hour-value');
  // CALX119/CALX120 — bandeau hôte des contrôles soleil (date libre + lecture) : les
  // deux tâches y créent LEURS-MÊMES leurs contrôles quand la page ne les fournit pas
  // (même patron que `obstaclesUi.ts ensureTypePicker`/`zones.ts ensureStatsTable`).
  const sunControlsHost = $('rp9-sun-controls');
  // — Obstacles : le DOM (bouton ajouter/effacer, panneau d'édition, saisies longueur/
  // largeur, +/−, suppr.) est piloté par le module roofPro11/obstaclesUi.ts. —
  // V3 : bouton Optimum, toggle type de toit, et contrôles toit en pente.
  const optimumBtn = $<HTMLButtonElement>('rp9-optimum');
  const optimumNoteEl = $('rp9-optimum-note');
  // V4 : carte « Optimum calculé » (PVGIS source de vérité) — sa propre ligne.
  const optimumCard = $('rp9-optimum-card');
  const optimumLabelEl = $('rp9-optimum-label');
  const optimumSourceEl = $('rp9-optimum-source');
  const optimumKwcEl = $('rp9-optimum-kwc');
  const optimumPanelsEl = $('rp9-optimum-panels');
  const optimumProdEl = $('rp9-optimum-prod');
  const optimumCoverEl = $('rp9-optimum-cover');
  const optimumWhyEl = $('rp9-optimum-why');
  const optimumApplyBtn = $<HTMLButtonElement>('rp9-optimum-apply');
  const flatControlsEl = $('rp9-flat-controls');
  // W35 — les contrôles PROPRES au toit plat (orientation/inclinaison/azimut). « Panneaux »
  // (pose) et « Marge » restent visibles en pente (axes libres), donc hors de ce bloc.
  const flatOnlyEl = $('rp9-flat-only');
  const pitchedControlsEl = $('rp9-pitched-controls');
  const pitchRangeEl = $<HTMLInputElement>('rp9-pitch-range');
  const pitchValueEl = $('rp9-pitch-value');
  const pitchedNoteEl = $('rp9-pitched-note');
  // Correction FINE du sens de la pente (curseur 0–359° + lecture vivante).
  const facingRangeEl = $<HTMLInputElement>('rp9-facing-range');
  const facingValueEl = $('rp9-facing-value');
  const facingNoteEl = $('rp9-facing-note'); // W106 — note « face auto-orientée / réglée à la main »
  const overhangInputEl = $<HTMLInputElement>('rp9-overhang-input'); // W109 — débord panneaux (m)
  // W50 — Fenêtre « Production estimée » (Année / Mois / Jour). Tous facultatifs :
  // l'outil fonctionne sans elle (repli gracieux).
  const prodWindowEl = $('rp9-prod-window');
  const prodScopeWrap = $('rp9-prod-scope');
  const prodMonthPickerEl = $('rp9-prod-month-picker');
  const prodMonthLabelEl = $('rp9-prod-month-label');
  const prodMonthPrevEl = $<HTMLButtonElement>('rp9-prod-month-prev');
  const prodMonthNextEl = $<HTMLButtonElement>('rp9-prod-month-next');
  const prodDayPickerEl = $('rp9-prod-day-picker');
  const prodDayLabelEl = $('rp9-prod-day-label');
  const prodDayPrevEl = $<HTMLButtonElement>('rp9-prod-day-prev');
  const prodDayNextEl = $<HTMLButtonElement>('rp9-prod-day-next');
  const prodDayResetEl = $<HTMLButtonElement>('rp9-prod-day-reset');
  const prodHeadlineEl = $('rp9-prod-headline');
  const prodSubEl = $('rp9-prod-sub');
  const prodGraphEl = $('rp9-prod-graph');
  const prodSourceEl = $('rp9-prod-source');
  const prodSavingsEl = $('rp9-prod-savings');
  // W68 — « Affiner ma consommation » : courbe horaire éditable + calculateur d'appareils.
  const consWindowEl = $('rp9-cons-window');
  const consToggleEl = $<HTMLButtonElement>('rp9-cons-toggle');
  const consPanelEl = $('rp9-cons-panel');
  const consTotalEl = $('rp9-cons-total');
  const consSelfEl = $('rp9-cons-self');
  const consSavingsEl = $('rp9-cons-savings');
  const consBattEl = $('rp9-cons-batt');
  const consGraphEl = $('rp9-cons-graph');
  const consInputsEl = $('rp9-cons-inputs');
  const consRecalEl = $<HTMLButtonElement>('rp9-cons-recal');
  const consResetEl = $<HTMLButtonElement>('rp9-cons-reset');
  const consPaybackEl = $('rp9-cons-payback');
  const consSeasonalToggleEl = $<HTMLButtonElement>('rp9-cons-seasonal-toggle');
  const consSeasonalControlsEl = $('rp9-cons-seasonal-controls');
  const consSummerFactorEl = $<HTMLInputElement>('rp9-cons-summer');
  const consWinterFactorEl = $<HTMLInputElement>('rp9-cons-winter');
  const consMonthlyChartEl = $('rp9-cons-month-chart');
  const applKindEl = $<HTMLSelectElement>('rp9-appl-kind');
  const applAddEl = $<HTMLButtonElement>('rp9-appl-add');
  const applAcEl = $('rp9-appl-ac');
  const acBtuEl = $<HTMLSelectElement>('rp9-ac-btu');
  const acEerEl = $<HTMLInputElement>('rp9-ac-eer');
  const acHoursEl = $<HTMLInputElement>('rp9-ac-hours');
  const acWattsEl = $('rp9-ac-watts');
  const applEvEl = $('rp9-appl-ev');
  const evKwEl = $<HTMLSelectElement>('rp9-ev-kw');
  const evHoursEl = $<HTMLInputElement>('rp9-ev-hours');
  const evKmEl = $<HTMLInputElement>('rp9-ev-km');
  const applNoteEl = $('rp9-appl-note');
  const applListEl = $('rp9-appl-list');
  // W69 — « Personnaliser la disposition » : le panneau complet est piloté par le module
  // roofPro11/layoutEditor. L'entrée ne garde QUE les références nécessaires pour remettre
  // le panneau à zéro depuis reset()/clearEditorState() (mêmes nœuds, même comportement).
  const layoutWindowEl = $('rp9-layout-window');
  const layoutToggleEl = $<HTMLButtonElement>('rp9-layout-toggle');
  const layoutPanelEl = $('rp9-layout-panel');
  const layoutNoteEl = $('rp9-layout-note');
  // « Plusieurs zones » — tous facultatifs (le harness jsdom ne les fournit pas) :
  // chaque accès est null-gardé, l'outil monte et tourne sans aucun de ces éléments.
  const addAreaBtn = $<HTMLButtonElement>('rp9-add-area');
  const areasWindowEl = $('rp9-areas-window');
  const areasListEl = $('rp9-areas-list');
  const areasTotalPanelsEl = $('rp9-areas-total-panels');
  const areasTotalKwcEl = $('rp9-areas-total-kwc');
  const areasTotalProdEl = $('rp9-areas-total-prod');
  const areasTotalSavingsEl = $('rp9-areas-total-savings');
  if (!mapEl) return;

  const etatVide = creerEtatVide(mapEl, () => (ctx.surfacesPose?.length ?? 0) > 0); // ACAL420 — carte d'aide avant tout tracé
  const setStatus = (msg: string) => {
    if (statusEl) statusEl.textContent = msg;
    etatVide.maj(vertices.length, closed);
  };

  // Readout « surface du toit » : aire BRUTE du tracé (obstacles non déduits),
  // mise à jour à chaque sommet/retracé, effacée quand le tracé est vide.
  const updateAreaReadout = () => {
    if (areaValueEl) areaValueEl.textContent = roofAreaLabel(vertices) ?? '—';
  };

  // — État —
  let vertices: LngLat[] = [];
  let closed = false;
  let clickTimer: ReturnType<typeof setTimeout> | null = null;
  // W77 — sommet en attente (clic capté, pas encore posé pendant le délai anti-dblclick) :
  // on le mémorise pour le POSER si un second tap arrive vite (tracé rapide), au lieu de le
  // jeter. `lastTapMs`/`lastTapPt` détectent le double-tap tactile (fenêtre ~300 ms + même
  // endroit) pour FINIR le tracé au doigt (parité avec le dblclick desktop).
  let pendingVertex: LngLat | null = null;
  let pendingVertexPt: maplibregl.Point | null = null;
  let lastTapMs = 0;
  let lastTapPt: maplibregl.Point | null = null;
  let obstacleMode = false;
  let obstacles: Obstacle[] = [];
  // CAL102 — mesures posées sur le pan actif (distance/surface/angle), pont vers
  // roofPro11/mesureUi.ts (même convention que `obstacles`/`vertices`).
  let measurements: Measurement[] = [];
  let selectedObsId: string | null = null;
  // Glissé en cours pour dessiner un obstacle.
  let drawStart: { lngLat: LngLat; point: maplibregl.Point } | null = null;
  let drawing = false;
  let suppressClick = false; // ignore le « click » de synthèse après un glissé
  let lastDraw: LngLat | null = null; // dernier point pointé pendant un glissé-dessin
  // Change C : déplacement (glissé) d'un obstacle existant. Delta-based (newCenter =
  // centre de départ + déplacement lng/lat) → robuste au parallaxe en vue inclinée.
  let moveObs: { id: string; startLng: number; startLat: number; centerLng: number; centerLat: number; moved: boolean } | null = null;
  // W92 — glissé-déplacement d'un SOMMET du tracé (delta lng/lat sur ctx.vertices[idx]).
  let moveVertex: { idx: number; startLng: number; startLat: number; vLng: number; vLat: number; moved: boolean } | null = null;
  let rec: Recommendation | null = null;
  // W113 — repère VISIBLE du pin client (étude Meriem) : quand un lead n'apporte qu'un
  // pin (pas de contour ≥3 sommets), on plante un marqueur laiton à l'endroit exact pointé
  // par le client, distinct du contour que Meriem trace. Posé dans applyHydration, retiré
  // dans clearEditorState (nouveau lead / effacement). null hors flux d'hydratation.
  let clientPinMarker: maplibregl.Marker | null = null; let pointLeadSite: { lat: number; lng: number } | null = null; // ACAL1926 — le GPS du lead d'un document rouvert
  const removeClientPinMarker = () => { clientPinMarker = retirerMarqueur(clientPinMarker); };
  // ACAL193 (D-ACAL-13) — le repère client est DÉPLAÇABLE à la main : le relâcher ailleurs
  // pose `pinSource: 'manuel'` (et cette épingle) dans le prochain document — elle ne
  // suivra plus d'office une correction du GPS du lead (le serveur proposera « Recentrer »
  // ou « Garder »). Un marqueur jamais déplacé laisse la provenance du document intacte.
  const planterClientPinMarker = (center: LngLat) => {
    removeClientPinMarker();
    const marker = new maplibregl.Marker({ color: '#e8b54a', draggable: true })
      .setLngLat(center)
      .addTo(map);
    // `on` optionnel : un marqueur sans émetteur (doublure de test) reste un repère fixe.
    marker.on?.('dragend', () => { if (atelierEnLectureSeule()) return void marker.setLngLat(center); // lecture seule : l'épingle revient
      const p = marker.getLngLat();
      deplacerEpingleALaMain(ctx, [p.lng, p.lat]);
      setStatus('Épingle déplacée à la main — elle ne suivra plus le GPS du lead.');
    });
    clientPinMarker = marker;
  };
  // V3 — type de toit (plat = modèle existant, défaut ; pente = pose affleurante),
  // pente + face SAISIES (imposent l'inclinaison et l'azimut de l'array), et le
  // résultat pente courant. `pinned` = axes que l'utilisateur a explicitement figés
  // (le bouton Optimum tient ces axes et re-résout le reste).
  type RoofType = 'flat' | 'pitched';
  let roofType: RoofType = 'flat';
  let pitchDeg = 22;
  let facingAzimuthDeg = 180;
  // W106 — la face d'un pan a-t-elle été FIXÉE À LA MAIN (boutons « Face du pan »
  // ou azimut fin) ? Si oui, l'inférence d'adjacence à l'ajout d'une zone NE
  // l'écrase JAMAIS (le choix manuel gagne, par zone, persisté dans l'enregistrement).
  let facingManual = false;
  let pitchedRec: PitchedRecommendation | null = null;
  const pinned = new Set<'family' | 'tilt' | 'orient' | 'azimuth' | 'margin'>();

  // Les obstacles sont stockés par centre + dimensions ; le cerveau reçoit leurs
  // rectangles lng/lat comme obstructions (zones d'exclusion).
  // CAL69 — les zones INTERDITE/RESERVEE retirent leur surface du posable : leurs anneaux
  // (dilatés de leur retrait SAISI) rejoignent les obstructions du pavage, donc le compte
  // de modules bouge IMMÉDIATEMENT. Une zone PRÉFÉRÉE n'en produit aucun : elle ne change
  // JAMAIS un compte (garantie CAL68).
  // CALX103/CALX104 câblage — le pavage évite désormais la FORME RÉELLE de l'obstacle
  // (contour d'un polygone, disque d'un cercle) et plus sa boîte englobante : un obstacle
  // dessiné rond retirait jusqu'ici son rectangle circonscrit, donc des modules posables.
  // `anneauxObstruction` retombe sur `obstacleRing` pour un rectangle (et pour un contour
  // manquant/bancal) : un dossier sans forme saisie repave à l'identique.
  const obstructionRings = (): LngLat[][] => [
    ...anneauxObstruction(obstaclesSurLeToit(obstaclesDuPan(ctx), pansDuToit(ctx))), // CALX103/104 câblage ; ACAL2143 — hors du toit : ne retire rien
    ...avecPartiesCommunes(ctx, exclusionObstructionRings(ctx.exclusionZones)), // P102-01 — ce qu'un autre pan occupe déjà
    ...anneauxCoupuresDuPanActif(ctx, setbacks), // ACAL576 — bandes INTERDITES « tous les N modules » (EN DERNIER)
  ];
  // PV61 — dégagement (m) de CHAQUE obstacle selon son TYPE (cheminée > antenne), dans le
  // MÊME ordre que `obstructionRings()`. Obstacle sans type → dégagement historique.
  // CAL69 — MÊME ordre que `obstructionRings()` : les dégagements des obstacles, puis un
  // dégagement NUL par zone bloquante (le retrait de la zone est déjà dans son anneau —
  // l'ajouter deux fois inventerait une marge).
  const obstructionClearances = (): number[] => [
    ...obstructionClearancesFor(obstaclesSurLeToit(obstaclesDuPan(ctx), pansDuToit(ctx))), // ACAL2143 — même filtre : listes parallèles
    ...avecPartiesCommunes(ctx, exclusionObstructionRings(ctx.exclusionZones)).map(() => 0),
    ...anneauxCoupuresDuPanActif(ctx, setbacks).map(() => 0), // ACAL576 — même ordre, dégagement NUL (la bande est la coupure)
  ];
  const fmt1 = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const dimsLabel = (o: Obstacle) => `${fmt1(o.lengthM)} × ${fmt1(o.widthM)} m`;
  let centroid: LngLat = [0, 0];
  let centroidLat = 33.5;
  // W87 — heure solaire (0–24) et jour de l'année qui pilotent le VRAI soleil de la
  // scène 3D. Défaut = midi solaire au solstice d'hiver (jour 355) : le PIRE cas
  // d'ombrage, où les rangées espacées par l'angle de design se dégagent visiblement.
  let sunHour = 12;
  let sunDay = WINTER_SOLSTICE_DAY;
  // WJ19 — ombres tracées (obstructions déduites) + facteurs de dérate. Réfs/valeurs
  // partagées via ctx : shadingUi les écrit, scene3d/optimizer/prodWindow les lisent.
  const shadeObstructions: import('../lib/shadingEngine').ShadeObstruction[] = [];
  let shadeFactors: number[][] | null = null;
  let shadeAnnualFactor = 1;
  // CAL67 — objets d'environnement (arbres/bâtiments voisins) posés HORS contour.
  // ACAL26 — référence STABLE semée au boot par `appliquerHydratationAuCtx` (mutée en place).
  const environment: import('./roofPro11/environment').EnvironmentObject[] = [];
  // CAL69 — zones INTERDITE/RESERVEE/PREFEREE tracées dans l'atelier (contrat CAL68).
  // Partagées via ctx : obstaclesUi les écrit, `obstructionRings` les lit.
  const exclusionZones: import('./roofPro11/zones').ExclusionZone[] = [];
  let climateBandOn = false; // WJ22 — fourchette de pertes climatiques (opt-in, défaut OFF)
  let useRecommended = true;
  let sel: { family: ConfigFamily; tilt: TiltMode; orient: OrientMode; azimuth: AzimuthMode; margin: MarginMode } = {
    family: 'south',
    tilt: 'reco',
    orient: 'auto',
    azimuth: 'south',
    margin: 'keep',
  };
  // Affinage PVGIS stocké en rendement (kWh/kWc/an) pour suivre le nombre de
  // panneaux RÉELLEMENT posé (qui peut descendre sous le besoin si le toit/les
  // obstacles contraignent) — jamais un kWh absolu figé sur le besoin.
  let pvgisPerKwc: number | null = null;

  // W1 — Marge de rive courante (m) déduite du toggle « Marge ». keep = marge de
  // design (PERIMETER_SETBACK_M) ; remove = pleine rive (0).
  const setbackOf = (): number => (sel.margin === 'remove' ? 0 : PERIMETER_SETBACK_M);
  // PV63 — RETRAITS DE RIVE SÉPARÉS, saisis par l'utilisateur (marge GARDÉE). Le bouton
  // binaire « pleine rive » reste le raccourci : il met les trois à zéro (géré par les
  // solveurs). Départ : les trois à PERIMETER_SETBACK_M → calepinage inchangé.
  const setbacks: PerimeterSetbacks = uniformSetbacks();
  const setbacksOf = (): PerimeterSetbacks => setbacks;

  // W109 — débord panneaux autorisé au-delà de la rive (m), saisi dans #rp9-overhang-input.
  // 0 par défaut → calepinage/solve inchangés. Change la CAPACITÉ géométrique seulement :
  // posé = min(besoin, ce qui tient) reste plafonné au besoin (cap facture intact).
  let overhangM = 0;

  // W1 — Azimut de FACE pour l'array sud, selon le groupe AZIMUT : « aligné toit »
  // suit les arêtes (rec.roofAlignedAzimuthDeg), sinon plein sud (180).
  const azimuthDegOf = (): number =>
    sel.azimuth === 'aligned' && rec ? rec.roofAlignedAzimuthDeg : 180;

  // W1 — Cache PVGIS partagé entre TOUS les réglages (production, par config plate).
  // Vidé par l'entrée à chaque nouvelle localisation (close/clearEditorState/loadArea) ;
  // lu/écrit par l'optimiseur (roofPro11/optimizer.ts) via ctx.pvgisCache.
  const pvgisCache = new Map<string, number | null>();
  // V4 — rendement spécifique PVGIS (kWh/kWc/an) par (tilt|aspect), pose 'free'.
  const v4YieldCache = new Map<string, number | null>();
  // V6 — MATRICE complète (toit plat) : balayage dense RENVOYÉ pour affichage, avec
  // l'état de tri/filtre du tableau (le balayage/affinage PVGIS vit dans l'optimiseur).
  let matrixResult: MatrixV6Result | null = null;
  let matrixSort: { key: MatrixSortKey; dir: 'asc' | 'desc' } = { key: 'annualKwh', dir: 'desc' };
  let matrixFilter = 'all';

  // W34/W35 — derniers résultats des optimiseurs vivants (plat = V7, pente = V8).
  let liveResult: LiveSolveResult | null = null;
  // W35 — verrous pose/marge du toit en pente (axes libres) ; le besoin partage
  // `neededAuto`. Réf STABLE muté en place, partagé avec l'optimiseur via ctx.pitchedLocks.
  const pitchedLocks: { layout?: PitchedLayoutAxis; margin?: PitchedMarginAxis } = {};
  let pitchedLiveResult: PitchedLiveResult | null = null;

  // V5 — toit en pente : cache rendement spécifique PVGIS (kWh/kWc/an) par (pente|face),
  // pose 'building'. Vidé par l'entrée ; lu/écrit par l'optimiseur via ctx.pitchedYieldCache.
  const pitchedYieldCache = new Map<string, number | null>();
  let pitchedPvgisPerKwc: number | null = null;

  // ═══════════ W50 — FENÊTRE « PRODUCTION ESTIMÉE » (Année / Mois / Jour) ═══════════
  // Reflète le plan courant (winner de l'optimiseur). On garde la production PAR 1 kWc
  // renvoyée par /api/roof-production pour pouvoir RESCALER côté client (édition du nombre
  // de panneaux) sans nouvel appel serveur. Jeton anti-course : seule la dernière requête
  // applique son résultat. Toutes les figures « estimé » si la source est le repli interne.
  let prodScope: ProductionScope = 'year';
  let prodMonth = 0; // index 0–11 (mois sélectionné)
  let prodDay: number | null = null; // null = jour TYPE du mois ; sinon date précise (1-based)
  let prodToken = 0;
  let prodPerKwc: PerKwcProduction | null = null; // production PAR 1 kWc (pour rescale client)
  let prodScaled: ScaledProduction | null = null; // production mise à l'échelle (panneaux courants)
  let prodSpecificDate: SpecificDateProfile | null = null; // profil de la date précise (mis à l'échelle)
  let prodSource: ProductionSource = 'estimate';
  let prodPanels = 0;
  let prodTarget = 0; // besoin annuel (kWh) pour les économies plafonnées
  let prodPlaneKey = '';
  const SVG_BOX: SvgBox = DEFAULT_GRAPH_BOX;

  // ═══════════ W68 — VARIABILITÉ de consommation (« Affiner ma consommation ») ═══════════
  // `consCurve` = courbe horaire de conso (24 kWh) effectivement utilisée pour
  // l'autoconsommation/les économies/la batterie. `consHandEdited` : l'utilisateur a édité
  // la courbe à la main (sinon elle est recomposée du socle + appareils à chaque changement
  // de facture). `consAppliances` : appareils ajoutés. `consDailyTarget` = kWh/jour issu de
  // la facture (socle). `consMode` : le panneau « Affiner » est-il ouvert ?
  let consMode = false;
  let consCurve: HourlyCurve = emptyCurve();
  let consHandEdited = false;
  let consAppliances: Appliance[] = [];
  let consDailyTarget = 0; // socle journalier (kWh) dérivé de la facture
  let consApplCounter = 0;
  // W95 — profil saisonnier (été ≠ hiver). Désactivé par défaut (12 mois identiques).
  let consSeasonal = false;
  let consSummerFactor = 1.3; // conso d'été ≈ +30 % (clim) par défaut, éditable
  let consWinterFactor = 0.9; // conso d'hiver ≈ −10 % par défaut, éditable

  // ═══════════ W69 — VARIABILITÉ de disposition (« Personnaliser la disposition ») ═══════════
  // `layoutMode` : le mode est-il actif ? `layoutState` : la lattice (toutes cellules
  // valides du pavage gagnant) + occupation. `layoutOptimalCount` : comptage de
  // l'optimiseur (pour la réinitialisation). `layoutSel` : index du panneau sélectionné
  // (repli tactile). `layoutPlan` : le pavage gagnant courant (pack + grid + tilt + family
  // + flush) pour re-rendre la 3D avec l'occupation personnalisée.
  let layoutMode = false;
  let layoutState: LayoutState | null = null;
  let layoutOptimalCount = 0;
  let layoutSel: number | null = null;
  // PV30 — PLACEMENT LIBRE : second mode d'édition, en parallèle de la lattice (jamais à
  // sa place). `freeMode` off = comportement historique strict, `freeState` reste null.
  let freeMode = false;
  let freeState: FreeLayoutState | null = null;
  let freeMargins: FreeMargins = { ...DEFAULT_FREE_MARGINS };
  let layoutPlan:
    | { pack: PackResult; grid: PanelGrid; tiltDeg: number; family: ConfigFamily; flush: boolean }
    | null = null;

  // Plafond « panneaux nécessaires » (Change A) : dicté par la facture, PERSISTE à
  // travers les bascules d'orientation/calepinage et l'édition d'obstacles. Posés =
  // min(neededPanels, ce qui tient). `neededAuto` : tant que vrai, on le redérive de
  // la facture ; un réglage manuel (+/−/saisie) le fige jusqu'au prochain changement
  // de facture ou nouveau tracé.
  let neededPanels = 0;
  let neededAuto = true;
  // L2 — vrai dès que `applyDevisHydration` a tourné (devis OU affaire AO) : figé pour
  // toute la session, jamais remis à false. Lu par optimizer.ts (placedFor/buildPitchedLocks)
  // pour distinguer « besoin nul, mode lead » (remplir ce qui tient, historique) de
  // « besoin nul, mode devis » (cible vendue = 0 panneau, on ne pose RIEN).
  let devisMode = false;
  // CAL37 — le document hydraté porte-t-il une cible VENDUE ? Vrai par défaut (devis,
  // affaire AO) ; faux UNIQUEMENT quand l'appelant DIT que son document n'a aucun devis
  // derrière lui (`hydrate.devis.cibleVendue === false`, mode calepinage). Un besoin nul
  // n'est alors pas « zéro vendu » mais « rien de vendu » : l'optimiseur pose ce qui
  // tient, comme pour un lead sans facture. Figé pour la session, comme `devisMode`.
  let cibleVendue = true;

  // ═══════════ « PLUSIEURS ZONES » — modèle additif « zone sélectionnée » ═══════════
  // L'utilisateur trace la zone 1 (flux existant), puis peut en AJOUTER d'autres ; le
  // total SOMME tout. RISQUE MINIMAL : on ne rend JAMAIS toutes les zones en même temps
  // en 3D — la 3D montre la SEULE zone active (renderScene inchangé). Chaque zone est un
  // enregistrement : sa géométrie + un instantané de résultat. La zone ACTIVE est éditée
  // par le pipeline mono-zone existant ; sa géométrie VIVE EST l'état `vertices`/`obstacles`/
  // `roofType`/`pitchDeg`/`facingAzimuthDeg`/`neededPanels`/`neededAuto`. `activeAreaId`
  // désigne la zone en cours. On initialise avec UNE zone active (comportement mono-zone
  // strictement inchangé tant qu'il n'y a qu'une zone).
  // Plan de RE-RENDU d'une zone : tout ce qu'il faut pour redessiner son bâtiment +
  // ses panneaux SANS ré-optimiser. Stocké sur la zone ACTIVE à chaque renderScene ;
  // les AUTRES zones sont re-dessinées (subduées) à partir de leur plan, à leur vraie
  // position relative (offset GPS → ENU). `count` = nombre de panneaux RÉELLEMENT posés.
  // ACAL64 — l'identifiant vient de LA fabrique (`zones.ts::prochainId`) : max(n)+1 sur les
  // pans EXISTANTS, jamais un compteur de session qui repartait de zéro sur un dossier rouvert.
  let duDossier: ReturnType<typeof moduleUnique> = null; const newAreaRecord = (existants?: readonly { id: string }[]): AreaRecord =>
    panVierge(existants ?? areas, [], duDossier ?? moduleDeDepart(lireModulesDisponibles(opts.modulesDisponibles))); // ACAL913 ; toute pose neuve prend le panneau du dossier
  // PV19 — origine DEVIS mémorisée à l'hydratation (jamais devinée) : elle alimente le
  // meta de sérialisation par défaut. Null tant qu'aucun devis n'a hydraté le builder.
  let devisOrigin: { devisId: string | number | null; panelWatt: number | null; scenario: import('./roofPro11/prefill').LayoutScenario | null } | null = null;
  const areas: AreaRecord[] = [newAreaRecord([])]; // ACAL64 — `areas` n'existe pas encore ici
  let activeAreaId = areas[0].id;
  const activeArea = (): AreaRecord | undefined => areas.find((a) => a.id === activeAreaId);

  // — Contexte partagé pont vers les modules extraits (split modulaire). Les champs
  // d'état mutables sont exposés par accesseur : le code resté dans ce fichier garde
  // ses `let` bruts, les modules lisent/écrivent via `ctx.*` — comportement INCHANGÉ.
  const ctx: Ctx = {
    opts,
    svgBox: SVG_BOX,
    dom: {
      addAreaBtn,
      areasWindowEl,
      areasListEl,
      areasTotalPanelsEl,
      areasTotalKwcEl,
      areasTotalProdEl,
      areasTotalSavingsEl,
    },
    get vertices() {
      return vertices;
    },
    set vertices(v) {
      vertices = v;
    },
    get closed() {
      return closed;
    },
    set closed(v) {
      closed = v;
    },
    get obstacles() {
      return obstacles;
    },
    set obstacles(v) {
      obstacles = v;
    },
    get measurements() {
      return measurements;
    },
    set measurements(v) {
      measurements = v ?? [];
    },
    get selectedObsId() {
      return selectedObsId;
    },
    set selectedObsId(v) {
      selectedObsId = v;
    },
    get obstacleMode() {
      return obstacleMode;
    },
    set obstacleMode(v) {
      obstacleMode = v;
    },
    get drawStart() {
      return drawStart;
    },
    set drawStart(v) {
      drawStart = v;
    },
    get drawing() {
      return drawing;
    },
    set drawing(v) {
      drawing = v;
    },
    get suppressClick() {
      return suppressClick;
    },
    set suppressClick(v) {
      suppressClick = v;
    },
    get lastDraw() {
      return lastDraw;
    },
    set lastDraw(v) {
      lastDraw = v;
    },
    get moveObs() {
      return moveObs;
    },
    set moveObs(v) {
      moveObs = v;
    },
    get moveVertex() {
      return moveVertex;
    },
    set moveVertex(v) {
      moveVertex = v;
    },
    get obstacleMeshes() {
      return obstacleMeshes;
    },
    get sceneOrigin() {
      return sceneOrigin;
    },
    set sceneOrigin(v) {
      sceneOrigin = v;
    },
    get activePanelMesh() {
      return activePanelMesh;
    },
    set activePanelMesh(v) {
      activePanelMesh = v;
    },
    get activePanelCellIndex() {
      return activePanelCellIndex;
    },
    set activePanelCellIndex(v) {
      activePanelCellIndex = v;
    },
    get roofType() {
      return roofType;
    },
    set roofType(v) {
      roofType = v;
      refleterTypeDeToit(opts.roofType, v); // P1 — l'annulation rend aussi un type de toit : le sélecteur de la page le suit
    },
    get pitchDeg() {
      return pitchDeg;
    },
    set pitchDeg(v) {
      pitchDeg = v;
    },
    get facingAzimuthDeg() {
      return facingAzimuthDeg;
    },
    set facingAzimuthDeg(v) {
      facingAzimuthDeg = v;
    },
    get facingManual() {
      return facingManual;
    },
    set facingManual(v) {
      facingManual = v;
    },
    get overhangM() {
      return overhangM;
    },
    set overhangM(v) {
      overhangM = v;
    },
    get neededPanels() {
      return neededPanels;
    },
    set neededPanels(v) {
      neededPanels = v;
    },
    get neededAuto() {
      return neededAuto;
    },
    set neededAuto(v) {
      neededAuto = v;
    },
    get devisMode() {
      return devisMode;
    },
    get cibleVendue() {
      return cibleVendue;
    },
    get rec() {
      return rec;
    },
    set rec(v) {
      rec = v;
    },
    get useRecommended() {
      return useRecommended;
    },
    set useRecommended(v) {
      useRecommended = v;
    },
    get pitchedRec() {
      return pitchedRec;
    },
    set pitchedRec(v) {
      pitchedRec = v;
    },
    get sel() {
      return sel;
    },
    set sel(v) {
      sel = v;
    },
    pinned,
    pitchedLocks,
    get pvgisPerKwc() {
      return pvgisPerKwc;
    },
    set pvgisPerKwc(v) {
      pvgisPerKwc = v;
    },
    get pitchedPvgisPerKwc() {
      return pitchedPvgisPerKwc;
    },
    set pitchedPvgisPerKwc(v) {
      pitchedPvgisPerKwc = v;
    },
    pvgisCache,
    v4YieldCache,
    pitchedYieldCache,
    get liveResult() {
      return liveResult;
    },
    set liveResult(v) {
      liveResult = v;
    },
    get pitchedLiveResult() {
      return pitchedLiveResult;
    },
    set pitchedLiveResult(v) {
      pitchedLiveResult = v;
    },
    get matrixResult() {
      return matrixResult;
    },
    set matrixResult(v) {
      matrixResult = v;
    },
    get matrixSort() {
      return matrixSort;
    },
    set matrixSort(v) {
      matrixSort = v;
    },
    get matrixFilter() {
      return matrixFilter;
    },
    set matrixFilter(v) {
      matrixFilter = v;
    },
    areas,
    get activeAreaId() {
      return activeAreaId;
    },
    set activeAreaId(v) {
      activeAreaId = v;
    },
    activeArea,
    get prodMonth() {
      return prodMonth;
    },
    set prodMonth(v) {
      prodMonth = v;
    },
    get prodSpecificDate() {
      return prodSpecificDate;
    },
    set prodSpecificDate(v) {
      prodSpecificDate = v;
    },
    get prodScaled() {
      return prodScaled;
    },
    set prodScaled(v) {
      prodScaled = v;
    },
    get prodPanels() {
      return prodPanels;
    },
    set prodPanels(v) {
      prodPanels = v;
    },
    get centroidLat() {
      return latitudeDuCalcul(ctx, centroidLat); // T4-X2-005 — site non localisé : le lieu de la simulation
    },
    set centroidLat(v) {
      centroidLat = v;
    },
    get sunHour() {
      return sunHour;
    },
    set sunHour(v) {
      sunHour = v;
    },
    get sunDay() {
      return sunDay;
    },
    set sunDay(v) {
      sunDay = v;
    },
    shadeObstructions,
    environment,
    exclusionZones,
    setbacks, // ACAL31 — référence stable, relue par `appliquerHydratationAuCtx`
    get shadeFactors() {
      return shadeFactors;
    },
    set shadeFactors(v) {
      shadeFactors = v;
    },
    get shadeAnnualFactor() {
      return shadeAnnualFactor;
    },
    set shadeAnnualFactor(v) {
      shadeAnnualFactor = v;
    },
    get climateBandOn() {
      return climateBandOn;
    },
    set climateBandOn(v) {
      climateBandOn = v;
    },
    get consMode() {
      return consMode;
    },
    set consMode(v) {
      consMode = v;
    },
    get consCurve() {
      return consCurve;
    },
    set consCurve(v) {
      consCurve = v;
    },
    get consHandEdited() {
      return consHandEdited;
    },
    set consHandEdited(v) {
      consHandEdited = v;
    },
    get consAppliances() {
      return consAppliances;
    },
    set consAppliances(v) {
      consAppliances = v;
    },
    get consDailyTarget() {
      return consDailyTarget;
    },
    set consDailyTarget(v) {
      consDailyTarget = v;
    },
    get consApplCounter() {
      return consApplCounter;
    },
    set consApplCounter(v) {
      consApplCounter = v;
    },
    get consSeasonal() {
      return consSeasonal;
    },
    set consSeasonal(v) {
      consSeasonal = v;
    },
    get consSummerFactor() {
      return consSummerFactor;
    },
    set consSummerFactor(v) {
      consSummerFactor = v;
    },
    get consWinterFactor() {
      return consWinterFactor;
    },
    set consWinterFactor(v) {
      consWinterFactor = v;
    },
    get centroid() {
      return centroid;
    },
    set centroid(v) {
      centroid = v;
    },
    get prodScope() {
      return prodScope;
    },
    set prodScope(v) {
      prodScope = v;
    },
    get prodDay() {
      return prodDay;
    },
    set prodDay(v) {
      prodDay = v;
    },
    get prodToken() {
      return prodToken;
    },
    set prodToken(v) {
      prodToken = v;
    },
    get prodPerKwc() {
      return prodPerKwc;
    },
    set prodPerKwc(v) {
      prodPerKwc = v;
    },
    get prodSource() {
      return prodSource;
    },
    set prodSource(v) {
      prodSource = v;
    },
    get prodTarget() {
      return prodTarget;
    },
    set prodTarget(v) {
      prodTarget = v;
    },
    get prodPlaneKey() {
      return prodPlaneKey;
    },
    set prodPlaneKey(v) {
      prodPlaneKey = v;
    },
    get layoutMode() {
      return layoutMode;
    },
    set layoutMode(v) {
      layoutMode = v;
    },
    get layoutState() {
      return layoutState;
    },
    set layoutState(v) {
      layoutState = v;
    },
    get layoutPlan() {
      return layoutPlan;
    },
    set layoutPlan(v) {
      if (v !== layoutPlan) ctx.poseRejouee = null; // Lot 69 (reprise) — un plan ré-écrit peut porter d'autres panneaux (re-pavage)
      layoutPlan = v;
    },
    get layoutOptimalCount() {
      return layoutOptimalCount;
    },
    set layoutOptimalCount(v) {
      layoutOptimalCount = v;
    },
    get layoutSel() {
      return layoutSel;
    },
    set layoutSel(v) {
      layoutSel = v;
    },
    // PV30 — placement libre.
    get freeMode() {
      return freeMode;
    },
    set freeMode(v) {
      freeMode = v;
    },
    get freeState() {
      return freeState;
    },
    set freeState(v) {
      if (v !== freeState) ctx.poseRejouee = null; // Lot 69 (reprise) — d'autres panneaux libres
      freeState = v;
    },
    get freeMargins() {
      return freeMargins;
    },
    set freeMargins(v) {
      freeMargins = v;
    },
  };
  const graphs = createGraphs(ctx);
  const prefill = createPrefill(ctx);
  const prefillLead = prefill.prefillLead;
  // CALX109/CALX110 câblage — le catalogue CHOISISSABLE de la société, lu UNE fois (les
  // options sont figées au boot). Sans catalogue (droits, réseau, société sans fiche
  // « module »), il est VIDE : l'atelier pose son module par défaut, NOMMÉ, et le document
  // repart identique à celui d'aujourd'hui, octet pour octet.
  const catalogueModulesAtelier = lireModulesDisponibles(opts.modulesDisponibles).choisissables;
  // CALX97 câblage — crochets d'écran de `createZones` : sans eux, une rotation, un
  // redimensionnement ou une duplication de pan changeait le document sans que la carte
  // bouge (il fallait un autre geste pour la rafraîchir). Wrappers PARESSEUX : les
  // bindings `redrawTrace`/`redrawObstacles`/`recalc` sont déclarés plus bas et ne sont
  // lus qu'à l'exécution du crochet (même patron que `createConsumption` ci-dessous).
  const zones = createZones(ctx, {
    redrawTrace: () => redrawTrace(), // CALX97 câblage
    redrawObstacles: () => redrawObstacles(), redrawEnvironment: () => obstaclesUi.redrawEnvironment(), // CALX97 câblage · ACAL515
    recalc: () => recalc(), // CALX97 câblage
    setStatus: (msg: string) => setStatus(msg), // CALX97 câblage
    apresRendu: () => { formesToit.rafraichir(); toitParCotes.rafraichir(); }, relireBatiment: () => shadingUi.syncHeightUi(), // ACAL410 · ACAL422 · BATIMENT-AFFICHE
    selectArea: (id: string) => selectArea(id), // ACAL554
    accesVivant: () => shadingUi.solarAccess()?.average ?? null, // ACAL728
    etatCarte: () => optimizer.etatCarte(), actifSeulementVu: () => panActifSeulementVu(ctx, () => geometrieZoneActive(ctx)), // ACAL853, ACAL2167
  });
  // ACAL422 — « Créer le toit » : longueur × largeur × orientation saisies, contour fermé par `close`.
  const toitParCotes = monterToitParCotes({
    ancre: addAreaBtn, vide: () => !closed && vertices.length === 0, setStatus: (m) => setStatus(m),
    centre: () => { const c = map.getCenter?.(); return c ? [c.lng, c.lat] : null; }, hydratation: opts.hydrate, zoom: () => map.getZoom?.() ?? Number.NaN, forme: () => formesToit.formeEnAttente(), // P93-01 · E110-1
    creer: (anneau) => { localiserSiTraceVisible(ctx, typeof map.getZoom === 'function' ? map.getZoom() : Number.NaN); vertices = anneau; close(); }, // T4-U4-013 — créé sur le toit VU : site localisé
    // Critique D1 — l'enveloppe (à 1e-6°, ~10 cm) de tous les pans FERMÉS tels que dessinés : le pan actif se lit vivant, les autres
    // dans leur enregistrement. Elle ne bouge pas à la découpe d'un pan, bouge à un ajout, un recotage, un effacement.
    empreinte: () => {
      const pts = areas.flatMap((a) => (a.id === activeAreaId ? (closed ? vertices : []) : a.vertices));
      if (pts.length === 0) return '';
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => v.toFixed(6)).join('|');
    },
    relues: () => ctx.documentRelu?.[CLE_COTES_TOIT], // ACAL1706 — les cotes saisies reviennent à la réouverture
  });
  // ACAL410 — « Forme du toit » : un clic remplace le pan actif par les pans de la forme.
  let idsDecoupe = new Set<string>(); // ACAL1735 — les pans de la dernière découpe : une confirmation de pente vaut pour eux
  const formesToit = monterFormesToit({
    ancre: addAreaBtn, contour: () => (closed ? vertices : []), pente: () => pitchDeg, existants: () => areas, surChoix: () => toitParCotes.rafraichir(), // E110-1
    obstacles: () => obstacles.length, setStatus: (m) => setStatus(m), mettreAPlat: () => setRoofType('flat'), remettreEnPente: () => setRoofType('pitched'), pansVivants: () => areas.map((a) => (a.id === activeAreaId ? { ...a, vertices: closed ? vertices : a.vertices, roofType, facingAzimuthDeg } : a)), panActifId: () => activeAreaId, // ACAL2081 — la tuile lit le pan actif VIVANT
    appliquer: (pans) => { heriterDuPanDecoupe(activeArea(), { neededPanels, neededAuto }, pans, opts.chiffrage !== undefined); // ACAL1448 — taille et module du pan découpé
      idsDecoupe = idsDeLaDecoupe(pans);
      areas.splice(Math.max(0, areas.findIndex((a) => a.id === activeAreaId)), 1, ...pans);
      poserRetraitsSurPansDecoupes(ctx, pans); // ACAL1504 — le pan remplacé emportait la table de la société posée à sa fermeture
      activeAreaId = pans[0].id;
      loadArea(pans[0]);
      renderAreasPanel();
    },
  });
  const liveActiveResult = zones.liveActiveResult;
  const snapshotActiveAreaResult = zones.snapshotActiveAreaResult;
  const snapshotActiveAreaGeometry = zones.snapshotActiveAreaGeometry;
  const syncAddAreaButton = zones.syncAddAreaButton;
  const renderAreasPanel = zones.renderAreasPanel;
  const setAreaBuilding = zones.setAreaBuilding;
  // W68 — « Affiner ma consommation ». Les dépendances optimiseur/facture sont
  // injectées en wrappers paresseux (les bindings sont déclarés plus bas).
  const consumption = createConsumption(
    ctx,
    {
      consWindowEl,
      consToggleEl,
      consPanelEl,
      consTotalEl,
      consSelfEl,
      consSavingsEl,
      consBattEl,
      consGraphEl,
      consInputsEl,
      consRecalEl,
      consResetEl,
      consPaybackEl,
      consSeasonalToggleEl,
      consSeasonalControlsEl,
      consSummerFactorEl,
      consWinterFactorEl,
      consMonthlyChartEl,
      applKindEl,
      applAddEl,
      applAcEl,
      acBtuEl,
      acEerEl,
      acHoursEl,
      acWattsEl,
      applEvEl,
      evKwEl,
      evHoursEl,
      evKmEl,
      applNoteEl,
      applListEl, billEl, billKwhEl, // ACAL311 — la facture et ses kWh/an
    },
    {
      renderActive: () => renderActive(),
      clampNeeded: (n) => clampNeeded(n),
      monthlyBill: () => monthlyBill(),
      fmt1,
    },
  );
  const renderConsumption = consumption.renderConsumption;
  // W50 — fenêtre « Production estimée ». `renderLayoutPanel` est injectée en wrapper
  // paresseux (fonction déclarée plus bas, hoistée mais référencée à l'exécution).
  const prodWindow = createProdWindow(
    ctx,
    {
      prodWindowEl,
      prodScopeWrap,
      prodMonthPickerEl,
      prodMonthLabelEl,
      prodDayPickerEl,
      prodDayLabelEl,
      prodDayResetEl,
      prodHeadlineEl,
      prodSubEl,
      prodGraphEl,
      prodSourceEl,
      prodSavingsEl,
    },
    {
      graphs,
      renderConsumption,
      renderLayoutPanel: () => renderLayoutPanel(),
      snapshotActiveAreaResult,
      renderAreasPanel,
      // ACAL1501 — wrapper paresseux : `shadingUi` est construit plus bas ; appelé seulement à l'arrivée d'un rendement.
      rendementArrive: () => shadingUi.suivreRendement(),
    },
  );
  const updateProductionWindow = prodWindow.updateProductionWindow;
  const prodConfigFromState = prodWindow.prodConfigFromState;
  const syncProductionWindow = prodWindow.syncProductionWindow;
  // V6 — MATRICE (toit plat). `renderConfig`/`monthlyBill` injectés en wrappers
  // paresseux (déclarés plus bas, référencés à l'exécution).
  const matrix = createMatrix(ctx, {
    renderConfig: (o) => optimizer.renderConfig(o),
    monthlyBill: () => monthlyBill(),
    obstructionRings, obstructionClearances, setbacksOf, apresBalayage: () => { renderMatrixOptimumCard(); optimizer.renderVariantCards(); }, // demande croisée — retraits/dégagements du balayage, comme buildMatrix ; L94 (Q6)
  });
  const paintComparison = matrix.paintComparison;
  const renderMatrixRow = matrix.renderMatrixRow;
  const highlightRow = matrix.highlightRow;
  const recomputeMatrix = matrix.recomputeMatrix;
  const setMatrixSort = matrix.setMatrixSort;

  const monthlyBill = (): number => lireFactureSaisie(billEl);

  // — Three.js —
  // CAL48 — fournisseur d'imagerie ACTIF (registre `lib/roofConfig`), résolu depuis la
  // section `imagerie` des réglages société. Aucun contexte ⇒ null ⇒ attribution vide.
  const activeImageryProvider = opts.imagery
    ? resolveImageryProvider(opts.imagery, { maptilerKey: opts.maptilerKey, mapboxToken: opts.mapboxToken })
    : null;
  const activeImageryAttribution = activeImageryProvider
    ? [imageryAttribution(activeImageryProvider, opts.imagery)]
    : [];

  const depart = styleDeDepart({ maptilerKey: opts.maptilerKey, mapboxToken: opts.mapboxToken, imagery: opts.imagery });
  const map = new maplibregl.Map({
    container: mapEl,
    // Imagerie satellite : Mapbox (Maxar Vivid, plus nette sur le Maroc) si un
    // token PUBLIC_MAPBOX_TOKEN est posé, sinon REPLI inchangé sur le style
    // hybride MapTiler. La géolocalisation/recherche reste sur MapTiler (clé
    // toujours requise) — Mapbox n'apporte QUE l'imagerie.
    style: depart.style as maplibregl.StyleSpecification | string,
    center: MOROCCO_CENTER,
    zoom: 5,
    pitch: 0,
    maxPitch: 75,
    // ACAL1422 — l'atelier ERP relève le plafond de la carte (22 = simple défaut de MapLibre) ; le site public garde le défaut.
    ...(opts.chiffrage !== undefined ? { maxZoom: ZOOM_MAX_CARTE_ATELIER } : {}),
    // CAL48 — l'attribution du fournisseur ACTIF est VISIBLE sur la carte (exigence du
    // registre : un fournisseur sans attribution affichée n'est pas utilisable). Sans
    // contexte d'imagerie, `customAttribution` est vide et le contrôle est identique.
    attributionControl: { compact: true, customAttribution: activeImageryAttribution },
    fadeDuration: opts.reducedMotion ? 0 : 300,
    ...optionsGestesCarte(window), // ACAL952
  });
  opts.onReady?.();

  brancherRepliImagerie(map, setStatus, opts.maptilerKey, depart.refusee); // ACAL377 — style refusé ⇒ fond de repli
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  // W91 — bouton « ma position » : GeolocateControl natif de MapLibre (aucune dépendance
  // ajoutée). Sur `geolocate`, on recentre nous-mêmes en zoom 19 (le contrôle natif ne
  // garantit pas le zoom toit) en respectant reduced-motion (jumpTo sinon flyTo).
  const geolocate = new maplibregl.GeolocateControl({
    positionOptions: { enableHighAccuracy: true },
    trackUserLocation: false,
    showUserLocation: true,
  });
  map.addControl(geolocate, 'top-right');
  geolocate.on('geolocate', (e: { coords?: { longitude: number; latitude: number } }) => {
    const c = e?.coords;
    if (!c) return;
    const target = { center: [c.longitude, c.latitude] as LngLat, zoom: 19, pitch: 0 } as const;
    if (opts.reducedMotion) map.jumpTo(target);
    else map.flyTo({ ...target, essential: true });
  });
  map.doubleClickZoom.disable();

  // W69 — « Personnaliser la disposition ». `renderScene`/`renderActive`/`obstacleMode`
  // sont déclarés plus bas : injectés en wrappers paresseux (hoistés, référencés à
  // l'exécution). Le module câble lui-même +/−/reset/grille tactile/glissé 3D.
  let barreSelection: { rafraichir: () => void } | undefined; // ACAL411
  const layoutEditor = createLayoutEditor(ctx, {
    map,
    onSelectionChange: () => barreSelection?.rafraichir(), // ACAL411
    renderScene: (pack, grid, tiltDeg, family, maxCount, flush, occupiedSet) =>
      renderScene(pack, grid, tiltDeg, family, maxCount, flush, occupiedSet),
    prodConfigFromState,
    updateProductionWindow: (cfg) => { updateProductionWindow(cfg); optimizer.peindreCartePosee(cfg.panels); }, // ACAL1900 — la carte suit la pose tenue (ERP)
    snapshotActiveAreaResult,
    renderAreasPanel,
    renderActive: () => renderActive(),
    isObstacleMode: () => obstacleMode,
    // W88 — surlignage/pick des panneaux 3D : `setPanelHighlight` (scene3d) est déclaré plus
    // bas → wrapper paresseux (référencé seulement à l'exécution d'un survol/clic 3D).
    setPanelHighlight: (cellIndex) => setPanelHighlight(cellIndex),
    // PV29 — surlignage d'une SÉLECTION (plusieurs panneaux + survol + refus rouge). Même
    // wrapper paresseux : `setPanelSelection` (scene3d) est déclaré plus bas.
    setPanelSelection: (selected, hover, refused) => setPanelSelection(selected, hover, refused),
    // PV25 — le nudge d'azimut passe par le recalc COMPLET de l'entrée, qui capture puis
    // re-snappe la disposition personnalisée (wrapper paresseux : recalc est déclaré plus bas).
    recalcWithReenter: () => recalc(),
    rendrePose: (...a) => rendrePose(...a), // R105-12 — réglages de pose et pavage d'une photo
    empreintePoseVivante: () => empreintePoseVivante(geometrieZoneActive(ctx)), // Lot 69 (reprise) — prise à la fin du rejeu
  });
  // `renderLayoutPanel` est appelé depuis l'entrée (injecté dans la fenêtre de production) ;
  // W79 — `occupiedCenters`/`reenterCustomLayout` permettent à recalc() de re-entrer la
  // disposition personnalisée (re-snap sur la nouvelle lattice) après une édition d'obstacle
  // ou d'axe pendant que l'éditeur est ouvert. Les autres méthodes pilotent le câblage interne.
  barreSelection = creerBarreSelection({ hote: () => map.getContainer?.() ?? null, editeur: layoutEditor, setStatus: (m) => setStatus(m), photographier: () => ctx.pushWorkshopHistory?.() }); // ACAL411 + ACAL418
  monterChampsCoupures(ctx, { recalc: () => recalc() }); monterChampPortee(ctx, { recalc: () => recalc() }); monterChampsChassis(ctx, { recalc: () => recalc() }); grouperStructurePose(); // ACAL576, ACAL579, ACAL585, ACAL1522 — rubriques « Structure et pose », hors du panneau de déplacement
  const renderLayoutPanel = layoutEditor.renderLayoutPanel;
  const occupiedCenters = layoutEditor.occupiedCenters;
  const reenterCustomLayout = layoutEditor.reenterCustomLayout;

  // — Obstacles (zones d'exclusion). `recalc` est déclaré plus bas : injecté en wrapper
  // paresseux. Le module câble lui-même le bouton « ajouter »/« effacer » + l'édition
  // numérique ; l'entrée garde le DISPATCHER carte (partagé avec le tracé) qui appelle
  // beginDraw/moveDraw/endDraw/tryBeginMove/doMove/endMove.
  const obstaclesUi = createObstaclesUi(ctx, {
    map,
    recalc: () => recalc(), selectArea: (id) => selectArea(id, true), // lot 65 — un obstacle rejoint le pan qui contient son centre ; Rejeu 32 — sans recadrer la caméra
    setStatus,
    // W92 — wrapper paresseux : `redrawTrace` (du module mapDraw) est assigné plus bas ;
    // référencé seulement à l'exécution d'un glissé-sommet, donc pas de TDZ.
    redrawTrace: () => redrawTrace(),
    // CAL66/CAL67 — wrapper paresseux vers `shadingUi` (construit plus bas) : un obstacle
    // à hauteur saisie ou un objet d'environnement OMBRE réellement, donc toute
    // modification doit recalculer la matrice de dérate + la carte d'accès solaire.
    recomputeShading: () => shadingUi.recomputeShading(),
    // CALX403 câblage — les modules POSÉS (repère + emprise au sol) : sans eux, le bandeau
    // d'allée ne parlait QUE du couloir et ne pouvait nommer aucun module en travers.
    modulesPoses: () => modulesPosesPourAllees(), // CALX403 câblage
    positionsPoigneesEcran: () => scene3d.positionsPoigneesEcran(), // ACAL1185 — paresseux : scene3d est construit plus bas
  });
  // CALX403 câblage — et la scène 3D teinte ces mêmes modules (module `teinteAllees.ts`).
  // Source relue à CHAQUE rendu : une allée tracée entre deux rendus se voit aussitôt.
  poserSourceCellulesSurAllees(ctx, () => cellulesSurAlleesCourantes()); // CALX403 câblage
  const redrawObstacles = obstaclesUi.redrawObstacles;
  const redrawExclusionZones = obstaclesUi.redrawExclusionZones; // CAL69 — zones d'exclusion, même cadence que les obstacles
  const clearPreview = obstaclesUi.clearPreview;
  const objetsSite = monterObjetsSite(ctx, { selectArea: (id) => selectArea(id), selectObstacle: (id) => obstaclesUi.selectObstacle(id) }); // ACAL533
  obstaclesUi.apresRedessin(objetsSite.redessiner); // ACAL1409 — pose, glissé, suppression et hydratation redessinent le tableau
  const syncObsEdit = () => { obstaclesUi.syncObsEdit(); objetsSite.redessiner(); }; // le tableau suit chaque pose
  const selectObstacle = obstaclesUi.selectObstacle;
  const obstacleAtPoint = obstaclesUi.obstacleAtPoint;
  const setObstacleMode = obstaclesUi.setObstacleMode;
  const beginDraw = obstaclesUi.beginDraw;
  const moveDraw = obstaclesUi.moveDraw;
  const endDraw = obstaclesUi.endDraw;
  const tryBeginMove = obstaclesUi.tryBeginMove;
  const doMove = obstaclesUi.doMove;
  const endMove = obstaclesUi.endMove;
  // W92 — glissé d'un SOMMET du tracé (généralisation du glissé d'obstacle).
  const tryBeginVertexMove = obstaclesUi.tryBeginVertexMove;
  const doVertexMove = obstaclesUi.doVertexMove;
  const endVertexMove = obstaclesUi.endVertexMove;

  // ═══════════ CAL102 — outil de MESURE (distance/surface/angle) ═══════════
  // Le module porte la géométrie + la session ; l'entrée ne fait que router les clics
  // carte vers `addPoint` quand une session est active (même esprit que `obstacleMode`)
  // et redessiner un calque GeoJSON dédié (jamais mélangé au tracé/aux obstacles).
  const mesureBtns: Record<MeasureKind, HTMLButtonElement | null> = {
    distance: $<HTMLButtonElement>('rp9-mesure-distance'),
    area: $<HTMLButtonElement>('rp9-mesure-area'),
    angle: $<HTMLButtonElement>('rp9-mesure-angle'),
  };
  const mesureFinishBtn = $<HTMLButtonElement>('rp9-mesure-finish');
  const mesureCancelBtn = $<HTMLButtonElement>('rp9-mesure-cancel');
  const mesureNoteEl = $('rp9-mesure-note');
  const mesureListEl = $('rp9-mesure-list');
  const mesureUi = createMesureUi(ctx, { render: () => renderMeasurements() });
  const reperesUi = createReperesUi(ctx, map as never, { setStatus: (m) => setStatus(m) }); // ACAL593 — panneau sous #rp9-mesure-list
  function mesureEmptyGeoJSON() {
    return { type: 'FeatureCollection', features: [] } as const;
  }
  function renderMeasurements() {
    const src = map.getSource?.('rp9-mesure') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      const features: object[] = [];
      const pushLine = (kind: MeasureKind, points: LngLat[], label: string) => {
        if (points.length < 2) return;
        const coords = kind === 'area' ? [...points, points[0]] : points;
        features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: { label } });
      };
      for (const m of mesureUi.list()) pushLine(m.kind, m.points, `${m.label ? `${m.label} — ` : ''}${formatMeasure(m)}`);
      const kind = mesureUi.activeKind();
      if (kind) {
        const pts = mesureUi.sessionPoints();
        pushLine(kind, pts, isMeasureValid({ kind, points: pts }) ? formatMeasure({ kind, points: pts }) : '…');
      }
      src.setData({ type: 'FeatureCollection', features } as never);
    }
    for (const k of Object.keys(mesureBtns) as MeasureKind[]) mesureBtns[k]?.setAttribute('aria-pressed', String(mesureUi.activeKind() === k));
    const active = mesureUi.isActive();
    if (mesureFinishBtn) mesureFinishBtn.hidden = !active;
    if (mesureCancelBtn) mesureCancelBtn.hidden = !active;
    if (mesureNoteEl) {
      mesureNoteEl.textContent = active
        ? `Touchez la carte pour poser des points (${mesureUi.sessionPoints().length} posé${mesureUi.sessionPoints().length > 1 ? 's' : ''}).`
        : '';
    }
    if (mesureListEl) {
      const list = mesureUi.list();
      mesureListEl.innerHTML = list.length
        ? list.map((m) => `<li>${esc(m.label ?? m.kind)} — ${esc(formatMeasure(m))}</li>`).join('')
        : '';
    }
  }
  for (const k of Object.keys(mesureBtns) as MeasureKind[]) {
    mesureBtns[k]?.addEventListener('click', () => {
      mesureUi.begin(k);
      setStatus('Touchez la carte pour poser vos points de mesure.');
    });
  }
  mesureFinishBtn?.addEventListener('click', () => {
    const m = mesureUi.finish();
    setStatus(m ? `Mesure posée — ${formatMeasure(m)}.` : 'Encore un point ou deux avant de pouvoir terminer.');
  });
  mesureCancelBtn?.addEventListener('click', () => mesureUi.cancel());

  // ═══════════ ACAL233 — la PARCELLE (clé racine `parcelle`) ═══════════
  // Les boutons n'existent que dans le DOM complet de l'ERP (BuilderDom.jsx) : la page publique
  // (captureOnly) ne les porte jamais, donc `parcelleBtn` y est null et rien n'est câblé.
  const parcelleBtn = $<HTMLButtonElement>('rp9-parcelle');
  const parcelleClearBtn = $<HTMLButtonElement>('rp9-parcelle-clear');
  const parcelleUi = createParcelleUi(ctx, { render: () => renderParcelle(), setStatus: (m) => setStatus(m) });
  function renderParcelle() {
    const src = map.getSource?.('rp9-parcelle') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      const features: object[] = [];
      const pts = parcelleUi.isActive() ? parcelleUi.sessionPoints() : (ctx.parcelle?.vertices ?? []);
      if (pts.length >= 2) {
        const anneau = parcelleUi.isActive() ? pts : [...pts, pts[0]];
        features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: anneau }, properties: {} });
      }
      src.setData({ type: 'FeatureCollection', features } as never);
    }
    if (parcelleBtn) {
      parcelleBtn.textContent = parcelleUi.isActive() ? 'Terminer la parcelle' : 'Parcelle';
      parcelleBtn.setAttribute('aria-pressed', String(parcelleUi.isActive()));
    }
    if (parcelleClearBtn) parcelleClearBtn.hidden = !ctx.parcelle && !parcelleUi.isActive();
  }
  parcelleBtn?.addEventListener('click', () => {
    if (parcelleUi.isActive()) parcelleUi.finish();
    else parcelleUi.begin();
  });
  parcelleClearBtn?.addEventListener('click', () => {
    parcelleUi.clear();
    setStatus('Parcelle effacée — enregistrez pour la retirer du document.');
  });

  // WJ19 — « Ombres voisines » (shadow-tracing → dérate honnête). Le module câble
  // lui-même ses boutons/curseurs ; l'entrée route seulement le clic carte (plus bas)
  // et le reset. `renderActive` est déclaré plus bas → wrapper paresseux.
  const shadingUi = createShadingUi(ctx, {
    map,
    setStatus,
    recalcDisplays: () => redessinerEnTenant(ctx, renderActive), renderPoseTenue: () => layoutEditor.renderCustomLayout(), // ACAL1900 — l'ombrage redessine une pose tenue, sans la re-poser
    // WJ21 — wrapper paresseux : scene3d est construit plus bas ; cette closure n'est
    // appelée qu'après le boot (jamais pendant la TDZ du const scene3d).
    applyHeatmap: (colorFor) => scene3d.setSolarAccessHeatmap(colorFor),
    // CAL235 — application EXPLICITE de la proposition de retrait (annulable, CAL100).
    // Wrapper paresseux : `layoutEditor` est construit plus bas.
    removePanels: (cellIndexes) => layoutEditor.removeCells(cellIndexes),
  });

  // — Tracé du contour + recherche d'adresse (géocodage W75). Le module câble lui-même
  // le formulaire de recherche ; l'entrée garde la construction de la carte, le boot
  // map.on('load') (couche WebGL) et l'orchestration close().
  const mapDraw = createMapDraw(ctx, {
    map,
    setStatus,
    updateAreaReadout,
  });
  const { redrawTrace, addVertex, geocode } = mapDraw;

  // ═══════════ CALX128 câblage — L'ATELIER AU CLAVIER SUIT L'OUTIL COURANT ═══════════
  // `mapDraw` sert les gestes du mode `trace` et attend que l'hôte (a) lui DISE quel outil
  // est actif et (b) lui DONNE les gestes des autres modes. Sans ces deux lignes, le plan
  // clavier restait bloqué sur « trace » : les raccourcis de mesure existaient et testés,
  // mais aucune frappe ne les atteignait jamais.
  //
  // Mesure : `gestesMesure`. Obstacle et zone : `gestesObstacle` (Échap quitte l'outil, rien n'est posé — Lot 15) ;
  // les autres gestes y restent absents et `mapDraw` annonce qu'ils n'y sont pas disponibles.
  // Critique lot 25 (k) C1 + critique L (L4) — Suppr sur un hôte ERP (`onApiReady`) : la carte ne CÈDE le geste qu'à
  // un écran qui le prend vraiment et l'a DIT (`api.ecranDesRaccourcis(true)`, posé par `RaccourcisAtelier.jsx` à son
  // montage) ; sans lui (mode lead de `ToitureDesign`, coque sans contexte), elle retire elle-même la sélection, une fois.
  let ecransDesRaccourcis = 0;
  function supprimerSelection() {
    if (ctx.selectedObsId) {
      obstaclesUi.deleteSelected();
      return;
    }
    const choisis = layoutEditor.selection();
    if (choisis.length) layoutEditor.removeCells(choisis);
  }
  const supprClavier = typeof opts.onApiReady === 'function'
    ? {
      ecranMonte: () => ecransDesRaccourcis > 0,
      aRetirer: () => Boolean(ctx.selectedObsId) || layoutEditor.selection().length > 0,
      retirer: supprimerSelection,
    }
    : undefined;
  for (const m of ['obstacle', 'zone'] as const) mapDraw.enregistrerGestesClavier(m, gestesObstacle(obstaclesUi, supprClavier)); // Lot 15
  mapDraw.enregistrerGestesClavier('mesure', gestesMesure(mesureUi, mapDraw.curseurClavier)); // CALX128 câblage

  /** Le mode clavier DÉDUIT de l'état de l'atelier — jamais un mode mémorisé à part, qui
   *  divergerait au premier bouton câblé ailleurs (l'obstacle et la zone sont armés par
   *  `obstaclesUi`, pas par cette entrée). */
  function modeClavierCourant(): ModeClavier {
    if (mesureUi.isActive()) return 'mesure';
    if (ctx.obstacleMode) return ctx.pendingZoneNature ? 'zone' : 'obstacle';
    return 'trace';
  }
  function syncModeClavier() {
    mapDraw.setModeClavier(modeClavierCourant()); // CALX128 câblage
  }
  // Synchronisé en phase de CAPTURE : ce listener passe avant celui de `mapDraw` (posé en
  // bulle sur le même document), quel que soit l'ordre de création des modules. Le mode
  // est donc juste avant que le raccourci ne soit résolu, sans rien écouter d'autre.
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', syncModeClavier, true);
  }
  syncModeClavier();

  // CALX94 câblage — correction MANUELLE du type d'une arête. Le module crée lui-même ses
  // contrôles ; on ne lui passe PAS la carte, parce que c'est le dispatcher de clic de
  // cette entrée qui route le geste (`isEdgeMode()` / `handleMapClick`) — lui donner la
  // carte le ferait s'abonner en plus, et le clic serait traité deux fois. `redraw` est un
  // wrapper paresseux (`renderActive` est déclaré plus bas) : une correction de type
  // repeint le contour 2D et la scène, où la couleur d'arête est désormais lue.
  // CALX99 câblage — le module DIT que `redraw` doit pointer vers la MÊME re-résolution
  // qu'un clic sur un bouton cardinal : un azimut PRIS sur une arête doit recalculer la
  // POSE (pavage en pente), pas seulement repeindre son affichage. Même garde que les
  // boutons `[data-facing]` (pan en pente ET contour fermé) — sinon rien à re-poser.
  const edgesUi = createEdgesUi(ctx, {
    setStatus,
    redraw: () => {
      redrawTrace();
      renderActive();
      if (roofType === 'pitched' && closed) { pitchedRecompute(); syncFacingSlider(); syncFacingNote(); } // CALX99 câblage ; le curseur et la note de face suivent l'arête
    },
  });

  // ═══════ CALX108 câblage — CALER LE FOND : LA VIGNETTE ET SA SÉQUENCE ═══════
  // `mapDraw` portait déjà le mode « Caler le fond » et son `pointCalageFond`, mais
  // l'hôte ne pouvait produire AUCUN `pointImage` : l'image du fond n'était affichée
  // nulle part cliquable. `calageFondUi.ts` crée sa vignette (patron `obstaclesUi`),
  // ramène chaque clic aux PIXELS NATURELS du fichier (facteur de réduction) et annonce
  // chaque étape ; le clic carte lui est routé plus bas, comme pour le mode arêtes.
  //
  // La RESSOURCE du fond (URL servie + taille naturelle) n'existe que là où la page hôte
  // l'a passée : on la mémorise au passage, c'est la seule source du fichier à afficher.
  let ressourceFondCourante: RessourceFond = {};
  const calageFondUi = createCalageFondUi({
    hote: () => document.getElementById('rp9-fond-calage'),
    fond: () => ({
      url: ressourceFondCourante.url ?? null,
      tailleImage: ressourceFondCourante.tailleImage ?? null,
    }),
    modeOuvert: () => mapDraw.modeCalageFond(),
    poserPaire: (pointImage, ancre) => mapDraw.pointCalageFond(pointImage, ancre),
  });
  // La pastille « Caler le fond » appartient à `mapDraw` (son écouteur est posé AVANT
  // celui-ci, donc le mode est déjà à jour quand on rafraîchit) : la vignette apparaît
  // avec le mode et disparaît avec lui, sans qu'aucun des deux modules pilote l'autre.
  document.getElementById('rp9-fond-chip')
    ?.addEventListener('click', () => calageFondUi.rafraichir()); // CALX108 câblage

  // ═══════════ CALX122 câblage — L'OMBRAGE D'UN MODULE, AU SURVOL ═══════════
  // `shadingUi.moduleShadeTooltip(cellIndex)` rendait un texte prêt à afficher depuis
  // CALX122, et son en-tête disait lui-même que le câblage au survol restait un crochet :
  // il n'existait AUCUNE info-bulle dans l'atelier. Le module `infoBulleOmbrage.ts` crée
  // son `div` (patron `obstaclesUi`) ; ici on lui donne la cellule survolée — le MÊME
  // hit-test que le surlignage W88 (`layoutEditor.layoutPanelAt`), pour qu'elle parle
  // exactement du module doré sous le curseur.
  //
  // Sans mesure d'ombrage, `moduleShadeTooltip` DIT que rien n'est renseigné : l'info-bulle
  // affiche cette phrase, jamais un chiffre à la place d'une mesure absente.
  const infoBulleOmbrage = creerInfoBulleOmbrage({ hote: map.getContainer?.() ?? null });
  brancherSurvolModules(map, ctx, (p) => layoutEditor.layoutPanelAt(p as maplibregl.Point), shadingUi.moduleShadeTooltip, infoBulleOmbrage); brancherPoseDuPanActif(() => poseDessineeDuPanActif(ctx)); // ACAL1641 ; pan ouest — jamais « 0 » sous une pose

  const updateCompass = () => {
    if (compassArrow) compassArrow.style.transform = `rotate(${-map.getBearing()}deg)`;
  };
  map.on('rotate', updateCompass);
  map.on('pitch', updateCompass);
  updateCompass();

  // Change C : meshes d'obstacles 3D (transparents) suivis par id pour les DÉPLACER
  // en direct pendant un glissé, et l'origine ENU de la scène courante (centroïde).
  // Pont partagé (sur ctx) avec scene3d (rempli par renderScene) et obstaclesUi (drag).
  const obstacleMeshes = new Map<string, THREE.Mesh>();
  let sceneOrigin: LngLat = [0, 0];
  // W88 — InstancedMesh des panneaux de la zone active + mapping instance→cellule (lattice),
  // remplis par renderScene ; lus par l'éditeur de disposition pour le pick/highlight/suppr.
  let activePanelMesh: THREE.InstancedMesh | null = null;
  let activePanelCellIndex: number[] = [];

  const empty = { type: 'FeatureCollection', features: [] } as const;

  // L-MAP (fondateur 26/08/2026) — état du calque de référence géo-référencé,
  // HOISSÉ ici (au-dessus de map.on('load') plus bas, qui le LIT à sa
  // création) : la revue adversariale du 26/08 a jugé fragile de le déclarer
  // plus bas, sous couvert que `on('load')` s'exécute forcément après (vrai
  // aujourd'hui, mais un ordre de lecture qui ne dépend QUE d'un luxe
  // d'exécution asynchrone est un piège pour la prochaine modification).
  let referenceContourVisible = true;

  // — Scène 3D Three.js (couche WebGL custom MapLibre) : voir roofPro11/scene3d.ts. Le
  // module possède le renderer/scène/caméra/soleil + la photo de toit (W70) ; l'entrée
  // garde la construction de la carte et le boot map.on('load') (qui ajoute customLayer).
  const scene3d = sceneReprise(map, createScene3d(ctx, { map, lowEnd, shadowSize, setbacksOf })); // CALX101 — retrait d'acrotère réglé ; L92M — contexte WebGL perdu : la maison revient
  const customLayer = scene3d.customLayer;
  const disposeScene = scene3d.disposeScene;
  // R75 — le bandeau d'« Appliquer ce plan » s'efface dès qu'un rendu pose un AUTRE compte (jamais périmé).
  const bandeauDuPlan = creerBandeauDuPlan(() => statusEl?.textContent ?? '', () => { if (statusEl) statusEl.textContent = ''; });
  const renderScene: typeof scene3d.renderScene = (pack, grid, tiltDeg, family, maxCount, flush, occupiedSet) => {
    scene3d.renderScene(pack, grid, tiltDeg, family, maxCount, flush, occupiedSet);
    bandeauDuPlan.suivre(occupiedSet ? occupiedSet.size : Math.max(0, Math.min(grid.panels.length, Math.round(maxCount))));
  };
  const setPanelHighlight = scene3d.setPanelHighlight; // W88 — surlignage/pick des panneaux 3D
  const setPanelSelection = scene3d.setPanelSelection; // PV29 — surlignage d'une SÉLECTION 3D
  // CALX219 câblage — la couche électrique (CALX219/220/223) existait mais n'était JAMAIS
  // rendue : son `groupe` three.js n'était attaché à aucune scène. On la construit ici (au
  // lieu de l'intérieur du littéral `onApiReady`) pour pouvoir la DONNER à la scène, qui la
  // ré-attache après chaque `renderScene`. `electrique3d.ts` n'est pas modifié.
  const coucheElectrique = creerCoucheElectrique(ctx);
  scene3d.setCoucheElectrique(coucheElectrique.groupe);

  // — Moteur d'optimisation vivante (W34/V7 plat + W35/V8 pente + matrice V6 PVGIS) :
  // voir roofPro11/optimizer.ts. `syncChips`/`renderMatrixOptimumCard` sont déclarés plus
  // bas → injectés en wrappers paresseux (référencés à l'exécution, pas au boot). L'entrée
  // garde l'orchestration recompute()/recalc()/close() + le câblage DOM, qui appellent
  // ces fonctions via l'objet renvoyé.
  const optimizer = createOptimizer(ctx, {
    renderScene,
    paintComparison,
    highlightRow,
    syncProductionWindow,
    prefillLead,
    syncChips: () => syncChips(),
    renderMatrixOptimumCard: () => renderMatrixOptimumCard(),
    monthlyBill: () => monthlyBill(),
    factureCarte: () => factureCarteDe(monthlyBill(), opts.factureMensuelleMad), // ACAL777
    obstructionRings,
    obstructionClearances, // PV61 — dégagement par type d'obstacle
    setbacksOf, // PV63 — retraits latéral / extrémité / acrotère
    setStatus,
  });
  const liveResolveFlat = optimizer.liveResolveFlat;
  const liveResolvePitched = optimizer.liveResolvePitched;
  const renderSelection = optimizer.renderSelection;
  const renderConfig = optimizer.renderConfig;
  const pitchedRecompute = optimizer.pitchedRecompute;
  const resetFlatLocks = optimizer.resetFlatLocks;
  const resetPitchedLocks = optimizer.resetPitchedLocks;
  const computeMatrixPvgis = optimizer.computeMatrixPvgis;
  brancherPhotoReglages(ctx); // R105-12 — Annuler / Rétablir rend aussi les réglages de pose : voir roofPro11/gesteReglage.ts
  const rendrePose = creerRendrePose(ctx, {
    renderScene, renderConfig, repeindreCarte: optimizer.repeindreCarte,
    recalculer: (affiner) => { if (roofType === 'pitched') { pitchedRecompute(affiner); syncFacingNote(); } else recompute(affiner); },
    affiner: () => void (roofType === 'pitched' ? optimizer.refinePitchedPvgis() : computeMatrixPvgis()), apresResultats: () => { if (roofType === 'flat') { paintComparison(); renderMatrixOptimumCard(); optimizer.renderVariantCards(); } },
    panneaux: () => syncProductionWindow(), totaux: () => renderAreasPanel(), redessiner: () => { redrawTrace(); redrawObstacles(); },
    champs: () => { refleterTypeDeToitPlatOuPente(); syncChips(); syncFacingSlider(); syncFacingNote(); optimizer.syncEwUi(); syncPrioriteRemplissage(); }, refermer: () => { closed = true; masquerMarqueur(clientPinMarker); if (finishBtn) finishBtn.disabled = true; if (undoPointBtn) undoPointBtn.hidden = true; if (configPanel) configPanel.hidden = false; }, vider: () => { clearEditorState(); renderAreasPanel(); }, // Z1
  });

  // — Carte / tracé —
  map.on('load', () => {
    // L-MAP — calque de référence AJOUTÉ EN PREMIER : il reste sous le tracé en
    // cours/les obstacles/les points de sommet dans l'ordre d'empilement MapLibre
    // (chaque addLayer suivant se pose AU-DESSUS). Toujours ajouté, SOURCE VIDE au
    // départ (comme `rp9-obs` sans obstacle) puis peuplée par `setReferenceContour`
    // juste après (une SEULE façon de construire ce GeoJSON, jamais deux) — le
    // tunnel public et la preview (qui ne passent jamais `opts.referenceContour`)
    // restent visuellement inchangés.
    map.addSource('rp9-ref-contour', { type: 'geojson', data: empty as never });
    map.addLayer({
      id: 'rp9-ref-contour-fill',
      type: 'fill',
      source: 'rp9-ref-contour',
      layout: { visibility: referenceContourVisible ? 'visible' : 'none' },
      paint: { 'fill-color': GOLD, 'fill-opacity': 0.14 },
    });
    map.addLayer({
      id: 'rp9-ref-contour-line',
      type: 'line',
      source: 'rp9-ref-contour',
      layout: { visibility: referenceContourVisible ? 'visible' : 'none' },
      paint: { 'line-color': GOLD, 'line-width': 2, 'line-dasharray': [3, 2] },
    });
    setReferenceContour(referenceContourRing(opts.referenceContour));
    monterToitGriseSousTrace(map as never, () => ({ areas, activeAreaId, closed }), GOLD, () => { setReferenceContour(referenceContourRing(opts.referenceContour)); setReferenceContourVisible(referenceContourVisible); }); // ACAL1329
    map.addSource('rp9-line', { type: 'geojson', data: empty as never });
    map.addSource('rp9-pts', { type: 'geojson', data: empty as never });
    map.addSource('rp9-obs', { type: 'geojson', data: empty as never });
    map.addSource('rp9-obs-preview', { type: 'geojson', data: empty as never });
    map.addLayer({ id: 'rp9-line', type: 'line', source: 'rp9-line', paint: { 'line-color': GOLD, 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
    map.addLayer({ id: 'rp9-pts', type: 'circle', source: 'rp9-pts', paint: { 'circle-radius': 5, 'circle-color': GOLD, 'circle-stroke-color': '#070b1d', 'circle-stroke-width': 1.5 } });
    // Obstacles : remplissage (plus vif si sélectionné) + contour + étiquette L×l.
    map.addLayer({
      id: 'rp9-obs',
      type: 'fill',
      source: 'rp9-obs',
      paint: { 'fill-color': '#ff6b6b', 'fill-opacity': ['case', ['get', 'selected'], 0.5, 0.3] },
    });
    map.addLayer({
      id: 'rp9-obs-outline',
      type: 'line',
      source: 'rp9-obs',
      paint: { 'line-color': ['case', ['get', 'selected'], GOLD, '#ff6b6b'], 'line-width': ['case', ['get', 'selected'], 3, 1.5] },
    });
    // W1 : la taille de chaque obstacle s'affiche À LA FOIS sur la carte 2D
    // (cette étiquette symbol « L × l m ») ET sur la boîte en 3D (sprite, cf.
    // makeDimSprite, dans renderScene) — multi-obstacles lisibles dans les deux vues.
    map.addLayer({
      id: 'rp9-obs-label',
      type: 'symbol',
      source: 'rp9-obs',
      layout: { ...REGLAGE_ECART_TEXTE, 'text-field': ['get', 'dims'], 'text-size': 13, 'text-font': ['Open Sans Bold', 'Noto Sans Bold'], 'text-allow-overlap': true, 'symbol-placement': 'point', 'text-anchor': ['get', 'coteAncre'] as never, 'text-radial-offset': DECALAGE_COTE_OBSTACLE as never },
      paint: { 'text-color': '#0c1335', 'text-halo-color': '#ffffff', 'text-halo-width': 1 }, // ACAL2121 — repli ; l'atelier repeint aux jetons (monterCotesAretes)
    });
    // CAL69 — calque des ZONES (interdite/réservée/préférée), code couleur DISTINCT des
    // obstacles : la couleur vient de la nature, portée par la feature.
    map.addSource('rp9-zones', { type: 'geojson', data: empty as never });
    map.addLayer({
      id: 'rp9-zones',
      type: 'fill',
      source: 'rp9-zones',
      paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.28 },
    });
    map.addLayer({
      id: 'rp9-zones-outline',
      type: 'line',
      source: 'rp9-zones',
      paint: { 'line-color': ['get', 'color'], 'line-width': 2 },
    });
    map.addLayer({
      id: 'rp9-zones-label',
      type: 'symbol',
      source: 'rp9-zones',
      layout: { ...REGLAGE_TEXTE_ZONE, 'text-field': ['get', 'title'], 'text-size': 12, 'symbol-placement': 'point' },
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#070b1d', 'text-halo-width': 1.6 },
    });
    map.addLayer({
      id: 'rp9-obs-preview',
      type: 'line',
      source: 'rp9-obs-preview',
      paint: { 'line-color': GOLD, 'line-width': 2, 'line-dasharray': [1.5, 1] },
    });
    // CAL102 — calque des mesures (distance/surface/angle), distinct du tracé/obstacles.
    map.addSource('rp9-mesure', { type: 'geojson', data: mesureEmptyGeoJSON() as never });
    map.addLayer({
      id: 'rp9-mesure-line',
      type: 'line',
      source: 'rp9-mesure',
      paint: { 'line-color': '#7fb4e8', 'line-width': 2.5, 'line-dasharray': [1, 1] },
    });
    map.addLayer({
      id: 'rp9-mesure-label',
      type: 'symbol',
      source: 'rp9-mesure',
      layout: {
        'text-field': ['get', 'label'],
        'text-size': 12,
        'text-font': ['Open Sans Bold', 'Noto Sans Bold'],
        'symbol-placement': 'line-center',
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#070b1d', 'text-halo-width': 1.6 },
    });
    monterCotesAretes(map as never, () => areas.map((a) => (a.id === activeAreaId ? { sommets: vertices, ferme: closed, actif: true } : { sommets: a.vertices, ferme: true })), opts.chiffrage !== undefined); // ACAL1328 — atelier ERP seul
    // ACAL233 — calque de la parcelle (pointillés), distinct du tracé du toit.
    map.addSource('rp9-parcelle', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } as never });
    map.addLayer({
      id: 'rp9-parcelle-line',
      type: 'line',
      source: 'rp9-parcelle',
      paint: { 'line-color': '#ffd479', 'line-width': 2.5, 'line-dasharray': [2, 2] },
    });
    map.addLayer(customLayer); remonterEtiquettes(map); // ACAL2121 — les textes de la carte au-dessus de la 3D
    updateCompass();
    // W113 — HYDRATATION depuis un lead (étude Meriem) : sème le contour/pin du client
    // + les champs contact AVANT le géocodage, puis ferme le tracé et lance le calcul.
    // Quand `hydrate` est absent, ce bloc est sauté → boot inchangé.
    // PV19 — un DEVIS l'emporte sur un lead (il porte déjà le design vendu). Sans
    // `hydrate.devis`, cette ligne est un no-op et le boot lead est inchangé.
    const seeded = opts.hydrate?.devis
      ? applyDevisHydration(opts.hydrate.devis)
      : opts.hydrate?.lead
        ? applyHydration(opts.hydrate.lead)
        : false; if (seeded) noterVu(); // ACAL2167 — pan ouvert sans pose au document
    // W93 — `initialQuery` est programmatique : on auto-sélectionne le 1ᵉʳ résultat (vol
    // direct), au lieu d'ouvrir la liste de suggestions. On ne géocode pas si on a déjà
    // hydraté un contour/pin (le vol vers le lead l'emporte).
    if (!seeded && opts.initialQuery) void geocode(opts.initialQuery, true);
    else if (!seeded && !cadrerSurLeRepli(ctx, map, setStatus)) setStatus(consigneTrace('adresse', pointeurTactile(window)));
    shadingUi.relireSeuil(); // ACAL1921 — sans document (ni lead ni devis) le champ du seuil sort aussi de « chargement… »
    // ACAL68 — « hydratation terminée » : la page hôte pose le fond du document ICI, quand
    // `fondDuDocument()` décrit le document ouvert — jamais depuis `onApiReady` (appelé en
    // fin d'init, avant l'hydratation, quand il vaut null ou le fond du document PRÉCÉDENT).
    toitParCotes.siteCharge(); opts.onHydrationTerminee?.(); // P93-01 — la carte est sur le site : « Créer le toit » s'ouvre
  });

  /** W120 — atterrissage fiable (même garde que le pin, W113) pour un CONTOUR complet
   *  hydraté sans recherche d'adresse préalable : sans elle, `close()` → `go3DView()`
   *  ne fixe jamais de zoom lui-même (il ne fait que recentrer/pitcher), donc la caméra
   *  restait au zoom du BOOT (5, Maroc entier) même correctement CENTRÉE sur le toit —
   *  le bug rapporté (« vue très loin du toit »). `zoomToFitRing` calcule un niveau qui
   *  montre le contour ENTIER (indépendant de la taille du conteneur, pas fiable à
   *  l'hydratation) ; `resize()` + `jumpTo` instantané + re-assertion `once('idle')`
   *  protègent contre un redimensionnement React tardif, identique au pin. Appelée AVANT
   *  `close()` : `go3DView()` (dans `close()`) recentre/pitche ensuite sans jamais toucher
   *  au zoom posé ici, donc les deux s'accordent sans course ni animation concurrente. */
  function landCameraOnRoof(ring: LngLat[]) {
    if (ring.length < 3) return;
    let lng = 0;
    let lat = 0;
    for (const [x, y] of ring) { lng += x; lat += y; }
    const target = { center: [lng / ring.length, lat / ring.length] as LngLat, zoom: zoomToFitRing(ring), pitch: PITCH_VIEW } as const;
    const land = () => { map.resize(); map.jumpTo(target); };
    land();
    map.once('idle', land);
  }

  /* L-MAP (fondateur 26/08/2026 : « i want it visible on the map in the 3D
     layouter ») — calque GÉO-RÉFÉRENCÉ, PASSIF et NON ÉDITABLE, du contour
     ORIGINAL dessiné par le client (`opts.referenceContour`), distinct de la
     zone active éditable (`vertices`, seedée par `hydrate.*` ci-dessus et
     ENSUITE modifiable). Style délibérément DIFFÉRENT de `rp9-line` (le tracé
     en cours : pas de remplissage, tiret [2, 1.5], largeur 2.5) : ce calque
     porte un remplissage translucide + un tiret plus large [3, 2] + aucun
     point de sommet (`rp9-pts` n'en reçoit jamais) — jamais confondable avec
     un tracé en cours, une sélection PV34 ou un panneau (rendu en 3D par
     `scene3d`, une couche WebGL entièrement différente). Sans gestionnaire de
     clic/glissé enregistré sur ces layers : MapLibre ne les rend interactifs
     que si on les câble explicitement (queryRenderedFeatures/on('click', id,
     …)) — absent ici par construction, donc le tracé/glissé de panneau/la
     sélection de groupe-rangée (PV34) traversent ce calque sans le voir. */
  function referenceContourGeoJSON(ring: LngLat[] | null) {
    if (!ring || ring.length < 3) return empty;
    const closed = [...ring, ring[0]];
    return {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closed] } }],
    } as const;
  }
  function setReferenceContour(ring: LngLat[] | null) {
    const src = map.getSource('rp9-ref-contour') as maplibregl.GeoJSONSource | undefined;
    if (!src) return; // appelé avant map.on('load') : rien à peindre pour l'instant.
    src.setData(referenceContourGeoJSON(ring) as never);
  }
  function setReferenceContourVisible(visible: boolean) {
    referenceContourVisible = visible;
    const vis = visible ? 'visible' : 'none';
    if (map.getLayer('rp9-ref-contour-fill')) map.setLayoutProperty('rp9-ref-contour-fill', 'visibility', vis);
    if (map.getLayer('rp9-ref-contour-line')) map.setLayoutProperty('rp9-ref-contour-line', 'visibility', vis);
  }

  /** ACAL26 — pose les couches relues du document (surfaces de pose, environnement,
   *  matrice d'ombrage enregistrée, consommation, couche électrique) par la SEULE fonction
   *  `appliquerHydratationAuCtx`, puis rafraîchit les écrans qui les montrent. Appelée par
   *  les DEUX boots (lead et devis) et par `appliquerSection` (onglets du Rail). */
  function appliquerHydratation(h: HydratationAtelier) {
    appliquerHydratationAuCtx(ctx, h);
    if (h.environment !== undefined) obstaclesUi.relireEnvironment(); // ACAL1406 — liste + ombrage relus
    if (h.electrical !== undefined) coucheElectrique.rafraichir();
    if (h.shadeObstructions !== undefined) shadingUi.rafraichirOmbres(); // ACAL27
    else shadingUi.relireSeuil(); // ACAL1921 — le seuil est relu à TOUTE hydratation, ombres tracées ou non
    if (h.surfacesPose !== undefined) {
      monterAtelierPose(ctx, { setStatus: (msg: string) => setStatus(msg), recalc: () => updateAreaReadout(), rendreSite: () => renderAreasPanel() }); // T4-X9-012
      updateAreaReadout();
    }
    if (h.documentRelu) {
      appliquerJeuAuPanVierge(); // ACAL308
      // ACAL31 — couches relues par `appliquerHydratationAuCtx` : on resynchronise leurs écrans.
      // CAL93 — l'horizon passe par l'API de `shadingUi` (matrice/facteur/note cohérents).
      shadingUi.setHorizonProfile((ctx.horizonProfile ?? null) as unknown as import('../lib/horizonEngine').HorizonProfile | null);
      redrawExclusionZones();
      renderParcelle(); reperesUi.render(); // ACAL233, ACAL593
      mapDraw.relireImageCapture(); shadingUi.syncHeightUi(); // ACAL1405 — date de la photo + bâtiment relus
      // CALX119 — contrôles du soleil de scène alignés sur l'instant relu.
      if (sunHourEl) sunHourEl.value = String(Math.round(ctx.sunHour)); if (sunHourValueEl) sunHourValueEl.textContent = `${Math.round(ctx.sunHour)} h`;
      if (sunDateEl) sunDateEl.value = dayOfYearToDateValue(ctx.sunDay);
      bornerCurseurSoleil(); consumption.rafraichirCharges(); // ACAL1838 — l'instant relu reste entre lever et coucher ; ACAL780 (lot 62) — les charges relues listées sans ouvrir « Affiner »
      document.querySelectorAll<HTMLButtonElement>('[data-sun-season]').forEach((o) =>
        o.setAttribute('aria-pressed', String(
          (o.dataset.sunSeason === 'summer' && ctx.sunDay === 172) ||
            (o.dataset.sunSeason !== 'summer' && ctx.sunDay === WINTER_SOLSTICE_DAY),
        )),
      );
    }
  }

  /** W113 — applique l'hydratation d'un lead à l'état d'édition (zone active) : sème le
   *  contour (ou un pin centré), recentre la carte, pré-remplit les champs contact du
   *  diagnostic, puis ferme + recalc si un vrai contour (≥3 sommets) est fourni. Renvoie
   *  true si quelque chose a été semé (pour ne pas re-géocoder par-dessus). */
  function applyHydration(lead: import('./roofPro11/types').LeadPayload): boolean {
    // ACAL31 — un lead qui porte déjà un DOCUMENT de conception (`roof_layout` avec des pans,
    // calepinage autonome CAL37) se rouvre comme lui : mêmes pans, même hydratation, sans
    // aucune cible vendue (`cibleVendue: false`) — sinon « Enregistrer » sans geste perdait
    // tous ses pans. Un lead sans document garde le boot historique (contour / pin).
    const docLead = (lead as { roof_layout?: import('./roofPro11/prefill').SerializedLayout | null }).roof_layout;
    if (docLead && ((Array.isArray(docLead.zones) && docLead.zones.length) || documentPorteUnePose(docLead))) { // Lot 66 — surface de pose seule : document aussi
      return applyDevisHydration({
        id: null,
        geometrie: { roof_layout: docLead, roof_point: lead.roof_point ?? null },
        cibleVendue: false,
        fullName: lead.fullName,
        phone: lead.phone,
        city: lead.city,
      });
    }
    const h = hydrateFromLead(lead);
    appliquerHydratation(h); // ACAL26 — même fonction que le boot devis
    reporterContact(h.contact); // champs contact du diagnostic (handoff, jamais un POST)
    if (h.vertices.length >= 3) {
      vertices = [...h.vertices];
      // fige la géométrie sur la zone active puis ferme (lance l'optimiseur via close()).
      const a = activeArea();
      if (a) a.vertices = [...vertices];
      landCameraOnRoof(vertices); // W120 — cadre le contour ENTIER avant la bascule 3D
      close();
      return true;
    }
    if (h.center) {
      const target = { center: h.center, zoom: 19, pitch: 0 } as const;
      // W113 (atterrissage fiable) — dans l'ERP, le builder est monté DANS une page React
      // (ToitureDesign.jsx) : le conteneur `#rp9-map` peut ne pas avoir sa taille finale
      // quand `load` se déclenche, et un `flyTo` synchrone se calcule alors contre une boîte
      // 0-hauteur / mal dimensionnée → la caméra reste à MOROCCO_CENTER (le bug). On rend le
      // vol vers le pin FIABLE : (1) `resize()` juste avant le déplacement pour caler la
      // taille réelle ; (2) un `jumpTo` INSTANTANÉ d'abord (aucune animation à interrompre par
      // une étape de boot ultérieure) ; (3) un `easeTo` doux PAR-DESSUS seulement si le mouvement
      // est permis (cosmétique : le jumpTo a déjà atterri). Puis, au repos (`once('idle')`), on
      // RE-CALE : un dernier `resize()` + `jumpTo` empêche un redimensionnement React tardif
      // de laisser la caméra à MOROCCO_CENTER. `idle` ne change RIEN au boot public (qui n'a
      // pas de `h.center`).
      const landOnPin = () => { map.resize(); map.jumpTo(target); };
      landOnPin();
      if (!opts.reducedMotion) map.easeTo({ ...target, duration: 600, essential: true });
      // Re-assertion au repos : garde contre une remise à MOROCCO_CENTER par un resize tardif.
      map.once('idle', landOnPin);
      // Plante un marqueur laiton BIEN VISIBLE à l'endroit exact pointé par le client, pour
      // que Meriem voie son repère (distinct du contour qu'elle trace). On remplace tout
      // marqueur précédent (ré-hydratation d'un autre lead).
      planterClientPinMarker(h.center); // ACAL193 — déplaçable à la main
      setStatus('Repère du client chargé — tracez le contour du toit pour lancer le calcul.');
      return true;
    }
    return false;
  }

  /** ACAL925 — la cible de la dernière hydratation (devis ou lead) ; `null` = rien hydraté, « Effacer » revient à l'état d'avant. */
  let derniereCible: { cibleVendue: boolean; neededPanels: number | null } | null = null;
  /** Impose la cible VENDUE sur l'état vivant + la zone active (avant le calcul).
   *  `h.neededPanels == null` = devis SANS ligne panneau : cible vendue de ZÉRO,
   *  jamais un remplissage-au-mieux (L2, voir docstring de la fonction). */
  function imposeTarget() {
    const h = derniereCible; // ACAL925 — la cible de la DERNIÈRE hydratation (rejouée par « Effacer »)
    if (!h) return;
    // CAL37 — RIEN à imposer quand le document ne porte aucune cible VENDUE et
    // qu'aucun nombre n'a été repris d'une zone enregistrée : imposer 0 ici
    // gèlerait l'optimiseur d'un calepinage qui n'a pourtant aucun devis à
    // respecter (aucun panneau posé, aucune recommandation, aucun rendement
    // demandé). On laisse alors l'état vivant décider — `neededAuto` reste vrai,
    // exactement comme pour un lead sans facture. Un calepinage DÉJÀ enregistré
    // avec un nombre choisi (`a.neededPanels > 0`, repris juste au-dessus) garde
    // ce nombre : le travail du commercial n'est jamais effacé.
    if (!h.cibleVendue && h.neededPanels == null) {
      if (!(neededPanels > 0)) {
        neededAuto = true;
        const zone = activeArea();
        if (zone) zone.neededAuto = true;
      }
      return;
    }
    // ACAL79 — la cible VENDUE n'est jamais plafonnée (borne réservée aux besoins déduits).
    const n = besoinVendu(h.neededPanels);
    // ACAL99 — une conception ENREGISTRÉE (pose par pan) ou un site à plusieurs pans
    // garde ses objectifs : la cible du devis n'écrase plus le 8 enregistré, et le total
    // n'est jamais imposé au seul pan actif. Pan unique sans compte : cible imposée.
    const repartition = repartirCibleVendue({ cibleVendue: n, zones: areas, activeAreaId });
    if (repartition.mode === 'conserver') {
      appliquerObjectifsConserves(areas, repartition.objectifs); // ACAL925 — boucle extraite (cible.ts)
      const actif = activeArea();
      if (actif && repartition.objectifs[actif.id] != null) {
        neededPanels = actif.neededPanels; if (needInputEl) delete needInputEl.dataset.saisi; // lot 69 — posé par un autre chemin que la frappe
        neededAuto = actif.neededAuto;
      }
      return;
    }
    neededPanels = n; if (needInputEl) delete needInputEl.dataset.saisi; // lot 69 — posé par un autre chemin que la frappe
    neededAuto = false;
    const a = activeArea();
    if (a) {
      a.neededPanels = n;
      a.neededAuto = false;
    }
  }

  /**
   * PV19 — applique l'hydratation d'un DEVIS. Deux chemins, comme la fonction pure :
   *  1. le devis porte un design (`geometrie.roof_layout`) → on REMPLACE les zones par
   *     celles du devis et on charge la zone active ;
   *  2. sinon → repli lead-like (contour, ou pin + marqueur).
   * Dans les deux cas la CIBLE vendue impose le besoin (`neededAuto = false`) : c'est le
   * nombre de panneaux du devis qui pilote l'optimiseur, pas la facture. La puissance
   * unitaire et le scénario vendus sont mémorisés pour l'export (jamais devinés).
   *
   * L2 — incident PROUVÉ (DEV-202608-0016, onduleur+batterie SANS ligne panneau) : quand
   * le devis ne porte AUCUNE cible (`h.neededPanels == null`), l'ancien code faisait un
   * NO-OP silencieux qui laissait `neededAuto = true` (défaut) → au premier calcul,
   * l'optimiseur retombait en mode estimateur « remplir ce qui tient » et le toit se
   * couvrait tout seul (25 panneaux inventés dans l'incident). Un devis sans ligne
   * panneau est une CIBLE VENDUE DE ZÉRO, pas une absence de cible : on impose
   * `neededPanels = 0, neededAuto = false` (donc AUCUN remplissage automatique) et on
   * marque `devisMode` pour toute la session — voir optimizer.ts `placedFor` (toit plat)
   * et `buildPitchedLocks`/`estimatorBrainV8.needImposedZero` (toit en pente), qui
   * refusent de remplir tant que personne (facture/saisie manuelle) n'a fixé un nombre.
   * Le mode LEAD (cette fonction jamais appelée) garde le remplissage-au-mieux historique.
   */
  function applyDevisHydration(devis: import('./roofPro11/prefill').DevisPayload): boolean {
    devisMode = true; pointLeadSite = devis.geometrie?.roof_point ?? null; // ACAL1926 — repli de l'épingle reposée par « Effacer »
    const h = hydrateFromDevis(devis);
    appliquerHydratation(h); // ACAL26 — même fonction que le boot lead
    // CAL37 — figé pour la session, comme `devisMode` : un calepinage autonome
    // (`cibleVendue: false`) n'a AUCUNE vente derrière lui.
    cibleVendue = h.cibleVendue;
    derniereCible = { cibleVendue: h.cibleVendue, neededPanels: h.neededPanels }; ctx.panneauxDevis = h.neededPanels; // ACAL925, R2-13
    const layout = devis.geometrie?.roof_layout ?? null; duDossier = moduleUnique(layout);
    // ACAL31 — mesures (CAL102), zones d'exclusion (CAL69), retraits (CAL76), horizon (CAL93),
    // scène (CALX119), bâtiments (CALX100) et fond (CALX107) sont relus par
    // `appliquerHydratationAuCtx` ci-dessus — la MÊME fonction pour les deux boots.
    reporterContact(h.contact);
    // ACAL913 — document SANS aucun module : celui de départ (celui du devis s'il est au catalogue).
    // ACAL1273 — posé APRÈS le remplacement des pans par ceux du document (avant, il partait avec eux).
    const poserDepart = () => poserModuleDeDepart(areas, layout?.zones, moduleDeDepart(lireModulesDisponibles(opts.modulesDisponibles), h.panelWatt), layout);
    poserDepart();
    // Origine du design : reprise telle quelle dans l'export (meta de sérialisation).
    // ACAL31 — seulement quand le payload porte un id de devis : un calepinage sans devis
    // n'écrit jamais `source: 'devis'` ni un `devisId: null` inventé (le document relu fait foi).
    devisOrigin = h.devisId != null ? { devisId: h.devisId, panelWatt: h.panelWatt, scenario: h.scenario } : null;

    if (h.zones && h.zones.length) {
      // Le devis porte un design : ses zones REMPLACENT les zones par défaut.
      areas.length = 0;
      for (const z of h.zones) areas.push(z);
      poserDepart(); // ACAL1273
      activeAreaId = h.activeAreaId ?? areas[0].id; poserPlansEnregistres(areas, activeAreaId, layout?.modules as never); // T4-X2-010 — les autres pans se dessinent posés
      const a = activeArea() ?? areas[0];
      vertices = [...a.vertices];
      obstacles = a.obstacles.map((o) => ({ ...o }));
      roofType = a.roofType;
      pitchDeg = a.pitchDeg;
      facingAzimuthDeg = a.facingAzimuthDeg;
      facingManual = a.facingManual ?? false;
      neededPanels = a.neededPanels; if (needInputEl) delete needInputEl.dataset.saisi; // lot 69 — posé par un autre chemin que la frappe
      neededAuto = a.neededAuto;
      imposeTarget();
      redrawObstacles();
      redrawExclusionZones();
      if (vertices.length >= 3) {
        landCameraOnRoof(vertices); // W120 — cadre le contour ENTIER avant la bascule 3D
        // PV27 — le dossier porte la POSE EXACTE (liste des panneaux réellement posés) :
        // on la repose sur la lattice fraîchement pavée (re-snap au plus proche) au lieu
        // de laisser l'optimum s'afficher à sa place.
        const zoneGeo = layout?.zones?.find((z) => z.id === activeAreaId) ?? layout?.zones?.[0];
        const posed = zoneGeo?.geometry;
        ctx.poseLibreFigee = poseLibreEnregistree(posed, activeAreaId); // ACAL1528 — le 1er pavage tient le sens et l'inclinaison de la pose libre enregistrée
        reprendrePose(ctx, posed); close(Array.isArray(posed?.panels)); // referme le tracé du devis → optimiseur + rendu ; ACAL1330 — plan enregistré (même vide) rejoué : sans retraits ajoutés
        // PV30 — un dossier enregistré en PLACEMENT LIBRE (`geometry.mode === 'free'`)
        // se recharge VERBATIM : le re-snap sur la lattice détruirait précisément les
        // marges réduites à la main que ce dossier enregistrait.
        layoutEditor.rejouerPoseEnregistree(posed, true); // ACAL1330 — la pose enregistrée est rejouée telle quelle, VIDE comprise (jamais re-pavée) ; ACAL1527 — document chargé : historique neuf
        shadingUi.refreshHeatmap(); // ACAL1620 — obstacles relus et pose rejouée : l'accès solaire se relit, sans rien réécrire
        return true;
      }
    }
    if (h.vertices.length >= 3) {
      vertices = [...h.vertices];
      const a = activeArea();
      if (a) a.vertices = [...vertices];
      imposeTarget();
      landCameraOnRoof(vertices); // W120 — cadre le contour ENTIER avant la bascule 3D
      close();
      shadingUi.refreshHeatmap(); // ACAL1620
      return true;
    }
    if (h.center) {
      imposeTarget();
      const target = { center: h.center, zoom: 19, pitch: 0 } as const;
      const landOnPin = () => { map.resize(); map.jumpTo(target); };
      landOnPin();
      if (!opts.reducedMotion) map.easeTo({ ...target, duration: 600, essential: true });
      map.once('idle', landOnPin);
      planterClientPinMarker(h.center); // ACAL193 — déplaçable à la main
      setStatus(documentPorteUnePose(layout) ? 'Conception chargée telle qu’enregistrée.' : 'Devis chargé — tracez le contour du toit pour lancer le calcul.'); // Lot 66 — rien à tracer
      return true;
    }
    // Lot 11 (ACAL1331/ACAL1448) — ni pose, ni contour, ni épingle (lead sans position) : la cible servie s'impose
    // quand même, sinon le premier toit dessiné ensuite se remplissait au maximum (`neededAuto` resté vrai).
    return (imposeTarget(), false);
  }

  /**
   * AP-F2 (fondateur 26/08/2026) — « Recommencer depuis le tracé client » : reseme la
   * zone active DEPUIS le contour ORIGINAL du client (`opts.referenceContour`, la MÊME
   * source que le calque de référence L-MAP, relue via `referenceContourRing` — UN
   * SEUL validateur de contour) et relance l'optimiseur, pour annuler des retouches
   * manuelles et repartir du tracé client. Renvoie `false` SANS RIEN changer si aucun
   * contour exploitable n'a été fourni au boot (jamais un contour deviné).
   *
   * `close()` s'auto-garde (`if (closed || vertices.length < 3) return;`) : le tracé
   * est déjà FERMÉ dans le cas visé par ce bouton (le calepinage automatique tourne
   * dès le boot, via applyHydration/applyDevisHydration) donc un simple appel à
   * `close()` serait un no-op silencieux. On repart de l'état « prêt à fermer »
   * (`closed = false`), exactement comme `clearEditorState` avant un nouveau tracé,
   * puis `close()` referme et recalcule pour de vrai.
   */
  function recommencerDepuisTraceClient(): boolean {
    const ring = referenceContourRing(opts.referenceContour);
    if (!ring) return false;
    vertices = [...ring];
    const a = activeArea();
    // Les obstacles étaient posés SUR le contour précédent : reprendre le tracé
    // client sans les effacer les laisserait à leurs coordonnées d'avant, donc
    // potentiellement hors du nouveau toit — et ils continueraient à creuser
    // des trous dans un calepinage qu'ils ne concernent plus. « Recommencer »
    // veut dire repartir du tracé client, pas en garder la moitié.
    // ACAL78 — même chose pour les arêtes corrigées à la main (types, retraits) et le
    // rattachement au bâtiment devenu faux : la fonction pure `reinitialiserDepuisTraceClient`
    // rend le pan repartant du tracé, qui remplace l'ancien EN PLACE.
    if (a) {
      const neuf = reinitialiserDepuisTraceClient(a, ring, areas);
      const i = areas.indexOf(a);
      if (i >= 0) areas[i] = neuf;
    }
    obstacles = [];
    redrawObstacles();
    redrawExclusionZones();
    landCameraOnRoof(vertices); // W120 — cadre le contour ENTIER avant la bascule 3D
    closed = false;
    close();
    return true;
  }

  const srcOf = (id: string) => map.getSource(id) as maplibregl.GeoJSONSource | undefined;

  // ═══════════ TRACÉ + GÉOCODAGE : voir roofPro11/mapDraw.ts ═══════════
  // redrawTrace/addVertex (garde W76) + geocode (garde anti-course W75) + le câblage du
  // formulaire de recherche vivent dans le module ; créés plus haut via createMapDraw(ctx, …).

  // ═══════════ OBSTACLES (zones d'exclusion) : voir roofPro11/obstaclesUi.ts ═══════════
  // redrawObstacles/setPreviewRect/clearPreview/syncObsEdit/selectObstacle/updateSelected/
  // deleteSelected/addObstacle/obstacleAtPoint + le glissé-dessin/déplacement + l'édition
  // numérique vivent dans le module ; créés plus bas via createObstaclesUi(ctx, …).

  // — Plafond « panneaux nécessaires » (Change A) : ACAL79 — la borne UNIQUE est
  // `optimizer.ts::clampNeeded` (importée), jamais une copie ici. —

  // ═══════════ OPTIMISEUR VIVANT (W34/V7 plat + W35/V8 pente + matrice V6 PVGIS) ═══════════
  // tiltOf/gridFor/placedFor/syncNeedControl/renderConfig/syncTiltControl + tout le solveur
  // vivant (buildFlatLocks/liveResolveFlat/renderLiveWinner/…), le toit en pente
  // (flushToPack/liveResolvePitched/renderPitchedWinner/paintPitchedComparison/…), les cartes
  // (paintCard/paintMaxLine) et l'affinage PVGIS (fetchPvgis/v4SpecificYield/buildMatrix/
  // computeMatrixPvgis + caches) vivent dans roofPro11/optimizer.ts ; créés plus haut via
  // createOptimizer(ctx, …). L'entrée garde l'orchestration recompute()/recalc()/close() +
  // le câblage DOM, qui appellent ces fonctions via l'objet `optimizer`.
  // ── V6 — MATRICE de comparaison (toit plat) : voir aussi roofPro11/matrix.ts ──

  /** Recalcul/rendu selon le type de toit actif (plat = pipeline pro-5 inchangé). */
  function recalc(gestePose = true) {
    // Lot 69 (reprise, Q5) — `gestePose` faux : recalcul qui n'est pas un geste de pose (facture, section du Rail) ; la
    // pose en cours est rejouée telle quelle, et si elle est restée EXACTEMENT celle rejouée, « Voir » le sait encore.
    const rejoueeAvant = ctx.poseRejouee ?? null;
    // W79 — si l'éditeur de disposition est ouvert, on CAPTURE les centres ENU des panneaux
    // posés à la main AVANT le recalc : recompute()/pitchedRecompute() re-pavent le toit
    // (nouvelle lattice via renderScene → layoutState nullé), ce qui sinon ferait retomber
    // silencieusement la pose personnalisée sur l'optimum et périmerait les readouts.
    layoutEditor.poseLibreAuPanActif(); // lot 22 — le placement libre d'un autre pan n'est jamais capturé ici
    ctx.poseRejouee = null; // Lot 69 (reprise) — goulot : un recalcul peut re-paver le pan ; « Voir » capturera la pose
    const prevCenters = layoutMode || (freeMode && freeState) ? occupiedCenters() : null, origineAvant = layoutPlan?.pack.origin, planAvant = layoutPlan; // ACAL2032 — le placement libre aussi, même panneau fermé
    sansInterdire(ctx, !gestePose && !!prevCenters, () => paverEnTenant(ctx, () => { if (roofType === 'pitched') { pitchedRecompute(); syncFacingNote(); } // la note de face suit un coin déplacé
    else recompute(); }, renderActive, syncChips)); // O106-6 — la pose rouverte tient ; P102-01 — pose tenue, pas un geste : rejouée telle quelle
    // W79 — après le re-pavage, on RE-ENTRE la disposition personnalisée : re-snap de chaque
    // centre capturé vers la cellule valide la plus proche de la NOUVELLE lattice (les
    // panneaux survivent, re-snappés), puis re-rendu panneaux/grille/note (readouts à jour).
    if (prevCenters) reenterCustomLayout(prevCenters, origineAvant, gestePose ? null : planAvant); // Lot 69 (R1)
    if (!gestePose && rejoueeAvant != null && empreintePoseVivante(geometrieZoneActive(ctx)) === rejoueeAvant) ctx.poseRejouee = rejoueeAvant;
  }
  function renderActive() {
    ctx.poseRejouee = null; // Lot 69 (reprise) — goulot : le rendu actif re-résout la pose
    if (roofType === 'pitched') liveResolvePitched();
    else renderSelection();
  }

  /** Axes que l'utilisateur a explicitement épinglés (le bouton Optimum les tient). */
  function currentPins(): FlatPins {
    const pins: FlatPins = {};
    if (pinned.has('family')) pins.family = sel.family;
    if (pinned.has('tilt') && sel.tilt !== 'reco') pins.tiltDeg = sel.tilt;
    // PV62 — la recherche pleine (V3) ne connaît que portrait/paysage : une pose MIXTE
    // épinglée n'est pas transmise ici (c'est le solveur vivant V7 qui la tient), au lieu
    // d'être traduite en une pose uniforme qu'on n'a pas choisie.
    if (pinned.has('orient') && (sel.orient === 'portrait' || sel.orient === 'landscape')) pins.orientation = sel.orient;
    if (pinned.has('azimuth')) pins.azimuth = sel.azimuth;
    if (pinned.has('margin')) pins.margin = sel.margin;
    return pins;
  }

  /** Bouton « Optimum » : cale tout sur le VRAI meilleur compromis (recherche
   *  pleine). Avec une épingle, on la tient et on re-résout le reste. */
  function applyOptimum() {
    if (!closed || vertices.length < 3) return;
    ctx.poseRejouee = null; // Lot 69 (reprise) — l'optimum re-pave le pan
    if (roofType === 'pitched') {
      pitchedRecompute();
      if (optimumNoteEl) optimumNoteEl.textContent = 'Optimum (pente) : pose affleurante dimensionnée au besoin sur ce pan (inclinaison/azimut imposés).';
      return;
    }
    const ring: LngLat[] = [...vertices];
    const pins = currentPins();
    const re = reoptimize(pins, ring, ctx.centroidLat, monthlyBill(), obstructionRings());
    const w = re.winner;
    useRecommended = false;
    sel = { family: w.family, tilt: w.tiltDeg, orient: w.orientation, azimuth: w.azimuth, margin: w.margin };
    syncChips();
    recompute(); // la marge/l'azimut peuvent changer la surface utile + rafraîchit les badges
    if (optimumNoteEl) {
      optimumNoteEl.textContent = Object.keys(pins).length > 0
        ? 'Optimum : votre épingle est tenue, tout le reste a été re-résolu autour.'
        : 'Optimum : meilleur compromis sur tout l’espace (inclinaison, azimut, calepinage, marge), plafonné au besoin.';
    }
  }

  function syncRoofTypeChips() {
    document.querySelectorAll<HTMLButtonElement>('[data-rooftype]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.rooftype === roofType));
    });
    refleterTypeDeToit(opts.roofType, roofType); montrerSelonToit(roofType); // OBS-ACROTERE, P1 — « Voir », chargement, hydratation : le sélecteur de la page suit le pan affiché
    // PV62 — la pose MIXTE n'existe que sur toit plat (en pente, pose affleurante).
    const mixedChip = document.querySelector<HTMLButtonElement>('[data-orient="mixed"]');
    if (mixedChip) mixedChip.hidden = roofType === 'pitched';
    if (flatOnlyEl) flatOnlyEl.hidden = roofType !== 'flat'; // T4-X2-008 — au boot aussi : un toit en pente rouvert
    if (pitchedControlsEl) pitchedControlsEl.hidden = roofType !== 'pitched'; // montrait les réglages du plat
  }
  function setRoofType(t: RoofType): boolean {
    if (roofType === t) return true;
    // D1 (ACAL574) — même garde que pente, azimut, pivot, cotes et module : un pan existant (ou verrouillé) garde son type de toit.
    // Les puces (propriété du sélecteur de page, déjà basculées) sont remises au type du pan, sans notifier de changement.
    return gesteTypeDeToit(t, () => { const i = areas.findIndex((a) => a.id === activeAreaId); return { pan: areas[i], index: i }; }, (m) => setStatus(m),
      () => { if (opts.roofType) opts.roofType.set(roofType); else syncRoofTypeChips(); }, appliquerTypeDeToit);
  }
  /** Ce que le type de toit montre ou cache : l'azimut et la carte « Optimum calculé » (V6) sont propres au plat ; `recompute` les rouvre. */
  function refleterTypeDeToitPlatOuPente() { if (roofType !== 'flat') for (const el of [azimuthGroup, optimumCard]) if (el) el.hidden = true; syncRoofTypeChips(); }
  function appliquerTypeDeToit(t: RoofType) {
    const planLibreAvant = layoutEditor.isFreeMode() ? layoutPlan : null; // lot 22 — le placement libre du pan actif, tel que dessiné avant
    roofType = t;
    // W35 — on masque SEULEMENT les contrôles propres au plat (#rp9-flat-only) ; la pose
    // et la marge (axes libres en pente) restent visibles. Le bloc pente apparaît en pente (syncRoofTypeChips).
    refleterTypeDeToitPlatOuPente();
    syncFacingNote(); // W106 — la note de face apparaît/disparaît avec le mode pente
    if (optimumNoteEl) {
      optimumNoteEl.textContent = t === 'pitched'
        ? 'Optimum vivant (pente) : pose et marge calées au mieux ; inclinaison et azimut imposés par le toit.'
        : 'Tout est calé sur le meilleur compromis. Verrouillez une option et le reste se re-résout en direct.';
    }
    if (closed) recalc();
    // Lot 22 (reprise pose libre) — le sens et l'inclinaison d'un placement libre ne changent jamais en silence : ce que
    // le passage au toit plat / en pente a changé s'ajoute au statut du re-pavage.
    const phraseToit = closed && planLibreAvant && layoutEditor.isFreeMode() ? phraseToitPoseLibre(planLibreAvant, layoutPlan, t) : null;
    if (phraseToit) setStatus([statusEl?.textContent?.trim(), phraseToit].filter(Boolean).join(' '));
  }

  // — Recalcul complet (cerveau) —
  function recompute(affiner = true) {
    if (!closed || vertices.length < 3) return;
    const ring: LngLat[] = [...vertices];
    const bill = monthlyBill();
    // W1 : la marge de rive courante (toggle) entre dans le cerveau ; pro-5 ACTIVE le balayage d'azimut aligné-toit.
    rec = recommend(ring, ctx.centroidLat, bill, obstructionRings(), { setbackM: setbackOf(), enableRoofAligned: true });
    pvgisPerKwc = null;
    // W1 : (ré)affiche/masque le groupe AZIMUT (toit tourné) et repose les badges « Recommandé » (rec.recommendedOptions).
    syncAzimuthGroupVisibility();
    updateRecoBadges();
    // Plafond « besoin » : redérivé de la facture tant que l'utilisateur ne l'a pas
    // figé. INDÉPENDANT des obstacles — eux ne changent que « ce qui tient », pas le
    // besoin énergétique — donc une édition d'obstacle ne réécrit jamais ce nombre.
    if (neededAuto) {
      const n = neededPanelsForTarget(rec.targetAnnualKwh, ctx.centroidLat);
      const besoinAvant = neededPanels;
      neededPanels = n > 0 ? clampNeeded(n) : besoinAutoRelu(ctx.documentRelu, activeAreaId, bill); if (needInputEl) delete needInputEl.dataset.saisi; // lot 69 — posé par un autre chemin que la frappe
      if (neededPanels !== besoinAvant) ctx.poseRejouee = null; // Lot 69 — un besoin qui change reste un changement de la pose du pan : « Voir » le réécrit alors
    }
    // FIX 2 (V6) — la MATRICE complète remplace les ~6 lignes : balayage estimé
    // instantané affiché, puis affiné PVGIS au GPS exact ci-dessous.
    recomputeMatrix();
    renderSelection();
    // Lot 22 (reprise pose libre, D4 de R68) — « Aucun module » seulement quand RIEN n'est posé : ni par le solveur vivant
    // (barre, carte, Total : liveActiveResult), ni dans la pose 3D (layoutPlan, en-tête). La recommandation peut ne rien
    // tenir là où la pose vivante en tient un ; layoutPlan seul ne suffit pas : il n'existe qu'une fois la couche 3D montée.
    const poseDessinee = Math.max(liveActiveResult()?.panels ?? 0, layoutPlan ? layoutOptimalCount : 0);
    if (rec.recommended.count === 0 && poseDessinee === 0) {
      setStatus(statutSurfaceTropPetite(activeAreaId, vertices, ctx.centroidLat, setbackOf(), activeArea()?.edges)); renderAreasPanel(); // ACAL1966
    } else if (rec.roofLimited) {
      setStatus('Calcul prêt. Ce toit ne couvre pas toute la facture : l’Est-Ouest maximise ce qui est possible.');
    } else {
      setStatus(statutCalculPret(opts.chiffrage !== undefined)); // lot 22 (R41-1) — l'atelier ERP ne parle pas au client
    }
    // W34 — l'affinage PVGIS passe par la matrice (computeMatrixPvgis remplit le cache
    // partagé v4YieldCache, puis re-résout le solveur vivant) : pas de fetch séparé.
    // V6 — la matrice complète + l'optimum « calculé » notés sur le rendement PVGIS
    // au GPS exact (sa propre ligne, badge « Recommandé »).
    if (!affiner) optimizer.perimerAffinage(); else if (rec.recommended.count > 0) void computeMatrixPvgis();
  }

  /** Carte « Optimum calculé » alimentée par le VRAI maximum de la matrice. */
  function renderMatrixOptimumCard() {
    if (!optimumCard || !matrixResult) return;
    const w = matrixResult.winner;
    optimumCard.hidden = !estLigneRecommandee(ctx, w.placedCount); // lot 69 (D4)
    if (optimumLabelEl) optimumLabelEl.textContent = matrixResult.optimumRow.label;
    if (optimumSourceEl) optimumSourceEl.textContent = matrixResult.yieldSource === 'pvgis' ? 'PVGIS · GPS exact' : 'estimé · table de secours';
    if (optimumKwcEl) optimumKwcEl.textContent = w.kwc > 0 ? fmt(Math.round(w.kwc * 100) / 100) : '—';
    if (optimumPanelsEl) optimumPanelsEl.textContent = String(w.placedCount);
    if (optimumProdEl) optimumProdEl.textContent = w.annualKwh > 0 ? fmt(Math.round(w.annualKwh)) : '—';
    if (optimumCoverEl) optimumCoverEl.textContent = `${Math.round(w.pctOfTarget)} %`;
    if (optimumWhyEl) optimumWhyEl.textContent = matrixResult.optimumRow.reason;
  }

  // Applique l'optimum RÉEL de la matrice (PVGIS) : rend EXACTEMENT le gagnant (azimut
  // span quelconque géré), puis note la raison.
  function applyMatrixOptimum() {
    if (!matrixResult) { applyOptimum(); return; }
    ctx.poseRejouee = null; // Lot 69 (reprise) — l'optimum de la matrice re-pave le pan
    renderMatrixRow(matrixResult.winner);
    if (optimumNoteEl) optimumNoteEl.textContent = 'Optimum (PVGIS) : le vrai maximum de la matrice au GPS exact, plafonné au besoin.';
  }

  // Le bouton « ⚡ Optimum » : en toit plat sans épingle, on cale sur l'optimum RÉEL de
  // la matrice (PVGIS) ; avec une épingle (ou en mode pente), on garde la
  // ré-optimisation contrainte V3 qui tient l'épingle.
  function applyOptimumSmart() {
    if (roofType === 'flat' && matrixResult && Object.keys(currentPins()).length === 0) {
      applyMatrixOptimum();
      return;
    }
    applyOptimum();
  }

  // — Fermeture du tracé —
  /** W106 — Sur un toit EN PENTE, déduit la face (`facingAzimuthDeg`) du pan qu'on vient
   *  de fermer à partir des AUTRES zones déjà tracées (faîtière commune) plutôt que de
   *  retomber sur le sud (180°). Pignon → face ~opposée à la faîtière partagée ; mono-pente
   *  → copie la face du voisin. N'agit QUE si : toit en pente, override manuel ABSENT, une
   *  adjacence est trouvée (`connected`) avec une confiance raisonnable. Sinon laisse
   *  180°/le choix utilisateur. Lit la lib PURE roofAdjacency ; n'écrit rien d'autre que
   *  `facingAzimuthDeg` + les drapeaux d'état (manual/auto). */
  function autoInferFacing() {
    ctx.facingAutoInferred = false;
    if (roofType !== 'pitched' || facingManual || vertices.length < 3) return;
    const ring: LngLat[] = [...vertices];
    const others = areas.filter((a) => a.id !== activeAreaId && a.vertices.length >= 3);
    if (others.length === 0) return;
    const neighbours = others.map((a) => [...a.vertices] as LngLat[]);
    // Un voisin n'apporte sa face connue à la mono-pente que s'il est lui-même en pente.
    const neighbourFacings = others.map((a) => (a.roofType === 'pitched' ? a.facingAzimuthDeg : undefined));
    const res = inferZoneFacingAmong(ring, neighbours, neighbourFacings);
    if (!res.connected || res.confidence < 0.2) return;
    facingAzimuthDeg = res.facingAzimuthDeg;
    ctx.facingAutoInferred = true;
  }

  let camera: ReturnType<typeof apiCamera> | undefined; // ACAL1422 — la caméra de l'API (posée avec l'API) : la fermeture la rappelle
  function close(planRejoue = false) { // ACAL1330 — vrai : pan rouvert avec sa pose enregistrée
    if (closed || vertices.length < 3) return;
    // W76 — refuse de fermer un contour qui se croise (nœud papillon) : l'aire géodésique
    // serait fausse et le calepinage remplirait une forme aberrante. On reste à tracer.
    const croise = planRejoue ? (isSimplePolygon(vertices) ? null : 'deux côtés se croisent') : refusContour(vertices); // E110-3
    if (croise) { setStatus(`Votre tracé se croise : ${croise} — corrigez le contour (« Effacer » puis re-tracez) avant de fermer.`);
      return;
    }
    closed = true;
    masquerMarqueur(clientPinMarker); // ACAL972 — l'épingle du lead ne reste pas dessinée sur les panneaux
    if (finishBtn) finishBtn.disabled = true;
    if (undoPointBtn) undoPointBtn.hidden = true; // W92 — plus d'annulation après fermeture
    let lng = 0;
    let lat = 0;
    for (const [x, y] of vertices) { lng += x; lat += y; }
    centroid = [lng / vertices.length, lat / vertices.length];
    centroidLat = centroid[1];
    shadingUi.recomputeHorizon(); // ACAL378 — matrice d'horizon à la latitude du toit
    bornerCurseurSoleil(); // ACAL1838 — lever / coucher à la latitude du toit
    pvgisCache.clear(); // W1 : nouvelle localisation → clés PVGIS obsolètes
    v4YieldCache.clear(); // V4 : nouvelle localisation → rendements PVGIS obsolètes
    matrixResult = null;
    pitchedYieldCache.clear(); // V5 : nouvelle localisation → rendement pente obsolète
    pitchedPvgisPerKwc = null;
    prodPlaneKey = ''; // W50 : nouvelle localisation → fenêtre de production à re-charger
    prodPerKwc = null;
    if (optimumCard) optimumCard.hidden = true;
    // W92 — on GARDE les pastilles de sommets (avec leur `idx`) comme POIGNÉES éditables :
    // un coin posé reste glissable après fermeture. redrawTrace re-pose les points indexés
    // depuis ctx.vertices ; on efface ENSUITE la ligne plate (la 3D la remplace).
    redrawTrace();
    srcOf('rp9-line')?.setData(empty as never);
    if (configPanel) configPanel.hidden = false;
    go3DView();
    syncRoofTypeChips();
    // W106 — pan en pente adjacent à un autre : auto-oriente sa face vers la faîtière
    // commune (sauf override manuel). Les puces « Face du pan » reflètent la valeur déduite.
    autoInferFacing();
    syncFacingChips(); syncFacingSlider(); // libellé de la face : la face déduite ou restaurée (rouverture), jamais l'ancienne lecture
    const infoRetraits = poserRetraitsPuisRecalculer(ctx, recalc, planRejoue); // ACAL562 — retraits de la société AVANT le premier pavage (pas sur un plan rejoué, ACAL1330)
    if (infoRetraits) setStatus(infoRetraits);
  }

  function go3DView() {
    // ACAL1422 — atelier ERP : la caméra de l'hôte POSE le toit (jumpTo, re-posé à idle) dans la zone libre ; un easeTo que
    // le geste de fermeture (double-clic) coupe laissait le toit à ~8 % de la carte. Repli : l'ancien chemin (site public, tracé en cours).
    if (opts.chiffrage !== undefined && camera?.cadrerALaFermeture()) return;
    const target = cibleFermetureToit({ anneau: vertices, centre: centroid, carte: map, erp: opts.chiffrage !== undefined, margesPx: camera?.margesZoneLibre() }); // ACAL1422 — l'atelier ERP garde Plan et cadre dans la zone libre mesurée par l'hôte
    if (opts.reducedMotion) map.jumpTo(target);
    else map.easeTo({ ...target, duration: 1100, essential: true });
  }

  /** Remet l'ÉDITEUR (géométrie + sous-panneaux) à l'état « prêt à tracer », SANS toucher
   *  la facture ni la liste des zones. Partagé par « Effacer » (reset complet) et
   *  « + Ajouter une zone » (nouveau tracé vierge sur la même facture). */
  function clearEditorState() {
    layoutEditor.poseLibreAuPanActif(true); // lot 22 + E110-11 — un pan neuf (ou un toit effacé) ne reçoit aucun placement libre d'avant
    vertices = [];
    closed = false;
    obstacles = [];
    selectedObsId = null;
    setObstacleMode(false);
    drawing = false;
    drawStart = null;
    moveObs = null;
    rec = null;
    pvgisPerKwc = null;
    pvgisCache.clear();
    v4YieldCache.clear();
    matrixResult = null;
    pitchedYieldCache.clear();
    pitchedPvgisPerKwc = null;
    if (optimumCard) optimumCard.hidden = true;
    neededPanels = 0;
    neededAuto = true;
    if (needInputEl) {
      needInputEl.value = '—'; needInputEl.dataset.lePlus = ''; // T4-X8-012 — aucun pan : plus de « le plus »
      needInputEl.disabled = true;
    }
    if (needMinusEl) needMinusEl.disabled = true;
    if (needPlusEl) needPlusEl.disabled = true;
    if (needNoteEl) needNoteEl.textContent = '';
    useRecommended = true;
    repartirSansSensChoisi(ctx); // sel par défaut ; lot 21 (O3) — aucun sens choisi hérité du pan précédent
    // W106 — nouveau tracé : l'override manuel de face repart à zéro pour que la nouvelle
    // zone puisse s'auto-orienter vers une faîtière voisine à la fermeture.
    facingManual = false;
    ctx.facingAutoInferred = false;
    syncFacingNote();
    srcOf('rp9-line')?.setData(empty as never);
    srcOf('rp9-pts')?.setData(empty as never);
    clearPreview();
    redrawObstacles();
    redrawExclusionZones();
    syncObsEdit();
    disposeScene();
    scene3d.resetTextures(); // photo de toit + matrice modèle (scene3d en est propriétaire)
    map.triggerRepaint();
    if (configPanel) configPanel.hidden = true;
    if (finishBtn) finishBtn.disabled = true;
    if (undoPointBtn) undoPointBtn.hidden = true; // W92 — masqué tant qu'aucun coin n'est posé
    updateAreaReadout();
    const wrap = $('rp9-compare-wrap');
    if (wrap) wrap.hidden = true;
    $('rp9-results')?.classList.remove('rp9-results--ready');
    const cta = $<HTMLButtonElement>('rp9-cta');
    if (cta) cta.hidden = true;
    // W50 — réinitialise la fenêtre de production (cache client purgé, scope par défaut).
    prodScope = 'year';
    prodMonth = 0;
    prodDay = null;
    prodPerKwc = null;
    prodScaled = null;
    prodSpecificDate = null;
    prodPanels = 0;
    prodPlaneKey = '';
    if (prodWindowEl) prodWindowEl.hidden = true;
    // W68 — replie le panneau « Affiner ma consommation ». ACAL26 : la consommation est
    // celle du SITE (une facture, un bloc `consumption`) — ajouter un pan (`addArea`) ne la
    // remet plus à zéro ; seul « Effacer » (`reset`) repart d'une consommation vierge.
    consMode = false;
    if (consToggleEl) consToggleEl.setAttribute('aria-expanded', 'false');
    if (consPanelEl) consPanelEl.hidden = true;
    if (consWindowEl) consWindowEl.hidden = true;
    // W69 — réinitialise la disposition personnalisée.
    layoutMode = false;
    layoutState = null;
    layoutPlan = null;
    layoutOptimalCount = 0;
    layoutSel = null;
    if (layoutToggleEl) layoutToggleEl.setAttribute('aria-pressed', 'false');
    if (layoutPanelEl) layoutPanelEl.hidden = true;
    if (layoutWindowEl) layoutWindowEl.hidden = true;
    if (layoutNoteEl) layoutNoteEl.textContent = '';
    syncChips(); viderCarte(); // W3c
    appliquerVue(map, 'dessus', facingAzimuthDeg, !!opts.reducedMotion); // ACAL435 — même cible (0, 0) et même 600 ms
    updateCompass();
    setStatus(consigneTrace('efface', pointeurTactile(window)));
  }

  /** « Effacer » (reset complet) : vide l'éditeur ET ramène la liste des zones à UNE
   *  seule zone vide active. */
  function reset() {
    clearEditorState();
    reafficherEpingleApresEffacement(clientPinMarker); // ACAL1423 — « Effacer » SEUL rend le repère du lead masqué à la fermeture (jamais retiré)
    const aReposer = epingleAReposer(!!clientPinMarker, ctx.documentRelu, pointLeadSite); // ACAL1926 — document rouvert avec son toit : aucun repère planté au chargement ; `pin` du document, sinon le lead
    if (aReposer) planterClientPinMarker(aReposer);
    shadingUi.reset(); // WJ19/ACAL357 — les ombres et la matrice appartiennent au SITE : « Effacer » seul les vide
    oublierEpingleDeplacee(ctx); // ACAL193 — un site vierge n'a plus d'épingle déplacée
    // ACAL26 — « Effacer » repart d'un site vierge : courbe, appareils et provenance relue partent aussi (`clearEditorState` ne les touche plus).
    consCurve = emptyCurve();
    consHandEdited = false;
    consAppliances = []; ctx.consCharges = []; // ACAL780
    consDailyTarget = 0;
    ctx.consSource = null;
    const fresh = remplacerParPanVierge(areas, activeAreaId, newAreaRecord); // ACAL1416 — « Effacer » garde le module CHOISI
    activeAreaId = fresh.id;
    imposeTarget(); // ACAL925 — la cible hydratée redevient le nombre voulu (sans cible hydratée : rien)
    if (areasWindowEl) areasWindowEl.hidden = true;
    renderAreasPanel();
  }

  // ═══════════ « PLUSIEURS ZONES » — ajouter / sélectionner / supprimer ═══════════

  /** ACAL28 — capture la pose VIVANTE du pan actif avant de le quitter : ce pan est ensuite
   *  réémis verbatim par `serializeLayout` et reposé à ses positions quand on y revient. */
  function capturerGeometrieActive() {
    const a = activeArea();
    if (!a || !closed || vertices.length < 3) return;
    const geo = geometrieZoneActive(ctx, { ...activeSolarAccessMeta(), ...activeShadeTableMeta() }); // ACAL728, lot 65 — capturée comme l'enregistrement l'écrit (accès solaire, table d'ombrage, vue du ciel)
    if (geo) a.geometrieEnregistree = geo;
  }

  /** Charge l'enregistrement d'une zone dans l'état d'édition (géométrie + réglages),
   *  recompute le centroïde, et la rend en 3D via le pipeline mono-zone. */
  function loadArea(a: AreaRecord, garderCamera = false) {
    layoutEditor.poseLibreAuPanActif(); // lot 22 — le placement libre du pan quitté reste à ce pan (enregistré sur lui), jamais reposé ici
    vertices = [...a.vertices];
    obstacles = a.obstacles.map((o) => ({ ...o }));
    roofType = a.roofType;
    pitchDeg = a.pitchDeg;
    facingAzimuthDeg = a.facingAzimuthDeg;
    facingManual = a.facingManual ?? false; // W106 — restaure l'override manuel par zone
    ctx.facingAutoInferred = false; // note d'inférence repart propre à la sélection de zone
    reposerSensDuPan(ctx, a); // lot 21 — SON sens choisi revient avant le pavage (jamais celui du pan quitté)
    neededPanels = a.neededPanels;
    neededAuto = a.neededAuto;
    closed = a.vertices.length >= 3;
    selectedObsId = null;
    // Recentre sur la zone chargée (mêmes caches purgés qu'à la fermeture du tracé).
    if (vertices.length >= 3) {
      let lng = 0;
      let lat = 0;
      for (const [x, y] of vertices) {
        lng += x;
        lat += y;
      }
      centroid = [lng / vertices.length, lat / vertices.length];
      centroidLat = centroid[1];
      shadingUi.recomputeHorizon(); // ACAL378 — matrice d'horizon à la latitude du toit
      bornerCurseurSoleil(); // ACAL1838 — lever / coucher à la latitude du toit
    }
    pvgisCache.clear();
    v4YieldCache.clear();
    matrixResult = null;
    pitchedYieldCache.clear();
    pitchedPvgisPerKwc = null;
    prodPlaneKey = '';
    prodPerKwc = null;
    // Sous-panneaux liés à la zone active : on repart propre pour la zone chargée.
    layoutMode = false;
    layoutState = null;
    layoutPlan = null;
    layoutOptimalCount = 0;
    layoutSel = null;
    if (layoutToggleEl) layoutToggleEl.setAttribute('aria-pressed', 'false');
    if (layoutPanelEl) layoutPanelEl.hidden = true;
    // ACAL26 — la consommation est celle du SITE : changer de pan replie le panneau mais
    // ne remet plus la courbe éditée à la main à zéro.
    consMode = false;
    if (consToggleEl) consToggleEl.setAttribute('aria-expanded', 'false');
    if (consPanelEl) consPanelEl.hidden = true;
    redrawTrace();
    redrawObstacles();
    redrawExclusionZones();
    syncObsEdit();
    syncRoofTypeChips();
    // Sens de pente PROPRE à la zone restaurée : aligne boutons cardinaux + curseur fin
    // (la pose se re-résout ensuite via recalc → liveResolvePitched).
    syncFacingChips();
    syncFacingSlider();
    if (configPanel) configPanel.hidden = !closed;
    updateAreaReadout(); reprendrePose(ctx, closed ? a.geometrieEnregistree : null); // O106-6 — le pavage qui suit tient la pose de ce pan
    ctx.poseLibreFigee = poseLibreEnregistree(a.geometrieEnregistree, a.id); // ACAL1528 — avant le re-pavage du pan rouvert
    if (closed) {
      if (!garderCamera) go3DView(); // Rejeu 32 — un pan choisi d'un geste sur la carte ne recadre pas
      recalc();
      // ACAL28 — un pan qui porte sa pose enregistrée est REPOSÉ à ses positions (comme le
      // boot pour la zone active), jamais re-pavé sur l'optimum.
      // ACAL1330 — un pan enregistré SANS panneau (`panels: []`) se rouvre vide, comme au chargement du document : jamais re-pavé.
      layoutEditor.rejouerPoseEnregistree(a.geometrieEnregistree);
    } else {
      renderAreasPanel();
      setStatus('Zone vide sélectionnée — tracez son contour.');
    }
  }

  /** « + Ajouter une zone » : fige la zone active (géométrie + résultat), crée une
   *  NOUVELLE zone vide, l'active et vide l'éditeur pour un tracé vierge (facture +
   *  liste des zones conservées). N'agit que si la zone active est fermée. */
  function addArea() {
    if (!closed || vertices.length < 3) return;
    if (!quitterVu()) { capturerGeometrieActive(); snapshotActiveAreaGeometry(); snapshotActiveAreaResult(); } // ACAL28, ACAL2167
    const fresh = newAreaRecord();
    // ACAL308 (D-ACAL-20) — le jeu de réglages mémorisé du document se pose sur le pan NEUF,
    // avant son pavage ; les pans existants ne sont jamais touchés.
    const jeu = avecPoseDeclaree(lireJeuReglages(ctx.documentRelu), ctx.documentRelu); // R2-15 — pose du toit du lead
    const posees = appliquerJeuAuPan(fresh, jeu);
    areas.push(fresh);
    activeAreaId = fresh.id;
    clearEditorState();
    poserValeursJeuVives(posees);
    renderAreasPanel();
    setStatus(consigneTrace('nouvelle-zone', pointeurTactile(window), fresh.label));
    afficherMentionJeu(jeu);
  }

  /** ACAL308 — aligne les variables vives d'édition (et leurs contrôles) sur les valeurs que
   *  le jeu vient de poser sur le pan ACTIF ; rien à poser = aucune écriture. */
  function poserValeursJeuVives(posees: ValeursJeuPan) {
    if (!Object.keys(posees).length) return;
    if (posees.roofType !== undefined) roofType = posees.roofType;
    if (posees.pitchDeg !== undefined) pitchDeg = posees.pitchDeg;
    if (posees.facingAzimuthDeg !== undefined) facingAzimuthDeg = posees.facingAzimuthDeg;
    if (posees.facingManual !== undefined) facingManual = posees.facingManual;
    if (posees.neededAuto !== undefined) neededAuto = posees.neededAuto;
    syncRoofTypeChips();
    syncFacingChips();
    syncFacingSlider();
  }

  /** ACAL308 — la mention « Jeu de réglages <libellé> appliqué aux nouveaux pans » sous la
   *  ligne d'état de l'en-tête de l'atelier (créée à la demande ; retirée sans jeu). */
  function afficherMentionJeu(jeu: JeuReglages | null) {
    const id = 'rp9-jeu-reglages';
    let el = document.getElementById(id);
    const texte = mentionJeuReglages(jeu);
    if (!texte) {
      el?.remove();
      return;
    }
    if (!el) {
      if (!statusEl?.parentElement) return;
      el = document.createElement('p');
      el.id = id;
      el.setAttribute('data-testid', 'atelier-jeu-reglages');
      statusEl.parentElement.insertBefore(el, statusEl.nextSibling);
    }
    el.textContent = texte;
  }

  /** ACAL308 — à la lecture du document : la mention, et le jeu posé sur le pan actif tant
   *  qu'il est VIERGE (le premier pan d'un calepinage vierge est un pan à dessiner comme les
   *  suivants). Un pan déjà tracé n'est jamais modifié. */
  function appliquerJeuAuPanVierge() {
    const jeu = avecPoseDeclaree(lireJeuReglages(ctx.documentRelu), ctx.documentRelu); // R2-15 — pose du toit du lead
    afficherMentionJeu(jeu);
    const actif = activeArea();
    if (!jeu || !actif || closed || vertices.length > 0 || actif.vertices.length > 0 || actif.result) return;
    poserValeursJeuVives(appliquerJeuAuPan(actif, jeu));
  }

  /** ACAL2167 — pan sans pose au document, chargé (ouverture, « Voir ») : sa pose n'est que proposée ; le quitter alors n'écrit rien. */
  function noterVu() { if (noterPanVu(ctx, activeAreaId, () => geometrieZoneActive(ctx))) renderAreasPanel(); } function quitterVu() { return quitterPanVu(ctx, () => geometrieZoneActive(ctx)); }
  /** « Voir » une zone : fige la zone active d'abord, puis charge la zone choisie. */
  function selectArea(id: string, garderCamera = false) {
    if (id === activeAreaId) return;
    const target = areas.find((a) => a.id === id);
    if (!target) return;
    const actif = activeArea();
    const geoVive = actif && closed && vertices.length >= 3 ? geometrieZoneActive(ctx, activeSolarAccessMeta() ?? undefined) : null;
    // Lot 69 (reprise) — le document n'est gardé tel quel que si la pose vivante est encore EXACTEMENT celle rejouée (`poseVivanteIntacte`).
    if (!quitterVu() && !(actif && selectionSansChangement(actif, { vertices, obstacles, roofType, pitchDeg, facingAzimuthDeg, facingManual, neededPanels, neededAuto }, geoVive, poseVivanteIntacte(ctx, geoVive)))) { // ACAL1916 — « Voir » ne réécrit pas un pan intact
      capturerGeometrieActive(); // ACAL28
      snapshotActiveAreaGeometry();
      snapshotActiveAreaResult();
    }
    activeAreaId = id;
    const besoinEtaitAuto = target.neededAuto; chargerSansRetailler(ctx, target, () => loadArea(target, garderCamera));
    neededAuto = modeDuBesoinApresChargement(besoinEtaitAuto, neededAuto); rendreBesoinAuto(ctx); optimizer.repeindreNoteBesoin(); // « Voir » ne fige pas le besoin du pan regardé (calcul de chargement) ; ACAL2167 — la note le redit
    noterVu(); // ACAL2167 — sans pose au document : calculée pour l'écran, jamais émise
  }

  /** Supprime une zone. Si c'était l'active, on bascule sur la première restante (chargée),
   *  ou — s'il n'en reste aucune — on fait un reset complet (jamais zéro zone). */
  function deleteArea(id: string) {
    const idx = areas.findIndex((a) => a.id === id);
    if (idx < 0) return;
    const verrou = motifPanVerrouille(areas[idx], idx); // ACAL520
    if (verrou) { setStatus(verrou); return; }
    const wasActive = id === activeAreaId; ctx.pushWorkshopHistory?.(); // « Annuler » de la barre rend le pan supprimé
    areas.splice(idx, 1);
    if (areas.length === 0) {
      reset();
      return;
    }
    if (wasActive) {
      const next = areas[0];
      activeAreaId = next.id;
      const auto = next.neededAuto; chargerSansRetailler(ctx, next, () => loadArea(next)); neededAuto = modeDuBesoinApresChargement(auto, neededAuto); rendreBesoinAuto(ctx); optimizer.repeindreNoteBesoin(); noterVu();
    } else {
      renderAreasPanel();
    }
  }

  // — Mode obstacle / glissé-dessin / glissé-déplacement : voir roofPro11/obstaclesUi.ts —

  // ═══════ CALX108 câblage — AJUSTER LE FOND : Alt + glissé, Alt + molette ═══════
  // `mapDraw.ajusterFond` existait sans AUCUN appelant : une fois le plan calé, plus
  // rien ne permettait de le décaler d'un mètre ni de le pincer d'un degré. Le geste est
  // RÉSERVÉ (Alt, convention de dessin nommée dans l'aide de l'atelier, CALX128) : sans
  // Alt, le pan, le dessin d'obstacle, la disposition et le zoom gardent la main, à
  // l'identique. Le fond étant une image raster, MapLibre n'en rend aucune « feature » :
  // le survol se décide sur ses QUATRE coins, ceux que le calage produit.
  let glisseFond: LngLat | null = null;
  function coinsFondCourant(): LngLat[] | null {
    const fond = mapDraw.fond();
    if (!fond || fond.kind !== 'plan' || !fond.calage) return null;
    const derive = coinsDuPlanCale(fond.calage, ressourceFondCourante.tailleImage ?? null);
    return derive.ok ? [...derive.coins] : null;
  }
  function etatGesteFond(lngLat: LngLat, altEnfoncee: boolean) {
    return {
      altEnfoncee,
      surFond: surLeFond(lngLat, coinsFondCourant()),
      modeObstacle: obstacleMode,
      modeDisposition: ctx.layoutMode,
      modeCalage: mapDraw.modeCalageFond(),
    };
  }

  // — Interactions carte —
  poserGardeDeuxDoigts(map, ctx, { sommet: doVertexMove, obstacle: doMove, apercu: clearPreview }); // P101-00 — avant les écouteurs tactiles
  map.on('mousedown', (e) => {
    suppressClick = false;
    const lngLatAppui: LngLat = [e.lngLat.lng, e.lngLat.lat];
    if (atelierEnLectureSeule()) return; // la carte se déplace encore : ni le fond ni le toit ne bougent
    // CALX108 câblage — le geste réservé du fond ne part jamais en dessin ni en glissé de sommet.
    if (gesteFond(etatGesteFond(lngLatAppui, Boolean(e.originalEvent?.altKey))) === 'deplacer') {
      glisseFond = lngLatAppui;
      map.dragPan?.disable?.();
      return;
    }
    if (obstacleMode) {
      beginDraw([e.lngLat.lng, e.lngLat.lat], e.point);
      return;
    }
    // W92 — un SOMMET du tracé a priorité sur un obstacle (pastille au-dessus).
    if (tryBeginVertexMove([e.lngLat.lng, e.lngLat.lat], e.point)) return;
    if (!edgesUi.isEdgeMode() && !edgesUi.isAzimuthMode()) tryBeginMove([e.lngLat.lng, e.lngLat.lat], e.point); // L93J — arête à désigner : un obstacle voisin n'avale pas le clic
  });
  map.on('mousemove', (e) => {
    if (glisseFond) {
      // CALX108 câblage — translation INCRÉMENTALE : l'échelle et la rotation retenues
      // ne bougent pas (`deplacerCalage` ne touche qu'aux deux ancres).
      const arrivee: LngLat = [e.lngLat.lng, e.lngLat.lat];
      const delta = deltaMetresFond(glisseFond, arrivee);
      glisseFond = arrivee;
      suppressClick = true; // un glissé n'est pas un clic de tracé
      mapDraw.ajusterFond({ estM: delta.estM, nordM: delta.nordM }); // CALX108 câblage
      return;
    }
    if (drawing) moveDraw([e.lngLat.lng, e.lngLat.lat]);
    else if (moveVertex) doVertexMove([e.lngLat.lng, e.lngLat.lat]);
    else if (moveObs) doMove([e.lngLat.lng, e.lngLat.lat]);
  });
  map.on('mouseup', (e) => {
    if (glisseFond) {
      glisseFond = null;
      map.dragPan?.enable?.();
      return;
    }
    if (drawing) endDraw([e.lngLat.lng, e.lngLat.lat], e.point);
    else if (moveVertex) endVertexMove();
    else if (moveObs) endMove();
  });
  map.on('wheel', (e) => {
    // ACAL949 — sans Alt : zoom seul ; position = point DOM (`wheel` sans `lngLat`).
    const original = (e.originalEvent ?? null) as WheelEvent | null;
    const rotationDeg = rotationDepuisMolette(original, () => {
      const r = map.getCanvas().getBoundingClientRect();
      const p = map.unproject([(original?.clientX ?? 0) - r.left, (original?.clientY ?? 0) - r.top]);
      return [p.lng, p.lat] as LngLat;
    }, etatGesteFond);
    if (!rotationDeg || atelierEnLectureSeule()) return;
    e.preventDefault();
    mapDraw.ajusterFond({ rotationDeg }); // CALX108 câblage
  });
  map.on('touchstart', (e) => {
    suppressClick = false;
    if (atelierEnLectureSeule()) return;
    if (!e.points || e.points.length === 1) { // P101-00 — deux doigts ne commencent aucun geste
      if (obstacleMode) { beginDraw([e.lngLat.lng, e.lngLat.lat], e.point); return; }
      // W92 — un SOMMET du tracé a priorité sur un obstacle (pastille au-dessus).
      if (tryBeginVertexMove([e.lngLat.lng, e.lngLat.lat], e.point)) return;
      if (!edgesUi.isEdgeMode() && !edgesUi.isAzimuthMode()) tryBeginMove([e.lngLat.lng, e.lngLat.lat], e.point); // L93J — arête à désigner : un obstacle voisin n'avale pas le clic
    }
  });
  map.on('touchmove', (e) => {
    geleDefilementPendantGeste(e, Boolean(drawing || moveVertex || moveObs)); // ACAL952
    if (drawing) moveDraw([e.lngLat.lng, e.lngLat.lat]);
    else if (moveVertex) doVertexMove([e.lngLat.lng, e.lngLat.lat]);
    else if (moveObs) doMove([e.lngLat.lng, e.lngLat.lat]);
  });
  // W77 — fenêtre/distance du double-tap tactile pour FINIR le tracé (parité dblclick).
  // Deux taps proches dans le temps ET l'espace = « terminer » ; deux taps éloignés = deux
  // coins distincts (tracé rapide) → on les pose tous les deux, jamais d'oubli.
  const TAP_FINISH_MS = 300;
  const DOUBLE_TAP_PX = 24;

  /** Pose IMMÉDIATEMENT le sommet en attente (annule le délai anti-dblclick). Sert quand un
   *  second tap distinct arrive vite : le coin déjà capté ne doit pas être jeté (W77). */
  function flushPendingVertex() {
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = null;
    }
    if (pendingVertex) {
      const v = pendingVertex;
      const pt = pendingVertexPt;
      pendingVertex = null;
      pendingVertexPt = null;
      addVertex(v, pt); // T4-B4-005 — le point écran du clic : sur la pastille du 1ᵉʳ coin, il ferme
    }
  }
  /** Annule le sommet en attente SANS le poser (geste « terminer » : double-clic / double-tap). */
  function cancelPendingVertex() {
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = null;
    }
    pendingVertex = null;
    pendingVertexPt = null;
  }

  /** ACAL926 — geste « terminer » (double-clic / double-tap) : le coin en attente à un NOUVEL endroit (loin du dernier
   *  sommet posé) est posé avant la fermeture ; sur le dernier sommet, il est jeté (aucun sommet parasite). */
  function terminerCoinEnAttente() {
    const dernier = vertices.length ? map.project(vertices[vertices.length - 1]) : null;
    if (pendingVertex && !pointsProches(pendingVertexPt, dernier, DOUBLE_TAP_PX)) flushPendingVertex();
    else cancelPendingVertex();
  }

  /** ACAL1422 — UN SEUL chemin de fin de tracé : double-clic, double-tap et « Terminer le tracé » posent le coin en attente
   *  puis ferment, donc recadrent (go3DView), posent les retraits de la société et recalculent à l'identique. Le bouton
   *  passait l'évènement de clic comme « plan rejoué » (`close(event)`) : sans retraits, et un autre cadrage que le geste. */
  function terminerLeTrace() {
    terminerCoinEnAttente(); // ACAL926
    close();
  }

  map.on('touchend', (e) => {
    if (drawing) {
      endDraw([e.lngLat.lng, e.lngLat.lat], e.point);
      return;
    }
    if (moveVertex || moveObs) { if (moveVertex) endVertexMove(); else endMove(); return; } // P101-00 — sans ce relâché, le coin restait saisi et suivait le pincement suivant
    // W77 — double-tap tactile = « terminer » (le dblclick desktop ne se déclenche pas au
    // doigt de façon fiable). On ne finit QUE si le tap précédent est proche dans le temps
    // ET l'espace ; sinon ce sont deux coins distincts (le synthétique `click` les posera).
    if (obstacleMode || closed || atelierEnLectureSeule()) return;
    const now = Date.now();
    const pt = e.point;
    const isDoubleTap = now - lastTapMs <= TAP_FINISH_MS && pointsProches(pt, lastTapPt, DOUBLE_TAP_PX); // ACAL926
    if (isDoubleTap && vertices.length >= 3) {
      lastTapMs = 0;
      lastTapPt = null;
      suppressClick = true; // neutralise le `click` synthétique de ce tap
      terminerLeTrace(); // ACAL926 + ACAL1422 — même chemin que le dblclick et le bouton
      return;
    }
    lastTapMs = now;
    lastTapPt = pt;
  });

  // CAL107 — filet de sécurité tactile/souris, parité avec le PV34 de layoutEditor.ts :
  // `map.on('mouseup'/'touchend')` ne se déclenche que si le relâchement a lieu AU-DESSUS
  // de la carte. Un tracé/sommet/obstacle glissé jusqu'au bord de l'écran — ou au doigt
  // sorti du canvas — restait donc COLLÉ au geste (tracé fantôme, pan de carte encore
  // désactivé) jusqu'au prochain clic. On termine le geste où qu'il se relâche, sur la
  // DERNIÈRE position connue (aucune coordonnée carte fiable hors canvas).
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const endStrayGesture = (clientX: number, clientY: number) => {
      if (!drawing && !moveVertex && !moveObs) return;
      const canvasEl = typeof map.getCanvas === 'function' ? map.getCanvas() : null;
      const rect = canvasEl?.getBoundingClientRect?.();
      const point = new maplibregl.Point(clientX - (rect?.left ?? 0), clientY - (rect?.top ?? 0));
      if (drawing) {
        const end = lastDraw ?? drawStart?.lngLat;
        if (end) endDraw(end, point);
      } else if (moveVertex) {
        endVertexMove();
      } else if (moveObs) {
        endMove();
      }
    };
    const insideCanvas = (target: EventTarget | null): boolean => {
      const canvasEl = typeof map.getCanvas === 'function' ? map.getCanvas() : null;
      return !!(canvasEl && target instanceof Node && canvasEl.contains(target));
    };
    window.addEventListener('mouseup', (ev: MouseEvent) => {
      if (insideCanvas(ev.target)) return; // relâché SUR la carte : le chemin map.on() suffit
      endStrayGesture(ev.clientX, ev.clientY);
    });
    window.addEventListener('touchend', (ev: TouchEvent) => {
      if (insideCanvas(ev.target)) return;
      const t = ev.changedTouches[0];
      if (t) endStrayGesture(t.clientX, t.clientY);
    });
  }

  map.on('click', (e) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (obstacleMode) return; // le glissé gère le dessin
    if (atelierEnLectureSeule() && !mesureUi.isActive()) return;
    const lngLat: LngLat = [e.lngLat.lng, e.lngLat.lat];
    // CAL102 — session de mesure active : le tap pose un point (souris ET tactile, le
    // `click` de MapLibre est synthétisé après un tap sans glissé — même chemin que
    // l'ajout d'un sommet de tracé ci-dessous, unification CAL107).
    if (mesureUi.isActive()) {
      mesureUi.addPoint(lngLat);
      return;
    }
    if (reperesUi.handleMapClick(lngLat)) return; // ACAL593 — « Poser sur le plan » armé : le tap pose le repère
    // ACAL233 — session de parcelle active : le tap pose un sommet (refusé s'il croise).
    if (parcelleUi.isActive()) {
      parcelleUi.addPoint(lngLat);
      return;
    }
    // WJ19 — tracé d'ombre actif : le module consomme le clic (pied puis bout).
    if (shadingUi.handleMapClick(lngLat)) return;
    // CALX94 câblage — mode « corriger une arête » armé : le clic DÉSIGNE un segment du
    // contour et n'est jamais un geste de tracé ni une sélection d'obstacle. On sort même
    // quand aucune arête n'a été visée (le module l'a déjà dit dans le bandeau) : un clic
    // à côté ne doit pas poser un sommet par surprise.
    if (edgesUi.isEdgeMode() || edgesUi.isAzimuthMode()) {
      edgesUi.handleMapClick(lngLat); // CALX94 câblage
      return;
    }
    // CALX108 câblage — mode « Caler le fond » ouvert : le clic DÉSIGNE l'ancre du point
    // déjà cliqué sur le plan, et n'est jamais un geste de tracé ni une sélection. Sortie
    // anticipée MÊME quand aucun point de plan n'attend (le module l'a dit dans la zone
    // d'annonces) : un clic pendant un calage ne doit pas poser un sommet par surprise.
    if (calageFondUi.clicCarte(lngLat)) return; // CALX108 câblage
    if (coucheElectrique.clicCarte(lngLat)) return map.triggerRepaint(); // CALX222 — « Armer la pose » : le clic pose l'organe armé
    if (closed) { // sélection/désélection d'un obstacle existant ; Rejeu 32 — sinon un clic sur un AUTRE pan le choisit
      // Rejeu 32 — un pan choisi d'un geste sur la carte : la caméra reste
      const obs = obstacleAtPoint(e.point), pan = obstaclesUi.panDuClic(lngLat, obs != null); if (pan) selectArea(pan, true); else selectObstacle(obs);
      return;
    }
    // W77 — un nouveau clic pendant le délai anti-dblclick : s'il est LOIN du sommet en
    // attente, c'est un VRAI coin suivant (tracé rapide) → on pose d'abord le précédent
    // (aucun coin perdu). S'il est au MÊME endroit, c'est un double-clic « terminer » : on
    // ne pose rien, le handler `dblclick` annulera le sommet en attente et fermera (parité
    // desktop INCHANGÉE : un double-clic ne laisse jamais de sommet parasite).
    if (pendingVertex) {
      if (pointsProches(e.point, pendingVertexPt, DOUBLE_TAP_PX)) return; // double-clic au même endroit → laisser dblclick gérer
      flushPendingVertex();
    }
    pendingVertex = lngLat;
    pendingVertexPt = e.point;
    clickTimer = setTimeout(() => {
      clickTimer = null;
      const v = pendingVertex;
      const pt = pendingVertexPt;
      pendingVertex = null;
      pendingVertexPt = null;
      if (v) addVertex(v, pt); // T4-B4-005 — le point écran du clic : sur la pastille du 1ᵉʳ coin, il ferme
    }, 240);
  });
  map.on('dblclick', (e) => {
    e.preventDefault();
    if (atelierEnLectureSeule()) return;
    if (parcelleUi.isActive()) return; // ACAL233 — le double-clic ne ferme pas le toit pendant la parcelle
    terminerLeTrace(); // ACAL926 + ACAL1422
  });

  finishBtn?.addEventListener('click', () => terminerLeTrace()); // ACAL1422 — sans l'évènement : ce n'est pas un « plan rejoué »
  const annulerAtelier = creerAnnulerAtelier({ // ACAL412 — ↶ ↷ + Ctrl+Z / Ctrl+Y hors du panneau de disposition
    ancre: clearBtn, editeur: layoutEditor, ctx, modeDisposition: () => Boolean(ctx.layoutMode && ctx.layoutState), // ACAL1901 — ctx : les boutons de la barre
    apres: () => { redrawTrace(); redrawObstacles(); }, setStatus: (m) => setStatus(m),
  });
  const bandeau = creerBandeauAnnuler(clearBtn, annulerAtelier.annuler); // ACAL413
  ctx.bandeauAnnuler = bandeau.montrer;
  fermerAuProchainGeste(ctx, bandeau);
  clearBtn?.addEventListener('click', () => {
    const pans = areas.filter((a) => (a.id === activeAreaId ? closed : a.vertices.length >= 3)).length;
    const obstacles = areas.reduce((n, a) => n + (a.id === activeAreaId ? ctx.obstacles.length : a.obstacles.length), 0);
    demanderEffacer(clearBtn, { pans, obstacles, consommation: consHandEdited || consAppliances.length > 0 || ctx.consSource != null, ombres: ctx.shadeObstructions.length > 0 }, () => { if (pans) ctx.pushWorkshopHistory?.(); reset(); etatVide.maj(0, false); }); // Z1 — « Annuler » rend ce toit ; ACAL420 — site vierge : la carte d'aide revient
  });

  // — « Plusieurs zones » : ajouter une zone + sélection/suppression dans la liste —
  addAreaBtn?.addEventListener('click', addArea);
  areasListEl?.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const sel = t.closest<HTMLElement>('[data-area-select]');
    const del = t.closest<HTMLElement>('[data-area-del]');
    if (sel?.dataset.areaSelect) selectArea(sel.dataset.areaSelect);
    else if (del?.dataset.areaDel) deleteArea(del.dataset.areaDel);
  });
  // CAL59 — saisie du bâtiment d'une zone (`change` : blur/Entrée, jamais à chaque frappe).
  areasListEl?.addEventListener('change', (e) => {
    const t = e.target as HTMLElement;
    const input = t.closest<HTMLInputElement>('[data-area-building]');
    if (input?.dataset.areaBuilding) setAreaBuilding(input.dataset.areaBuilding, input.value);
  });

  // — Facture —
  function updateBillKwh() {
    const kwh = consumption.kwhServi() ?? billToAnnualKwh(monthlyBill()); // ACAL311 — barème société servi d'abord
    if (billKwhEl) billKwhEl.textContent = kwh > 0 ? `${fmt(Math.round(kwh))} kWh` : '—';
  }
  // Le recalcul complet (balayage dense fineGridMatrixV6 + rafale de requêtes PVGIS)
  // est LOURD : le lancer à CHAQUE frappe figeait la page pendant qu'on tape la facture.
  // On débounce donc le recalcul (la conversion kWh, légère, reste instantanée).
  let billTimer: ReturnType<typeof setTimeout> | null = null;
  billEl?.addEventListener('input', () => {
    updateBillKwh();
    // Changer la facture = nouveau besoin : on relâche le réglage manuel éventuel — SAUF si la pose est déjà faite
    // (enregistrée ou posée par la personne) : elle est gardée et la facture ne fait que PROPOSER (R56 n° 3).
    if (!consumption.garderLaPose()) neededAuto = true;
    // W68 — un nouveau socle de facture recompose la courbe de conso (override repris).
    consHandEdited = false;
    if (!closed) return;
    if (billTimer != null) clearTimeout(billTimer);
    billTimer = setTimeout(() => {
      billTimer = null;
      recalculerEnTenant(ctx, () => recalc(false), () => layoutEditor.renderCustomLayout()); // O106-6 ; Lot 69 (reprise, Q5) — la facture n'est pas un geste de pose
    }, 320);
  });
  updateBillKwh();

  // — Plafond « panneaux nécessaires » : +/− et saisie directe (Change A) —
  function setNeeded(n: number) {
    neededPanels = clampNeeded(n); if (needInputEl) needInputEl.dataset.saisi = `${activeAreaId}:${neededPanels}`; freeMode = false; freeState = null; // rejeu 24 — un besoin est un geste RÉSEAU : la pose libre tenue cède la place à la pose que la carte annonce (sens figé gardé), enregistrée telle qu'affichée
    neededAuto = false; // figé sur le choix de l'utilisateur jusqu'au prochain changement de facture/tracé
    renderActive();
  }
  needMinusEl?.addEventListener('click', () => {
    const depart = departDuPas(ctx); if (depart > 0) setNeeded((neededPanels > 0 && needInputEl?.dataset.lePlus ? Number((needInputEl.dataset.besoinFacture ?? '').replace(/\D/g, '')) || depart : depart) - 1); // T4-X8-012 — depuis « le plus » : le besoin affiché − 1
  });
  needPlusEl?.addEventListener('click', () => setNeeded(departDuPas(ctx) + 1)); // ACAL401
  needInputEl?.addEventListener('input', () => {
    const v = parseInt((needInputEl.value || '').replace(/\D/g, ''), 10);
    if (Number.isFinite(v) && v > 0) setNeeded(v); const refus = phraseBesoinRefuse(v, neededPanels); if (refus && needNoteEl) needNoteEl.textContent = refus; // lot 69 — jamais remis en silence : « 0 » ou « 500 » est dit sous le champ, qui garde ce qui est tapé jusqu'à la sortie
  });
  $<HTMLInputElement>('rp9-cible-kwh')?.addEventListener('input', (ev) => { // ACAL470
    const x = parseInt(((ev.target as HTMLInputElement).value || '').replace(/\D/g, ''), 10);
    const r = x > 0 ? cibleDepuisCarte(x, optimizer.etatCarte(), clampNeeded) : null; // ACAL1618 — maximum des deux sens
    if (!r) return;
    setNeeded(r.panneaux);
    if (needNoteEl) needNoteEl.textContent = phraseCible(r, optimizer.etatCarte()?.sens); // lot 51 — le sens de la pose dessinée pour CE nombre
  });
  needInputEl?.addEventListener('blur', () => {
    if (needInputEl) needInputEl.value = needInputEl.dataset.lePlus ? needInputEl.dataset.besoinFacture || '—' : neededPanels > 0 ? fmt(neededPanels) : '—'; // T4-X8-012
  });

  // ═══════════ W68 — câblage « Affiner ma consommation » : voir roofPro11/consumption.ts ═══════════
  consumption.wire();

  // ═══════════ W69 — câblage « Personnaliser la disposition » : voir roofPro11/layoutEditor.ts ═══════════

  // — Chips de config —
  function syncChips() {
    document.querySelectorAll<HTMLButtonElement>('[data-family]').forEach((b) => {
      const active = !useRecommended && b.dataset.family === sel.family;
      b.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll<HTMLButtonElement>('[data-tilt]').forEach((b) => {
      const val = b.dataset.tilt === 'reco' ? 'reco' : Number(b.dataset.tilt);
      const active = useRecommended ? b.dataset.tilt === 'reco' : sel.tilt === val;
      b.setAttribute('aria-pressed', String(active));
    });
    // Lot 20 — « Au mieux » (aucun sens épinglé) reste le choix enfoncé, même quand le moteur a retenu un sens
    // (besoin imposé ⇒ `useRecommended` faux) : ce sens est dit à côté (`data-retenu`), pas mis à la place du choix.
    marquerSensDePose(pinned.has('orient') && sel.orient !== 'auto' ? sel.orient : null, sel.orient);
    // W1 : groupes AZIMUT et MARGE.
    document.querySelectorAll<HTMLButtonElement>('[data-azimuth]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.azimuth === sel.azimuth));
    });
    document.querySelectorAll<HTMLButtonElement>('[data-margin]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.margin === sel.margin));
    });
  }

  // W1 — Le groupe AZIMUT n'a de sens que sur un toit TOURNÉ. roofAlignedAzimuthDeg
  // ===180 ⇒ toit aligné ⇒ aucun choix réel ⇒ on cache tout le groupe (et on force
  // « sud »).
  function syncAzimuthGroupVisibility() {
    const rotated = !!rec && Math.abs(rec.roofAlignedAzimuthDeg - 180) > 1e-6;
    if (azimuthGroup) azimuthGroup.hidden = !rotated;
    if (!rotated && sel.azimuth !== 'south') {
      sel = { ...sel, azimuth: 'south' };
      syncChips();
    }
  }

  /**
   * W1 — Pose le marqueur « Recommandé » sur la bonne option de CHAQUE groupe,
   * calculé depuis rec.recommendedOptions (pur, indépendant de la sélection
   * courante) : l'utilisateur voit « vous avez choisi X mais Y est recommandé ».
   */
  function updateRecoBadges() {
    majBadgesReco(rec?.recommendedOptions); // ACAL562 : corps déplacé dans roofPro11/recoBadges.ts
  }

  // W34 — Chaque groupe d'options est un AXE. Un clic VERROUILLE cet axe puis re-résout
  // en direct (renderSelection = liveResolveFlat). Re-cliquer la valeur déjà verrouillée
  // RELÂCHE cet axe (retour AUTO). Les verrous s'accumulent ; « Réinitialiser » relâche tout.
  // PV28 — GARDE-FOU : les changements d'AXE (orientation, inclinaison, pose, azimut,
  // marge, optimum, réinitialisation) re-résolvent et RE-PAVENT le toit — la lattice
  // change, donc une disposition posée à la main est perdue. Contrairement à une édition
  // d'obstacle (qui passe par recalc() et RE-SNAPPE la pose), ces chemins-là partent
  // directement au solveur. On DEMANDE donc avant, en français, et un refus abandonne
  // l'action en laissant la disposition intacte. Aucun panneau n'est « verrouillé » :
  // on prévient, on ne fige pas.
  const axisChangeAllowed = (): boolean => layoutEditor.confirmDiscardEdits();

  document.querySelectorAll<HTMLButtonElement>('[data-family]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!axisChangeAllowed()) return; if (closed) pinned.add('margin'); // PV28 ; W3d — un clic d'orientation garde la marge montrée
      const fam = b.dataset.family as ConfigFamily;
      // re-clic sur l'orientation déjà verrouillée (sans sous-verrou azimut) → AUTO
      if (pinned.has('family') && !pinned.has('azimuth') && sel.family === fam) {
        pinned.delete('family');
        renderSelection();
        return;
      }
      pinned.add('family');
      pinned.delete('azimuth'); // choisir une famille relâche le sous-verrou azimut
      sel = { ...sel, family: fam, azimuth: 'south' };
      renderSelection();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-tilt]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!axisChangeAllowed()) return; // PV28
      if (b.dataset.tilt === 'reco') {
        pinned.delete('tilt'); // « Recommandé » = inclinaison AUTO (re-résolue)
        sel = { ...sel, tilt: 'reco' }; // W46 — efface la valeur numérique figée (sinon currentPins/affichage la garde)
      } else {
        const v = Number(b.dataset.tilt);
        if (pinned.has('tilt') && sel.tilt === v) pinned.delete('tilt'); // re-clic → AUTO
        else {
          pinned.add('tilt');
          sel = { ...sel, tilt: v };
        }
      }
      renderSelection();
    });
  });
  ensureMixedOrientChip();

  // ═══════════ CALX49 — « PRIORITÉ DE POSE » (le départage, enfin pilotable) ═══════════
  //
  // `departagerRemplissage` (CAL83) était écrite, testée, et appelée par personne : le
  // remplissage automatique se posait donc toujours au même endroit du mou, sans que le
  // dessinateur puisse dire « colle au faîtage » ou « colle à la rive ». Le sélecteur
  // ci-dessous est SA seule commande. Trois règles le tiennent :
  //
  //   * les six choix et leurs libellés viennent de `PRIORITES_REMPLISSAGE` — l'écran ne
  //     réécrit jamais un libellé de sa propre main ;
  //   * le COMPTE ne bouge jamais : le départage translate le pavage dans son mou, il
  //     n'arbitre pas le nombre de modules (invariant tenu par la fonction pure) ;
  //   * « Meilleur ensoleillement » reste INACTIF tant qu'aucun accès solaire n'est
  //     calculé, et son motif est AFFICHÉ — on ne classe pas ce qu'on ne sait pas.
  //
  // Retour en arrière : en pose lattice, le décalage appliqué est mémorisé, donc revenir
  // à « Aucune » repose le pavage d'origine au millimètre, et l'atelier est photographié
  // avant chaque application (Ctrl+Z, CAL100). En placement LIBRE, les positions font
  // partie de la photo d'atelier : Ctrl+Z les restaure directement.
  const PRIORITE_SELECT_ID = 'rp9-priorite-remplissage';
  const PRIORITE_NOTE_ID = 'rp9-priorite-note';
  // `ctx.prioriteRemplissage` : le choix. `ctx.decalageRemplissage` : le décalage COURANT du pavage lattice (m, repère ENU du pack) ; `grille`
  // retient SUR QUEL pavage il a été appliqué (un re-pavage en crée un neuf). Sur `ctx` : Annuler les rend (R105-12).
  const prioriteSelectEl = () => document.getElementById(PRIORITE_SELECT_ID) as HTMLSelectElement | null;
  const prioriteNoteEl = () => document.getElementById(PRIORITE_NOTE_ID);
  const libellePriorite = (id: PrioriteRemplissage) =>
    PRIORITES_REMPLISSAGE.find((p) => p.id === id)?.label ?? id;

  function direPriorite(message: string) {
    const el = prioriteNoteEl();
    if (el) el.textContent = message;
  }

  /** Centres ENU des sources d'ombre DÉCLARÉES : les obstacles à hauteur saisie. Un
   *  obstacle sans hauteur n'ombre rien (comportement historique) — il n'en est pas une. */
  function sourcesOmbreENU(): [number, number][] {
    const origine = ctx.layoutPlan?.pack.origin;
    if (!origine) return [];
    const ancrage = { lng0: origine[0], lat0: origine[1] };
    const out: [number, number][] = [];
    for (const o of obstaclesDuPan(ctx)) {
      if (!Number.isFinite(o.heightM as number) || !((o.heightM as number) > 0)) continue;
      const [est, nord] = versLocal(ancrage, o.centerLng, o.centerLat);
      out.push([est, nord]); // le repère ENU du pavage : est en x, nord en y
    }
    return out;
  }

  /** Motif d'INDISPONIBILITÉ de « Meilleur ensoleillement », ou `null` s'il est utilisable. */
  function motifEnsoleillement(): string | null {
    if (!shadingUi.solarAccess()) {
      return 'Meilleur ensoleillement indisponible : aucun accès solaire n’est calculé sur '
        + 'ce pan. Renseignez les ombres (hauteurs d’obstacles, horizon) et relancez le '
        + 'calcul d’ombrage.';
    }
    if (!sourcesOmbreENU().length) {
      return 'Meilleur ensoleillement indisponible : aucune source d’ombre déclarée. '
        + 'Saisissez la hauteur des obstacles qui portent une ombre.';
    }
    return null;
  }

  /** Les modules RÉELLEMENT posés, dans le repère ENU du pavage courant (ACAL584 : extrait vers `alignementRangees.ts`). */
  const pavagePose = () => pavagePoseDe(ctx, layoutEditor);

  // ═══════ CALX403 câblage — les modules posés EN TRAVERS d'une allée, nommés et teintés ═══════
  // `obstaclesUi` sait compter les modules qui chevauchent une allée de circulation, mais
  // il ne connaît ni le pavage ni les numéros : c'est l'entrée qui les lui donne
  // (`deps.modulesPoses`). On mémorise au passage la CELLULE de lattice de chaque repère,
  // seul lien qui permette ensuite à la scène 3D de teinter les bons panneaux.
  // Rien n'est supprimé nulle part : un module en travers est SIGNALÉ.

  /** Repère → cellule de lattice, reconstruit à chaque appel de `modulesPosesPourAllees`. */
  let celluleParRepere = new Map<string, number>();

  /** Les modules posés AVEC leur cellule de lattice (l'index que `scene3d` connaît). */
  function pavagePoseCellules(): { cellule: number; cx: number; cy: number }[] {
    return pavageCellulesDe(ctx, layoutEditor).map(({ cellule, cx, cy }) => ({ cellule, cx, cy })); // une seule copie : alignementRangees.ts
  }

  /** Le repère AFFICHÉ d'un module posé : celui du document quand il en porte un (CALX111),
   *  sinon son rang — jamais un numéro inventé. MÊME expression que `shadingUi`. */
  function repereModulePose(rang: number): string {
    const panId = ctx.activeAreaId;
    return etiquette(registreAtelier.modules(panId)[rang], registreAtelier.convention(panId)) || `nº${rang + 1}`;
  }

  /** CALX403 — les modules posés vus par `obstaclesUi` : repère + emprise au sol ENU.
   *  Sans pavage (ou sans largeur de rangée), la liste est VIDE : aucune emprise devinée. */
  function modulesPosesPourAllees(): { modules: ModulePose[]; origine: LngLat } {
    const plan = ctx.layoutPlan;
    const grid = plan?.grid;
    celluleParRepere = new Map<string, number>();
    if (!plan || !grid || !(grid.rowWidthM > 0) || !(grid.footprintPerPanelM2 > 0)) {
      return { modules: [], origine: (plan?.pack.origin ?? [0, 0]) as LngLat };
    }
    // Profondeur AU SOL d'un module : l'emprise publiée par le pavage divisée par la
    // largeur de rangée — aucune cote de module n'est inventée ici.
    const profondeurAuSolM = grid.footprintPerPanelM2 / grid.rowWidthM;
    const modules = pavagePoseCellules().map(({ cellule, cx, cy }, rang) => {
      const repere = repereModulePose(rang);
      celluleParRepere.set(repere, cellule);
      return {
        repere,
        empriseM: empriseModuleENU({ cx, cy }, plan.pack.azimuthDeg, grid.rowWidthM, profondeurAuSolM),
      };
    });
    return { modules, origine: plan.pack.origin };
  }

  /** CALX403 — les CELLULES des modules en travers d'une allée, pour la teinte 3D. La
   *  liste des repères est recalculée par `obstaclesUi`, qui rappelle `modulesPoses` :
   *  la table repère → cellule est donc fraîche quand on la relit juste après. */
  function cellulesSurAlleesCourantes(): number[] {
    const reperes = obstaclesUi.modulesSurAllees();
    const cellules: number[] = [];
    for (const r of reperes) {
      const c = celluleParRepere.get(r);
      if (typeof c === 'number') cellules.push(c);
    }
    return cellules;
  }

  /** Applique une priorité au pavage courant. Aucun effet de bord quand rien ne bouge. */
  function appliquerPrioriteRemplissage(priorite: PrioriteRemplissage) {
    ctx.prioriteRemplissage = priorite;
    syncPrioriteRemplissage();
    let plan = ctx.layoutPlan;
    if (!plan) {
      direPriorite('Aucun pavage posé : dessinez d’abord un pan de toit.');
      return;
    }
    layoutEditor.ensureLayoutState();
    // Tout départage part du pavage D'ORIGINE : on défait d'abord le précédent, et
    // seulement s'il a été appliqué à CE pavage-là (un re-pavage repart déjà d'origine).
    const decalage = ctx.decalageRemplissage;
    if (decalage?.dx || decalage?.dy) {
      if (decalage.grille === plan.grid) {
        translaterPavage(ctx, -decalage.dx, -decalage.dy); plan = ctx.layoutPlan ?? plan;
        layoutEditor.renderCustomLayout();
      }
      ctx.decalageRemplissage = { dx: 0, dy: 0, grille: null };
    }
    if (priorite === 'aucune') {
      direPriorite('Pavage d’origine reposé : les modules sont là où l’optimiseur les a mis.');
      return;
    }
    const indisponible = priorite === 'ensoleillement' ? motifEnsoleillement() : null;
    if (indisponible) {
      direPriorite(indisponible);
      return;
    }
    const poses = pavagePose();
    if (!poses.length) {
      direPriorite('Aucun module posé : rien à départager.');
      return;
    }
    const entree: EntreeDepartage = {
      ringENU: plan.pack.ringENU,
      panels: poses,
      azimuthDeg: plan.pack.azimuthDeg,
      rowWidthM: plan.grid.rowWidthM,
      footprintPerPanelM2: plan.grid.footprintPerPanelM2,
      setbackM: retraitAlignementM(sel.margin, setbacks.lateralM), // R93 — le retrait RÉELLEMENT appliqué (Pleine rive = 0), comme l'alignement
      sourcesOmbreENU: sourcesOmbreENU(),
      obstacles: avecAutresPans(freeGeomFrom(ctx.layoutPlan, obstaclesDuPan(ctx)), ctx)?.obstacles, // R93 — empreinte + dégagement, comme l'alignement des rangées
    };
    const res = departagerRemplissage(entree, priorite);
    if (!res.departage || !res.panels.length) {
      direPriorite(res.motif ?? 'Le pavage est déjà collé de ce côté : aucun mou à reprendre.');
      return;
    }
    const dx = res.panels[0].cx - poses[0].cx;
    const dy = res.panels[0].cy - poses[0].cy;
    ctx.pushWorkshopHistory?.(); // CAL100 — le geste devient annulable
    if (layoutEditor.isFreeMode()) {
      layoutEditor.hydrateLayout(res.panels.map((p) => ({ cx: p.cx, cy: p.cy })), undefined, 'free');
      direPriorite(
        `Priorité « ${libellePriorite(priorite)} » appliquée — ${fmt(res.count)} modules, `
          + 'compte inchangé. Ctrl+Z revient au placement précédent.',
      );
      return;
    }
    translaterPavage(ctx, dx, dy);
    ctx.decalageRemplissage = { dx, dy, grille: ctx.layoutPlan!.grid };
    layoutEditor.renderCustomLayout();
    direPriorite(
      `Priorité « ${libellePriorite(priorite)} » appliquée — ${fmt(res.count)} modules, `
        + 'compte inchangé. Revenir à « Aucune » repose le pavage d’origine.',
    );
  }

  /** Reflète l'état du sélecteur : choix courant, et « ensoleillement » grisé + motivé. */
  function syncPrioriteRemplissage() { // ACAL576 — corps sorti dans roofPro11/prioriteRemplissage.ts
    const select = prioriteSelectEl();
    refleterPrioriteRemplissage(select, ctx.prioriteRemplissage ?? 'aucune', select ? motifEnsoleillement() : null);
  }

  function ensurePrioriteRemplissage() {
    if (prioriteSelectEl()) return;
    const voisin = document.querySelector<HTMLButtonElement>('[data-orient]');
    const hote = voisin?.parentElement?.parentElement ?? voisin?.parentElement;
    if (!hote) return;
    const wrap = document.createElement('div');
    wrap.className = 'rp9-priorite';
    const label = document.createElement('label');
    label.htmlFor = PRIORITE_SELECT_ID;
    label.textContent = 'Priorité de pose';
    const select = document.createElement('select');
    select.id = PRIORITE_SELECT_ID;
    select.className = 'rp9-input';
    for (const { id, label: libelle } of PRIORITES_REMPLISSAGE) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = libelle;
      select.appendChild(option);
    }
    const note = document.createElement('p');
    note.id = PRIORITE_NOTE_ID;
    note.className = 'rp9-note';
    wrap.append(label, select, note);
    hote.appendChild(wrap);
    select.addEventListener('change', () => {
      appliquerPrioriteRemplissage(select.value as PrioriteRemplissage);
    });
    syncPrioriteRemplissage();
  }
  ensurePrioriteRemplissage();
  monterAlignementRangees({ // ACAL584 — « Alignement des rangées » sous la priorité de pose
    ctx, pose: pavagePose, retraitM: () => retraitAlignementM(sel.margin, setbacks.lateralM), ancre: () => document.querySelector<HTMLElement>('.rp9-priorite'),
    poser: (p) => layoutEditor.hydrateLayout(p, undefined, 'free'), photo: () => ctx.pushWorkshopHistory?.(),
  });

  // PV63/CAL76 — QUATRE CHAMPS de retrait de rive (latéral / extrémité / acrotère / joint),
  // créés à côté du groupe « marge » si la page ne les fournit pas. Règle de saisie :
  // `step="any"`, aucune borne HTML, et le commit se fait à la VALIDATION (`change`) — on
  // n'arrondit jamais et on ne rejette jamais une frappe : une valeur douteuse est
  // APPLIQUÉE (ou le retrait précédent conservé si elle est illisible) et AVERTIE dans la
  // note. `jointM` (CAL76) est le 4ᵉ retrait du moteur (`core/calepinage/types.py
  // Rives.joint_m`) : il s'AJOUTE au retrait d'extrémité (voir `extremityTotalM` dans
  // roofPro2.ts), jamais ne le remplace.
  const SETBACK_FIELDS: { key: keyof PerimeterSetbacks; id: string; label: string }[] = [
    { key: 'lateralM', id: 'rp9-setback-lateral', label: 'Retrait latéral (m)' },
    { key: 'extremityM', id: 'rp9-setback-extremity', label: 'Retrait d’extrémité (m)' },
    { key: 'parapetM', id: 'rp9-setback-parapet', label: 'Retrait d’acrotère (m)' },
    { key: 'jointM', id: 'rp9-setback-joint', label: 'Retrait de joint (m)' },
  ];
  const setbackNoteEl = (): HTMLElement | null => document.getElementById('rp9-setback-note');
  function ensureSetbackInputs() {
    if (document.getElementById(SETBACK_FIELDS[0].id)) return;
    const marginChip = document.querySelector<HTMLButtonElement>('[data-margin]');
    const host = marginChip?.parentElement?.parentElement ?? marginChip?.parentElement;
    if (!host) return;
    const wrap = document.createElement('div');
    wrap.className = 'rp9-setbacks';
    for (const f of SETBACK_FIELDS) {
      const label = document.createElement('label');
      label.setAttribute('for', f.id);
      label.textContent = `${f.label} `;
      const input = document.createElement('input');
      input.id = f.id;
      input.type = 'text'; // un champ nombre efface « 0,6 » dans Chromium : texte, lu virgule OU point
      input.step = 'any'; // jamais de « snap » : toute décimale est acceptée
      input.inputMode = 'decimal';
      input.className = 'rp9-input';
      input.value = String(setbacks[f.key]).replace('.', ',');
      label.appendChild(input);
      wrap.appendChild(label);
    }
    const note = document.createElement('p');
    note.id = 'rp9-setback-note';
    note.className = 'rp9-note';
    wrap.appendChild(note);
    host.appendChild(wrap);
  }
  ensureSetbackInputs();
  for (const f of SETBACK_FIELDS) {
    const el = document.getElementById(f.id) as HTMLInputElement | null;
    el?.addEventListener('change', () => {
      const { valueM, warning } = readSetbackInput(el.value, setbacks[f.key]);
      const changed = garderMargeSaisie(ctx, el) || valueM !== setbacks[f.key]; // N1 — saisir un retrait le garde
      setbacks[f.key] = valueM;
      const note = setbackNoteEl();
      if (note) {
        // CAL76, N2 — la distance au bord et le total en bout affichés à côté des quatre
        // valeurs saisies : personne ne les additionne à la main, et l'affichage suit
        // exactement ce que le pavage applique réellement (le plus grand des deux, jamais la somme).
        note.textContent =
          motsDuToit((warning && `${f.label.replace(' (m)', '')} : ${warning}`) ??
          phraseRetraits(setbacks), roofType);
      }
      // Le champ n'est jamais réécrit en valeur (au plus point → virgule, N5) ; seul le
      // calepinage suit. Rien à recalculer si la valeur retenue n'a pas bougé.
      if (changed && closed) recalc();
    });
  }

  document.querySelectorAll<HTMLButtonElement>('[data-orient]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!changerSensSiPermis(ctx, b.dataset.orient as OrientMode, axisChangeAllowed, setStatus)) return; // PV28 ; W35 « Auto »/re-clic → AUTO ; lot 21 mémorisé sur le pan, refus dit à l'écran
      renderActive();
    });
  });
  // W34 — Groupe AZIMUT (plein sud / aligné toit) = sous-axe de l'orientation.
  document.querySelectorAll<HTMLButtonElement>('[data-azimuth]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!axisChangeAllowed()) return; if (closed) pinned.add('margin'); // PV28 ; W3d
      const az = b.dataset.azimuth as AzimuthMode;
      if (pinned.has('azimuth') && sel.azimuth === az) {
        pinned.delete('azimuth'); // re-clic → AUTO
        if (az === 'aligned') pinned.delete('family');
      } else {
        pinned.add('azimuth');
        pinned.delete('family');
        sel = { ...sel, family: 'south', azimuth: az };
      }
      renderSelection();
    });
  });
  // W34 — Groupe MARGE (garder / retirer la rive). solveLive re-pave avec le bon
  // retrait → le solveur vivant suffit (la matrice balaie déjà les deux marges).
  document.querySelectorAll<HTMLButtonElement>('[data-margin]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!axisChangeAllowed()) return; // PV28
      const m = b.dataset.margin as MarginMode;
      if (roofType === 'pitched') {
        // W35 — marge = axe LIBRE en pente. re-clic → AUTO ; sinon verrouille.
        if (pitchedLocks.margin === m) delete pitchedLocks.margin;
        else if (m === 'keep' || m === 'remove') pitchedLocks.margin = m;
        liveResolvePitched();
        return;
      }
      if (pinned.has('margin') && sel.margin === m) pinned.delete('margin'); // re-clic → AUTO
      else {
        pinned.add('margin');
        sel = { ...sel, margin: m };
      }
      renderSelection();
    });
  });

  // W34/W35 — Bouton « Réinitialiser » : relâche tous les verrous → optimum global vivant
  // (toit plat = W34 ; toit en pente = W35, pose/marge re-libérées).
  optimumBtn?.addEventListener('click', () => {
    if (!closed || vertices.length < 3) return;
    if (!axisChangeAllowed()) return; // PV28 — « Réinitialiser » détruit la pose manuelle
    if (roofType === 'pitched') resetPitchedLocks();
    else resetFlatLocks();
  });
  optimumApplyBtn?.addEventListener('click', applyMatrixOptimum);
  // FIX 2 (V6) — tri (clic en-tête) + filtre par orientation de la MATRICE affichée.
  // Pur repaint : la matrice est déjà calculée, aucun re-balayage.
  document.querySelectorAll<HTMLElement>('[data-rp9-sort]').forEach((th) => {
    th.addEventListener('click', () => setMatrixSort(th.dataset.rp9Sort as MatrixSortKey));
  });
  $<HTMLSelectElement>('rp9-matrix-filter')?.addEventListener('change', (e) => {
    matrixFilter = (e.target as HTMLSelectElement).value;
    paintComparison();
  });

  // ── W50 — FENÊTRE DE PRODUCTION : toggle Année/Mois/Jour + cyclage mois/jour ──
  // Le toggle de scope : Année (12 mois) / Mois (jours du mois) / Jour (24 h). Changer de
  // scope ne refait PAS d'appel serveur si le plan est inchangé (les données sont déjà en
  // cache côté client) → cyclage instantané.
  if (prodScopeWrap) {
    prodScopeWrap.querySelectorAll<HTMLButtonElement>('[data-prod-scope]').forEach((b) => {
      b.addEventListener('click', () => {
        const s = b.dataset.prodScope as ProductionScope;
        if (s !== 'year' && s !== 'month' && s !== 'day') return;
        prodScope = s;
        // Entrer en Jour démarre sur le JOUR TYPE du mois (prodDay = null) ; on garde le
        // mois sélectionné. La date précise n'est demandée qu'à l'usage des flèches jour.
        if (s !== 'day') prodSpecificDate = null;
        syncProductionWindow();
      });
    });
  }
  const cycleProdMonth = (dir: number) => {
    prodMonth = cycleMonth(prodMonth, dir);
    prodDay = null; // changer de mois retombe sur le jour type du nouveau mois
    prodSpecificDate = null;
    syncProductionWindow();
  };
  prodMonthPrevEl?.addEventListener('click', () => cycleProdMonth(-1));
  prodMonthNextEl?.addEventListener('click', () => cycleProdMonth(1));
  const cycleProdDay = (dir: number) => {
    // Depuis le jour type (null), la première flèche pointe sur le 1er (dir>0) ou le
    // dernier (dir<0) jour du mois ; ensuite on cycle dans le mois.
    if (prodDay == null) prodDay = dir > 0 ? 1 : daysInMonth(prodMonth);
    else prodDay = cycleDay(prodMonth, prodDay, dir);
    syncProductionWindow();
  };
  prodDayPrevEl?.addEventListener('click', () => cycleProdDay(-1));
  prodDayNextEl?.addEventListener('click', () => cycleProdDay(1));
  prodDayResetEl?.addEventListener('click', () => {
    prodDay = null; // retour au jour TYPE du mois
    prodSpecificDate = null;
    syncProductionWindow();
  });

  // Les puces `[data-rooftype]` sont détenues par le contrôleur EAGER
  // (createRoofTypeSelect, dans le script de page) : il bascule `aria-pressed` sur
  // chaque puce dès le chargement — bien avant ce boot lourd — et nous notifie. On
  // honore d'abord un choix « pente » fait avant le boot, puis on s'abonne aux
  // changements pour appliquer les effets 3D + cerveau (setRoofType). Repli défensif
  // (aucun contrôleur fourni) : on auto-câble comme avant.
  if (opts.roofType) {
    setRoofType(opts.roofType.get());
    opts.roofType.subscribe(setRoofType);
  } else {
    document.querySelectorAll<HTMLButtonElement>('[data-rooftype]').forEach((b) => {
      b.addEventListener('click', () => setRoofType(b.dataset.rooftype as RoofType));
    });
  }
  function etatHyp(): EtatHypotheses { // ACAL417 — pente et face confirmées ? (source du pan actif)
    const a = activeArea();
    return { pitched: roofType === 'pitched', pitchDeg, pitchSource: a?.pitchSource, facingAzimuthDeg, facingManual, facingAzimuthSource: (a as Record<string, unknown> | undefined)?.facingAzimuthSource, facingAutoInferred: !!ctx.facingAutoInferred };
  }
  function syncPitchChips() {
    syncFacingNote(); // ACAL417 — puces de pente ET de face + mentions « à confirmer »
  }
  function syncFacingChips() {
    syncFacingNote();
  }
  // Boussole 8 points (FR) : nom cardinal de l'azimut courant pour la lecture vivante.
  function facingName(az: number): string {
    const names = ['Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest', 'Ouest', 'Nord-Ouest'];
    const a = ((az % 360) + 360) % 360;
    return names[Math.round(a / 45) % 8];
  }
  // Aligne le curseur fin + sa lecture sur l'azimut courant (clic bouton, zone
  // restaurée/sélectionnée, ou réglage cardinal). Changer de zone active montre
  // ainsi le sens de pente PROPRE à cette zone.
  function syncFacingSlider() { // déclarée (hissée) : appelée dès la fermeture du tracé à la rouverture
    const az = ((facingAzimuthDeg % 360) + 360) % 360;
    if (facingRangeEl) facingRangeEl.value = String(az);
    if (facingValueEl) facingValueEl.textContent = `${facingName(az)} · ${Math.round(az)}°`;
  }
  /** W106 — note honnête sous « Face du pan » : auto-orientée vers une faîtière voisine,
   *  réglée à la main, ou défaut (sud / pan isolé). Vide en mode plat. */
  function syncFacingNote() {
    const h = etatHyp(); syncFacingSlider(); // E110-7 — la lecture du sens suit la note : jamais la face d'un autre pan
    appliquerHypotheses(h, facingNoteEl); // ACAL417 — puces pressées seulement si confirmées + mention de pente
    if (!facingNoteEl) return;
    if (!h.pitched) facingNoteEl.textContent = '';
    // Face incompatible — écart > 20° à la perpendiculaire de l'égout désigné : la pose est inchangée, la note dit l'écart (aucun nombre de panneaux).
    else facingNoteEl.textContent = `${facingManual ? 'Face tenue pour ce pan (forme du toit ou votre réglage) : elle ne change pas toute seule.' : etatHypotheses(h).noteFace} ${closed ? phraseFaceDeBiais([...vertices], facingAzimuthDeg, activeArea()?.edges) : ''}`.trim();
  }
  const confirmerPente = (avantDeg: number = pitchDeg) => { confirmerPenteDuPan(areas as never, idsDecoupe, activeAreaId, avantDeg, pitchDeg, sourcePenteClic(pitchDeg) as Record<string, unknown>); }; // ACAL1735
  const remettrePente = () => { if (pitchRangeEl) pitchRangeEl.value = String(Math.round(pitchDeg)); };
  const panActifRang = () => { const i = areas.findIndex((a) => a.id === activeAreaId); return { pan: areas[i], index: i }; };
  const penteRefusee = (remettre: () => void) => { const { pan, index } = panActifRang(); return refuserGestePente(pan, index, (m) => setStatus(m), remettre); }; // ACAL574 — pan verrouillé ou existant : refus nommé, rien d'écrit
  document.querySelectorAll<HTMLButtonElement>('[data-pitch]').forEach((b) => {
    b.addEventListener('click', () => {
      if (penteRefusee(remettrePente)) return; const avant = pitchDeg;
      pitchDeg = Number(b.dataset.pitch);
      if (pitchRangeEl) pitchRangeEl.value = String(Math.round(pitchDeg));
      if (pitchValueEl) pitchValueEl.textContent = `${Math.round(pitchDeg)}°`;
      confirmerPente(avant); syncPitchChips();
      if (roofType === 'pitched' && closed) pitchedRecompute();
    });
  });
  pitchRangeEl?.addEventListener('input', () => {
    if (penteRefusee(remettrePente)) return;
    const v = Number(pitchRangeEl.value); if (!Number.isFinite(v)) return;
    const avant = pitchDeg; pitchDeg = v;
    if (pitchValueEl) pitchValueEl.textContent = `${Math.round(v)}°`;
    confirmerPente(avant); syncPitchChips();
    if (roofType === 'pitched' && closed) pitchedRecompute();
  });
  monterAidePente(pitchRangeEl?.parentElement ?? null, (deg, source) => { // ACAL416 — pente en %, ou portée + hauteur
    if (penteRefusee(remettrePente)) return;
    pitchDeg = deg;
    if (pitchRangeEl) pitchRangeEl.value = String(Math.round(deg));
    if (pitchValueEl) pitchValueEl.textContent = `${Math.round(deg)}°`;
    const a = activeArea(); if (a) a.pitchSource = source;
    syncPitchChips();
    if (roofType === 'pitched' && closed) pitchedRecompute();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-facing]').forEach((b) => {
    b.addEventListener('click', () => {
      if (penteRefusee(syncFacingSlider)) return;
      facingAzimuthDeg = Number(b.dataset.facing);
      // W106 — choix manuel : il GAGNE et est PER-ZONE (persisté via snapshotActiveAreaGeometry) ;
      // l'auto-inférence d'adjacence ne l'écrasera plus pour cette zone.
      facingManual = true; ctx.facingAutoInferred = false;
      const a = activeArea();
      if (a) a.facingManual = true;
      syncFacingChips(); syncFacingSlider();
      if (roofType === 'pitched' && closed) pitchedRecompute();
    });
  });
  // Curseur FIN du sens de la pente (0–359°) : règle n'importe quelle direction,
  // par zone, sans jamais rejeter le nombre tapé. Normalise dans [0,360) puis
  // re-résout la pose en pente (zone fermée), exactement comme les boutons cardinaux.
  facingRangeEl?.addEventListener('input', () => {
    if (penteRefusee(syncFacingSlider)) return;
    const v = Number(facingRangeEl.value); if (!Number.isFinite(v)) return;
    facingAzimuthDeg = ((v % 360) + 360) % 360;
    if (facingValueEl) facingValueEl.textContent = `${facingName(facingAzimuthDeg)} · ${Math.round(facingAzimuthDeg)}°`;
    syncFacingChips();
    if (roofType === 'pitched' && closed) pitchedRecompute();
  });
  syncFacingSlider();
  syncPitchChips(); // ACAL417 — au chargement, aucune puce pressée tant que rien n'est confirmé

  // W109 — débord panneaux autorisé (m) : valeur typée NON snappée (step="any"), bornée ≥ 0
  // côté logique seulement. Change la CAPACITÉ géométrique (plus de panneaux aux rives) puis
  // re-résout/re-rend (recalc gère plat ET pente) ; le cap besoin (facture) reste intact.
  overhangInputEl?.addEventListener('input', () => {
    const { valueM, warning } = readSetbackInput(overhangInputEl.value, overhangM); // virgule OU point ; illisible ⇒ débord précédent gardé
    overhangM = valueM; if (warning) setStatus(`Débord : ${warning}`.replace('Débord : Retrait', 'Débord').replace(/retrait/g, 'débord'));
    if (closed) recalc();
  });

  // — V2 : curseur d'inclinaison (exploration fine) + bouton « reco » —
  if (tiltRangeEl) {
    tiltRangeEl.min = String(TILT_SWEEP_MIN);
    tiltRangeEl.max = '35';
    tiltRangeEl.step = '1';
    // D-ACAL-196 — `gesteCurseurPente` (panVerrouille.ts) : pan verrouillé ⇒ même refus que les autres gestes de pente, rien d'écrit.
    const onTilt = gesteCurseurPente(tiltRangeEl, panActifRang, (m) => setStatus(m), (v) => {
      // W34 — le curseur VERROUILLE l'inclinaison ; les autres axes se re-résolvent
      // autour (via liveResolveFlat). PVGIS de l'inclinaison hors grille est affiné
      // en arrière-plan (ensurePvgisForLockedTilt).
      pinned.add('tilt');
      sel = { ...sel, tilt: v };
      if (tiltValueEl) tiltValueEl.textContent = `${Math.round(v)}°`;
      renderSelection();
    });
    tiltRangeEl.addEventListener('input', onTilt);
  }
  // ACAL1838 (D-ACAL-135) — le curseur d'heure du soleil va du LEVER au COUCHER réels du jour de la scène à la
  // latitude du toit (`curseurSoleil`, LA règle ; la page client lit ces bornes et le libellé accessible sur
  // `#rp9-sun-hour`) : jamais 6 h–18 h fixes, ni nuit ; l'heure est ramenée dans les bornes (date, saison, année).
  function bornerCurseurSoleil(): void {
    if (!sunHourEl) return;
    const curseur = curseurSoleil(ctx.centroidLat, ctx.sunDay, ctx.sunHour, Number(sunHourEl.step) || 1);
    sunHourEl.disabled = curseur === null; // soleil jamais levé (latitude polaire) : aucune heure proposée
    if (!curseur) return;
    [sunHourEl.min, sunHourEl.max] = [String(curseur.min), String(curseur.max)];
    sunHourEl.setAttribute('aria-label', `Heure solaire (${curseur.min} h à ${curseur.max} h, midi solaire = 12 h)`);
    if (ctx.sunHour !== curseur.heure) ctx.sunHour = curseur.heure;
    sunHourEl.value = String(curseur.heure);
    if (sunHourValueEl) sunHourValueEl.textContent = `${curseur.heure} h`;
  }
  // W87 — heure du soleil : déplace ctx.sunHour (entre lever et coucher, ACAL1838) et re-rend la scène
  // ACTIVE (renderActive → renderScene repositionne le VRAI soleil + son ombre portée).
  // Ne touche AUCUN axe de config (la disposition est inchangée), seul le soleil bouge.
  if (sunHourEl) {
    sunHourEl.addEventListener('input', () => {
      const h = Math.round(Number(sunHourEl.value));
      if (!Number.isFinite(h)) return;
      ctx.sunHour = h;
      if (sunHourValueEl) sunHourValueEl.textContent = `${h} h`;
      shadingUi.redessiner(); // ACAL1900 — le soleil bouge, la pose tenue reste
      shadingUi.refreshHeatmap(); // WJ21 — le re-rendu a recréé les panneaux : garde la heatmap
    });
  }
  // CALX119 — DATE LIBRE pour le jour de la scène : l'année ÉCRITE reste 2028 (HeureLegale la lit), le jour 1–365 se
  // compte sans 29 février (rejeu lot 40 : 172 = 21 juin, 355 = 21 décembre), seuls le mois et le jour comptent pour la
  // déclinaison solaire (`sunDirection`/`sunPosition` ne prennent qu'un jour 1–366, pas
  // une année réelle). Créée ICI si la page ne la fournit pas déjà (`ensureTypePicker`,
  // `obstaclesUi.ts`, même patron) : ancrée dans le bandeau `#rp9-sun-controls` existant.
  const SCENE_DATE_REF_YEAR = 2028, ANNEE_DES_JOURS = 2027; // les jours des saisons (172, 355) : année de 365 jours
  const dayOfYearToDateValue = (dayOfYear: number): string => {
    const clamped = Math.max(1, Math.min(365, Math.round(dayOfYear)));
    const d = new Date(Date.UTC(ANNEE_DES_JOURS, 0, clamped));
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${SCENE_DATE_REF_YEAR}-${mm}-${dd}`;
  };
  const dateValueToDayOfYear = (value: string): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!m) return null;
    const d = new Date(Date.UTC(ANNEE_DES_JOURS, Number(m[2]) - 1, Number(m[3]))); // 29 février ⇒ jour 60 (1er mars)
    if (Number.isNaN(d.getTime())) return null;
    const start = Date.UTC(ANNEE_DES_JOURS, 0, 1);
    return Math.round((d.getTime() - start) / 86400000) + 1;
  };
  const ensureSceneDateInput = (): HTMLInputElement | null => {
    const existing = $<HTMLInputElement>('rp9-sun-date');
    if (existing) return existing;
    if (!sunControlsHost || typeof document.createElement !== 'function') return null;
    const row = document.createElement('div');
    row.className = 'flex items-center gap-3';
    const label = document.createElement('label');
    label.setAttribute('for', 'rp9-sun-date');
    label.className = 'tech-label shrink-0 text-lune-faint';
    label.textContent = 'Date';
    const input = document.createElement('input');
    input.id = 'rp9-sun-date';
    input.type = 'date';
    input.className = 'rp9-input';
    input.setAttribute('aria-label', 'Date libre pour le soleil de la scène');
    row.appendChild(label);
    row.appendChild(input);
    // Insérée AVANT la ligne « Saison » (les deux bascules restent des raccourcis vers
    // cette même date, lisibilité haut→bas : date d'abord, raccourcis ensuite).
    const seasonRow = sunControlsHost.querySelector('[data-sun-season]')?.parentElement ?? null;
    if (seasonRow) sunControlsHost.insertBefore(row, seasonRow);
    else sunControlsHost.appendChild(row);
    return input;
  };
  const sunDateEl = ensureSceneDateInput();
  bornerCurseurSoleil(); // ACAL1838 — dès l'ouverture : lever → coucher du jour de la scène
  if (sunDateEl) {
    sunDateEl.value = dayOfYearToDateValue(ctx.sunDay);
    sunDateEl.addEventListener('change', () => {
      const day = dateValueToDayOfYear(sunDateEl.value);
      if (day == null) return; // saisie incomplète/invalide : rien ne bouge (jamais un jour deviné)
      ctx.sunDay = day;
      bornerCurseurSoleil(); // ACAL1838 — bornes du jour choisi, heure ramenée dedans
      // Une date libre n'est PLUS l'un des deux raccourcis saisonniers — sauf coïncidence.
      document.querySelectorAll<HTMLButtonElement>('[data-sun-season]').forEach((o) =>
        o.setAttribute('aria-pressed', String(
          (o.dataset.sunSeason === 'summer' && day === 172) ||
            (o.dataset.sunSeason !== 'summer' && day === WINTER_SOLSTICE_DAY),
        )),
      );
      shadingUi.redessiner(); // ACAL1900 — le soleil bouge, la pose tenue reste
      shadingUi.refreshHeatmap(); // WJ21 — garde la heatmap après le re-rendu
    });
  }
  // W87 — saison : hiver (solstice = pire cas d'ombrage, défaut) ou été (jour 172). Les
  // deux bascules restent des RACCOURCIS vers la même date libre (CALX119) : elles la
  // font juste avancer/reculer, la date affichée suit.
  document.querySelectorAll<HTMLButtonElement>('[data-sun-season]').forEach((b) => {
    b.addEventListener('click', () => {
      ctx.sunDay = b.dataset.sunSeason === 'summer' ? 172 : WINTER_SOLSTICE_DAY;
      document.querySelectorAll<HTMLButtonElement>('[data-sun-season]').forEach((o) =>
        o.setAttribute('aria-pressed', String(o === b)),
      );
      if (sunDateEl) sunDateEl.value = dayOfYearToDateValue(ctx.sunDay); // CALX119 — la date reflète le raccourci
      bornerCurseurSoleil(); // ACAL1838 — bornes du jour choisi, heure ramenée dedans
      shadingUi.redessiner(); // ACAL1900 — le soleil bouge, la pose tenue reste
      shadingUi.refreshHeatmap(); // WJ21 — garde la heatmap après le re-rendu saisonnier
    });
  });
  // CALX120 — deux boutons de LECTURE (journée / année) qui animent `ctx.sunDay`/
  // `ctx.sunHour` pas à pas, créés ICI si la page ne les fournit pas déjà (même patron
  // que le champ date CALX119 ci-dessus), ancrés dans le même bandeau.
  const ensureSoleilPlayButtons = (): { jourBtn: HTMLButtonElement; anneeBtn: HTMLButtonElement; noteEl: HTMLElement | null } | null => {
    const existingJour = $<HTMLButtonElement>('rp9-sun-play-day');
    const existingAnnee = $<HTMLButtonElement>('rp9-sun-play-year');
    if (existingJour && existingAnnee) {
      return { jourBtn: existingJour, anneeBtn: existingAnnee, noteEl: $('rp9-sun-play-note') };
    }
    if (!sunControlsHost || typeof document.createElement !== 'function') return null;
    const row = document.createElement('div');
    row.className = 'flex flex-wrap items-center gap-2';
    const mkBtn = (id: string, label: string): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.className = 'rp9-chip';
      b.setAttribute('aria-pressed', 'false');
      b.textContent = label;
      return b;
    };
    const jourBtn = mkBtn('rp9-sun-play-day', '▶ Lecture jour');
    const anneeBtn = mkBtn('rp9-sun-play-year', '▶ Lecture année');
    row.appendChild(jourBtn);
    row.appendChild(anneeBtn);
    const note = document.createElement('p');
    note.id = 'rp9-sun-play-note';
    note.className = 'text-xs leading-relaxed text-lune-faint';
    note.setAttribute('role', 'status');
    sunControlsHost.appendChild(row);
    sunControlsHost.appendChild(note);
    return { jourBtn, anneeBtn, noteEl: note };
  };
  const soleilBtns = ensureSoleilPlayButtons();
  let soleilPlayer: SoleilPlayer | null = null;
  const getSoleilPlayer = (): SoleilPlayer => {
    if (!soleilPlayer) {
      soleilPlayer = createSoleilPlayer({
        schedule: (cb) => window.setTimeout(cb, 700),
        cancel: (h) => window.clearTimeout(h),
        reducedMotion: opts.reducedMotion === true,
      });
    }
    return soleilPlayer;
  };
  const applySoleilStep = (s: { sunDay: number; sunHour: number }): void => {
    const jourChange = s.sunDay !== ctx.sunDay;
    ctx.sunDay = s.sunDay;
    ctx.sunHour = s.sunHour;
    if (sunHourEl) sunHourEl.value = String(Math.round(s.sunHour));
    if (sunHourValueEl) sunHourValueEl.textContent = `${Math.round(s.sunHour)} h`;
    if (sunDateEl) sunDateEl.value = dayOfYearToDateValue(s.sunDay);
    if (jourChange) bornerCurseurSoleil(); // ACAL1838 — lecture de l'année : bornes du nouveau jour
    document.querySelectorAll<HTMLButtonElement>('[data-sun-season]').forEach((o) => o.setAttribute('aria-pressed', 'false'));
    shadingUi.redessiner(); // ACAL1900 — le soleil bouge, la pose tenue reste
    shadingUi.refreshHeatmap(); // WJ21 — le re-rendu a recréé les panneaux : garde la heatmap
  };
  if (soleilBtns) {
    soleilBtns.jourBtn.addEventListener('click', () => {
      const player = getSoleilPlayer();
      if (player.playing) {
        player.stop();
        soleilBtns.jourBtn.setAttribute('aria-pressed', 'false');
        return;
      }
      // ACAL1838 — la lecture du jour parcourt les MÊMES heures que le curseur (lever → coucher).
      const stepHour = Number(sunHourEl?.step) || 1; // le pas SAISI du curseur d'heure existant
      const curseur = curseurSoleil(ctx.centroidLat, ctx.sunDay, ctx.sunHour, stepHour);
      const bounds = curseur ? { riseHour: curseur.min, setHour: curseur.max } : null;
      if (!bounds) {
        if (soleilBtns.noteEl) soleilBtns.noteEl.textContent = 'Le soleil ne se lève pas à cette latitude et cette date — aucune lecture possible.';
        return;
      }
      if (soleilBtns.noteEl) soleilBtns.noteEl.textContent = '';
      soleilBtns.jourBtn.setAttribute('aria-pressed', 'true');
      soleilBtns.anneeBtn.setAttribute('aria-pressed', 'false');
      player.playDay({ sunDay: ctx.sunDay, sunHour: ctx.sunHour }, bounds, stepHour, (s) => {
        applySoleilStep(s);
        if (!player.playing) soleilBtns.jourBtn.setAttribute('aria-pressed', 'false');
      });
    });
    soleilBtns.anneeBtn.addEventListener('click', () => {
      const player = getSoleilPlayer();
      if (player.playing) {
        player.stop();
        soleilBtns.anneeBtn.setAttribute('aria-pressed', 'false');
        return;
      }
      if (soleilBtns.noteEl) soleilBtns.noteEl.textContent = '';
      soleilBtns.anneeBtn.setAttribute('aria-pressed', 'true');
      soleilBtns.jourBtn.setAttribute('aria-pressed', 'false');
      player.playYear({ sunDay: ctx.sunDay, sunHour: ctx.sunHour }, (s) => {
        applySoleilStep(s);
        if (!player.playing) soleilBtns.anneeBtn.setAttribute('aria-pressed', 'false');
      });
    });
  }
  // WJ22 — bascule « Fourchette réaliste » : active/désactive la couche de pertes
  // climatiques honnêtes (fourchette de confiance) puis re-rend la carte de résultat.
  // Défaut OFF → chiffre unique inchangé.
  const climateToggleEl = $<HTMLButtonElement>('rp9-climate-toggle');
  climateToggleEl?.addEventListener('click', () => {
    ctx.climateBandOn = !ctx.climateBandOn;
    climateToggleEl.setAttribute('aria-pressed', String(ctx.climateBandOn));
    shadingUi.redessiner(); // ACAL1900 — bande climatique : redessin, pas une re-pose
  });
  // W46 — bouton « Recommandé » de l'inclinaison = AFFORDANCE PAR AXE : il LIBÈRE LE
  // SEUL axe inclinaison (retour AUTO) en TENANT tous les autres verrous accumulés, puis
  // re-résout. Il NE doit PAS tout réinitialiser (« Réinitialiser » fait ça). Auparavant
  // un `pinned.clear()` ici effaçait silencieusement orientation/azimut/pose/marge déjà
  // verrouillés — l'optimiseur SEMBLAIT « cesser de tenir » les choix après quelques
  // verrous. On aligne ce bouton sur la puce data-tilt="reco" : delete('tilt') seulement.
  tiltRecoBtn?.addEventListener('click', () => {
    if (!axisChangeAllowed()) return; // PV28
    pinned.delete('tilt');
    sel = { ...sel, tilt: 'reco' };
    renderSelection();
  });

  // — Obstacles : bouton « ajouter »/« effacer » + édition numérique : voir roofPro11/obstaclesUi.ts —

  // — Recherche d'adresse (géocodage W75) : voir roofPro11/mapDraw.ts —

  /**
   * CAL248 — accès solaire par module du pan ACTIF, dans la forme du contrat v2
   * (`$defs/solarAccess`), prêt pour `serializeLayout`. `null` quand rien n'est
   * calculable (aucune obstruction renseignée, aucun module posé) : le document sort
   * alors SANS accès solaire, jamais avec des valeurs par défaut.
   */
  // ACAL138 — date du DERNIER calcul d'accès solaire écrit, par contenu : deux
  // sérialisations sans geste portent la MÊME date (et la date relue du document tant que
  // les valeurs n'ont pas changé).
  let memoAccesSolaire: MemoAcces | null = null;
  function activeSolarAccessMeta():
    | { solarAccessByZone: Record<string, import('./roofPro11/prefill').SerializedSolarAccess> }
    | null {
    // ACAL138 — les modules POSÉS du pan actif, dans l'ordre exact de `geometry.panels`
    // (placement libre compris) : la même liste que le document — jamais tout le pavage.
    const panneaux = geometrieZoneActive(ctx)?.panels ?? [];
    const s = shadingUi.solarAccessAnnuel(panneaux.map((p) => ({ x: p.cx, y: p.cy })));
    if (!s) return null;
    // ACAL721 — bandes (sous-chaînes de la fiche du module du pan) ; l'enveloppe + le mémo de date : bandesAcces.ts
    const bandes = bandesDuPan({
      catalogue: affectationDesPans(catalogueModulesAtelier, ctx.areas, ctx.modulesDuDocument).catalogue,
      moduleId: activeArea()?.moduleId, panneaux,
      inclinaisonDeg: ctx.layoutPlan?.tiltDeg ?? ctx.pitchDeg, azimutFaceDeg: ctx.facingAzimuthDeg,
      acces: shadingUi.solarAccessAnnuel,
    });
    const res = enveloppeAccesSolaire(s, memoAccesSolaire, activeArea()?.geometrieEnregistree?.solarAccess, bandes);
    memoAccesSolaire = res.memo;
    return { solarAccessByZone: { [ctx.activeAreaId]: res.acces } };
  }

  /** ACAL459 — table d'ombrage par direction du pan ACTIF + signature courante des sources (méta par pan). */
  const activeShadeTableMeta = () => shadingUi.metaTableOmbrage(geometrieZoneActive(ctx)); // ACAL460 — + vue du ciel ; corps extrait (ACAL726)

  // ═══════════ CALX3 — L'ENTRÉE MOTEUR, LE PLAN APPLIQUÉ, LES RACCOURCIS ═══════════
  //
  // L'atelier de calepinage poste une `entree` au moteur, lui applique le plan rendu,
  // et branche ses huit raccourcis clavier sur les gestes du constructeur. Les trois
  // passaient jusqu'ici par des clés qui n'existaient pas. La COMPOSITION du document
  // vit dans `roofPro11/entreeMoteur.ts` (pure, testée) ; ici on ne fait que lire la
  // scène vivante et rebrancher les gestes déjà en place.

  /** CALX3 — le kit du pavage COURANT : géométrie et puissance de module lues sur le
   *  plan gagnant, jamais un catalogue deviné. Sans plan (rien de pavé encore), on
   *  retombe sur le module du cerveau d'estimation, celui qui pavera. */
  function kitDeLaScene(): KitScene {
    const grid = ctx.layoutPlan?.grid ?? null;
    const longM = grid ? Math.max(grid.slopeLenM, grid.rowWidthM) : PANEL2_LONG_M;
    const courtM = grid ? Math.min(grid.slopeLenM, grid.rowWidthM) : PANEL2_SHORT_M;
    const wattPlan = grid && grid.panels.length ? (grid.kwc * 1000) / grid.panels.length : null;
    const watt = devisOrigin?.panelWatt ?? (wattPlan && wattPlan > 0 ? wattPlan : PANEL2_WATT);
    // Le grand côté dans le sens de la pente = pose PORTRAIT ; sinon PAYSAGE.
    const orientation = !grid || grid.slopeLenM >= grid.rowWidthM ? 'PORTRAIT' : 'PAYSAGE';
    // Une pose Est-Ouest est un chevron DOS-À-DOS : deux modules par table.
    const famille = ctx.layoutPlan?.family ?? ctx.sel.family;
    return {
      code: `ATELIER-${Math.round(watt)}`,
      libelle: `Module posé par l’atelier — ${Math.round(watt)} Wc`,
      moduleLongM: longM,
      moduleCourtM: courtM,
      puissanceModuleWc: watt,
      inclinaisonDeg: ctx.layoutPlan?.tiltDeg ?? ctx.pitchDeg,
      orientation,
      modulesParTable: famille === 'eastwest' ? 2 : 1,
    };
  }

  /** CALX3 — la scène d'atelier réduite à ce que le moteur sait lire. Les pans figés
   *  viennent de `ctx.areas` ; le pan ACTIF est surchargé par son état d'édition vivant
   *  (tracé et obstacles en cours), exactement comme à la sérialisation du layout. */
  function sceneMoteur(): SceneMoteur {
    const pans = ctx.areas.map((a) => {
      const actif = a.id === ctx.activeAreaId;
      return {
        id: a.id,
        label: a.label,
        vertices: actif ? ctx.vertices : a.vertices,
        obstacles: obstaclesDuPan(ctx, a.id),
        pitchDeg: actif ? ctx.pitchDeg : a.pitchDeg,
        facingAzimuthDeg: actif ? ctx.facingAzimuthDeg : a.facingAzimuthDeg,
        neededPanels: actif ? ctx.neededPanels : a.neededPanels,
        neededAuto: actif ? ctx.neededAuto : a.neededAuto,
      };
    });
    // Aucune zone enregistrée encore (premier tracé) : le pan actif vivant seul.
    if (!pans.length && ctx.vertices.length >= 3) {
      pans.push({
        id: ctx.activeAreaId || 'PAN-A',
        label: 'Pan',
        vertices: ctx.vertices,
        obstacles: ctx.obstacles,
        pitchDeg: ctx.pitchDeg,
        facingAzimuthDeg: ctx.facingAzimuthDeg,
        neededPanels: ctx.neededPanels,
        neededAuto: ctx.neededAuto,
      });
    }
    return {
      repere: devisOrigin?.devisId != null
        ? `DEVIS-${devisOrigin.devisId}`
        : (ctx.activeArea()?.label ?? 'RELEVE'),
      pans,
      zonesExclusion: [...(ctx.exclusionZones ?? []), ...zonesCommunes(ctx)],
      retraits: { ...setbacks },
      kit: kitDeLaScene(),
      // ACAL257 — l'allée du calepinage (document) et les dégagements de la société.
      alleeTechniqueM: ctx.alleeTechnique?.largeurM ?? null, // ACAL258 — l'allée de CE calepinage (état vivant)
      degagementsSociete: opts.reglagesAtelier?.degagements ?? null,
    };
  }

  /** CALX3 — le document d'entrée du moteur, ou `null` tant qu'aucun pan n'est tracé. */
  function entreeMoteur(): DocumentMoteur | null {
    return composerEntreeMoteur(sceneMoteur());
  }

  /**
   * CALX3 — repose les modules à partir du plan que le moteur a rendu.
   *
   * Le plan revient en rangées (position transversale + tronçons + compte) : on en
   * déduit les centres de modules, on les ramène dans le repère du pavage courant,
   * et on les re-snappe sur la lattice — le MÊME chemin que le rechargement d'un
   * dossier. L'atelier est PHOTOGRAPHIÉ juste avant (CAL100), donc Ctrl+Z revient à
   * la disposition d'avant. Rend `false` sans rien changer quand il n'y a pas de
   * pavage, pas de plan, ou aucune cellule atteignable — jamais un pan à moitié posé.
   */
  function appliquerPlan(resultat: unknown): boolean {
    if (!ctx.layoutPlan) return false;
    const scene = sceneMoteur();
    const sortie = centresDepuisPlan(resultat, scene);
    if (!sortie) return false;
    const centres = horsPartieCommune(ctx, versRepereDuPack(sortie.centres, sortie.ancrage, ctx.layoutPlan.pack.origin));
    if (!centres.length) return false;
    // R75 — le compte que « Remplir automatiquement » a ANNONCÉ : s'il en manque, le bandeau le dit, avec la raison.
    const annonces = modulesAnnoncesParLePlan(resultat, centres.length);
    // Placement LIBRE : les positions continues du plan sont reposées telles quelles.
    if (layoutEditor.isFreeMode()) {
      ctx.pushWorkshopHistory?.();
      const pose = layoutEditor.hydrateLayout(centres, undefined, 'free');
      if (pose) direPlanApplique(phrasePlanApplique({ annonces, reposes: centres.length, emplacements: centres.length, positions: centres.length }, fmt), centres.length);
      return pose;
    }
    layoutEditor.ensureLayoutState();
    const st = ctx.layoutState;
    if (!st || !st.cells.length) return false;
    const reposes = resnapEnMasse(casesPermises(st), centres);
    if (!reposes.length) return false;
    ctx.pushWorkshopHistory?.();
    st.occupied.clear();
    for (const idx of reposes) st.occupied.add(idx);
    ctx.layoutSel = null;
    layoutEditor.renderCustomLayout();
    layoutEditor.renderLayoutPanel();
    // R75 — 16 annoncés sur une grille de 8 cellules ⇒ 8 reposés : c'est DIT, avec les deux comptes et la raison.
    direPlanApplique(phrasePlanApplique({ annonces, reposes: reposes.length, emplacements: st.cells.length, positions: centres.length }, fmt), reposes.length);
    return true;
  }
  /** R75 — écrit le bandeau du plan appliqué ET retient le compte qu'il annonce : il s'effacera au premier rendu d'un autre compte. */
  function direPlanApplique(texte: string, compte: number) {
    setStatus(texte);
    bandeauDuPlan.retenir(texte, compte);
  }

  // CALX3 — l'aimantation des positions libres (CAL81) : allumée par défaut, donc le
  // comportement d'aujourd'hui. La couper laisse les positions exactement où elles
  // sont posées ; la rallumer ré-aimante tout de suite ce qui est posé, sinon la
  // bascule ne se verrait nulle part.
  let aimantationActive = true;
  function basculerAimantation() {
    aimantationActive = !aimantationActive;
    ctx.aimantationActive = aimantationActive; // ACAL425 — le glissé libre lit le même état
    if (aimantationActive && layoutEditor.isFreeMode()) {
      const poses = layoutEditor.freePanels();
      if (poses.length) {
        const aimantes = poses.map((p, i) => {
          const cible = layoutEditor.freeSnapCandidate(i, p.cx, p.cy);
          return { cx: cible.cx, cy: cible.cy };
        });
        ctx.pushWorkshopHistory?.();
        layoutEditor.hydrateLayout(aimantes, undefined, 'free');
      }
    }
    setStatus(
      aimantationActive
        ? 'Aimantation activée : les positions libres se collent aux rives et aux panneaux voisins.'
        : 'Aimantation coupée : les positions libres restent exactement où vous les posez.',
    );
  }

  function basculerPleinEcran() {
    const doc = document as Document & { fullscreenElement?: Element | null };
    const cible = mapEl;
    if (!cible) return;
    try {
      if (doc.fullscreenElement) {
        void document.exitFullscreen?.();
        return;
      }
      const demande = cible.requestFullscreen?.();
      if (demande && typeof demande.catch === 'function') {
        demande.catch(() => setStatus('Le plein écran a été refusé par le navigateur.'));
      }
    } catch {
      setStatus('Le plein écran n’est pas disponible dans ce navigateur.');
    }
  }

  /** CALX3 — les huit raccourcis de l'atelier, branchés sur les gestes existants. */
  const raccourcisAtelier = gardeRaccourcis(construireRaccourcis({
    outilTrace: () => {
      setObstacleMode(false);
      ctx.pendingZoneNature = null;
      mesureUi.cancel();
      setStatus('Outil tracé : touchez la carte pour poser les coins du toit.');
    },
    outilObstacle: () => setObstacleMode(!ctx.obstacleMode),
    outilZone: () => obstaclesUi.beginZone(ctx.pendingZoneNature ?? 'INTERDITE'),
    outilMesure: () => {
      if (mesureUi.isActive()) mesureUi.cancel();
      else mesureUi.begin('distance');
      renderMeasurements();
    },
    aimantation: basculerAimantation,
    supprimer: supprimerSelection, // critique L (L4) — le même retrait que Suppr sur la carte sans écran
    dupliquer: () => { $<HTMLButtonElement>('rp9-obs-duplicate')?.click(); }, // ACAL492 — le bouton dit « Sélectionnez d’abord… »
    copier: () => { layoutEditor.copierSelection(); }, // ACAL553
    coller: () => { layoutEditor.collerSelection(); },
    pleinEcran: basculerPleinEcran,
  }));

  // W114/W115 — API de la page de design : layout sérialisé (W113), PNG de la 3D (W115). Boot complet seulement ; absent → aucun effet.
  opts.onApiReady?.({
    // ACAL1329 — un pan AJOUTÉ est en cours de tracé (du premier clic au dernier point) : l'hôte n'écrit aucun brouillon.
    ajoutDePanEnCours: () => ajoutDePanEnCours(areas, activeAreaId, closed),
    tailleAutoPermise: () => tailleAutoPermise(ctx), // lot 18 — document vierge et pose non tenue, seuls cas où une cible tardive se pose
    // ACAL26 — le wrapper délègue au sérialiseur CÂBLÉ (`hydratation.ts`) : la composition
    // de la meta (origine devis, accès solaire, retraits, horizon, modules) est la même
    // qu'avant, et ses DEUX branches portent désormais la couche électrique.
    serializeLayout: (billKwh?: number | null, meta?: import('./roofPro11/prefill').SerializeMeta) => avecCotesToit(
      serialiserDocumentAtelier(
        ctx,
        // ACAL31 — sans facture saisie, le billKwh RELU (ou null) ; ACAL311 — les kWh SERVIS d'abord.
        billKwh ?? consumption.kwhServi() ?? (closed && vertices.length >= 3 && monthlyBill() > 0
          ? billToAnnualKwh(monthlyBill())
          : typeof ctx.documentRelu?.billKwh === 'number' ? (ctx.documentRelu.billKwh as number) : null),
        {
          // PV19 — l'origine devis (id / puissance panneau / scénario vendus) sert de socle.
          devisOrigin,
          // CAL248 — l'accès solaire par module du pan actif voyage avec le document.
          solarAccess: { ...activeSolarAccessMeta(), ...activeShadeTableMeta() }, // ACAL459 — + table d'ombrage par direction
          // CAL76 — les quatre retraits de rive RÉGLÉS voyagent avec le document.
          setbacks,
          // CAL93 — le profil d'horizon lointain RÉGLÉ voyage avec le document.
          horizonProfile: ctx.horizonProfile as import('./roofPro11/prefill').SerializeMeta['horizonProfile'],
          // CALX109/CALX110 câblage — le catalogue + le module de chaque pan.
          // ACAL30 — les modules du document absents du catalogue (archivés) restent résolubles.
          modules: affectationDesPans(catalogueModulesAtelier, ctx.areas, ctx.modulesDuDocument),
          // ACAL26 — la couche électrique (organes + cheminements) dans les DEUX branches.
          coucheElectrique,
        },
        meta,
      ), toitParCotes.pourDocument()), // ACAL1706 — les cotes saisies à « Créer le toit » voyagent avec le document
    // ACAL71 — un contour géoréférencé (plan importé calé…) devient un NOUVEAU pan : même
    // validateur et même refus de croisement que le tracé ; le pan actif est figé d'abord,
    // puis le nouveau est chargé et fermé par la voie du tracé (`loadArea` → `recalc`).
    ajouterPanDepuisContour: (contourLngLat: unknown) => {
      const verdict = nouveauPanDepuisContour(contourLngLat, areas, duDossier ?? moduleDeDepart(lireModulesDisponibles(opts.modulesDisponibles))); // ACAL1273
      if (!verdict.ok) {
        setStatus(verdict.motif);
        return verdict;
      }
      if (!closed && vertices.length === 0) { // ACAL421 — le pan vide de départ n'est pas gardé
        areas.splice(areas.findIndex((a) => a.id === activeAreaId), 1);
      } else if (!quitterVu()) {
        if (closed && vertices.length >= 3) capturerGeometrieActive();
        snapshotActiveAreaGeometry();
        snapshotActiveAreaResult();
      }
      areas.push(verdict.pan);
      activeAreaId = verdict.pan.id;
      loadArea(verdict.pan);
      renderAreasPanel();
      setStatus(`${verdict.pan.label} ajouté depuis le contour — enregistrez pour le conserver.`);
      return { ok: true as const, id: verdict.pan.id };
    },
    ajouterObstacleDepuisContour: (contour: unknown, type: unknown) => obstaclesUi.poserObstacleDepuisContour(contour, type), // ACAL531
    // ACAL26 — un onglet du Rail applique UNE section du document par la même fonction que
    // le boot (horizonProfile, poseSurfaces, underlay, environment).
    appliquerSection: (cle: CleSectionAtelier, valeur: unknown) => {
      if (cle === 'horizonProfile') return void shadingUi.setHorizonProfile(deserializeHorizonProfileFromLayout({ horizonProfile: valeur }));
      if (cle === 'underlay') return void semerFondDepuisDocument({ underlay: valeur });
      appliquerHydratation(hydratationDeSection(cle, valeur));
      if (cle === 'zones') [syncPitchChips, syncFacingChips, syncFacingSlider].forEach((f) => f()); // ACAL366
      recalc(false); // Lot 69 (reprise, Q5) — une section appliquée n'est pas un geste de pose
    },
    // ACAL286 — la table d'affectation SERVIE (électrique.affectation[], couleurs de chaîne /
    // MPPT) teinte les modules du pan actif ; table vide ou non servie ⇒ teinte éteinte.
    // Aucune écriture : la teinte est dérivée du résultat serveur, jamais sérialisée.
    setAffectationChaines: (rows: readonly AffectationRow[] | null | undefined, mode: AffectationMode = 'chaine', obsoletes?: readonly { module: string }[]) => {
      poserAffectationChaines(ctx, rows, mode, obsoletes); // ACAL1641 ; D-ACAL-426
      optimizer.repeindreCarte(); // ACAL1914 — l'estimation de la carte ne compte que les panneaux raccordés
      scene3d.rafraichirAffectation();
    },
    // ACAL87 — PROMESSE : l'aperçu est lu après un rendu réel ; null si l'image est vide.
    snapshot: () => scene3d.snapshot(),
    // CAL180 — export « image HD » : rendu hors écran 2×/3×, blob PNG rendu à la page.
    renderImageHd: (scale) => scene3d.renderOffscreen(scale),
    renderCarteAccesHd: (scale) => shadingUi.avecCarteDAcces(async (periode) => ajouterLegendeAuPng(await scene3d.renderOffscreen(scale), periode)), // ACAL726, ACAL1621 — légende dans l'image
    exporterSceneGltf: () => scene3d.exporterSceneGltf(), // ACAL537
    enregistrerOrbite: (o) => enregistrerOrbite(map, o), // ACAL896 — vidéo d'orbite, hors /proposal
    ...(camera = apiCamera(map, { anneaux: () => [vertices, ...areas.filter((a) => a.id !== activeAreaId).map((a) => a.vertices)], azimut: () => facingAzimuthDeg, trace: () => drawing, volume: () => scene3d.volumeScene(), dessinee: () => sceneDessinee(map) }, !!opts.reducedMotion)), // ACAL435 + F6 ; ACAL1839 — volume
    // CAL104 — vue 2D plan : on PROJETTE la géométrie déjà posée (contour de la zone
    // active + centres de modules du plan gagnant), on ne re-pave rien. Le compte et les
    // cotes de la 2D sont donc ceux de la 3D, par construction.
    planView: (widthPx: number, heightPx: number) => {
      const ring = vertices.length >= 3 ? vertices : activeArea()?.vertices ?? [];
      if (ring.length < 3) return null;
      const plan = activeArea()?.renderPlan ?? null;
      const grid = plan?.grid ?? layoutPlan?.grid ?? null;
      const pack = plan?.pack ?? layoutPlan?.pack ?? null;
      const tilt = plan?.tiltDeg ?? layoutPlan?.tiltDeg ?? 0;
      const posed =
        grid && pack
          ? panelQuadsLngLat(
              pack.origin,
              grid.panels.slice(0, Math.max(0, Math.min(grid.panels.length, Math.round(plan?.count ?? layoutOptimalCount)))),
              grid.slopeLenM,
              grid.rowWidthM,
              tilt,
              pack.azimuthDeg,
            )
          : [];
      return { ...projectPlanView(ring, posed, { widthPx, heightPx, marginPx: 28 }), existant: Boolean(activeArea()?.existant) }; // ACAL511
    },
    // CAL103 — le panneau de calques de l'écran hôte pilote la carte par ici.
    setLayerState: (id, state) => mapDraw.setLayerState(id, state),
    // L-MAP — bascule du calque de référence géo-référencé (rp9-chip côté
    // ToitureDesign.jsx). Guardé dans la fonction elle-même contre un appel
    // avant map.on('load') (map.getLayer(...) renvoie undefined tant que
    // les layers n'existent pas encore).
    setReferenceContourVisible: (visible: boolean) => setReferenceContourVisible(visible),
    majChiffrage: (chiffrage, panneauxDevis) => { optimizer.majChiffrage(chiffrage, panneauxDevis); renderAreasPanel(); shadingUi.rafraichirOmbres(); consumption.renderConsumptionSummaryOnly(); consumption.renderConsGraph(); }, // ACAL994, R2-13 ; le Total relit le bloc ; ACAL2034 — l'ombre aussi
    // AP-F2 — « Recommencer depuis le tracé client », posée par ToitureDesign.jsx à
    // côté de la note « Calepinage automatique depuis le tracé client — à vérifier ».
    recommencerDepuisTraceClient: () => recommencerDepuisTraceClient(),
    // ACAL342 — `setHorizonProfile` / `horizonStatus` ne sont plus exposés : aucun appelant
    // côté ERP (0 usage) ; l'onglet Horizon pousse son profil par `appliquerSection('horizonProfile', …)`
    // (ACAL26), et l'atelier garde son usage interne de `shadingUi.setHorizonProfile`.
    // CALX3 — le document d'entrée du moteur de calepinage, composé de la scène
    // VIVANTE à chaque appel (`null` tant qu'aucun pan n'est tracé).
    entreeMoteur: () => entreeMoteur(),
    // CALX3 — repose les modules depuis le plan rendu par le moteur (annulable).
    appliquerPlan: (resultat: unknown) => appliquerPlan(resultat),
    // CALX3 — les huit raccourcis clavier de l'atelier, une fonction par action.
    raccourcis: raccourcisAtelier,
    // Critique L (L4) — l'écran des raccourcis DIT qu'il est monté (il prend alors Suppr) ou démonté (la carte le reprend).
    ecranDesRaccourcis: (monte: boolean) => { ecransDesRaccourcis = Math.max(0, ecransDesRaccourcis + (monte ? 1 : -1)); },
    // CALX3 — les calques réellement installés sur la carte, dans l'ordre de rendu.
    calquesDisponibles: () => calquesDisponibles(map),
    electrique: coucheElectrique, // CALX220 — pose/déplacement/retrait d'organes électriques
    // CALX132 câblage — l'empreinte OSM du bâtiment, déposée par la page hôte
    // (`ToitureDesign.jsx` lisait `fp.data.polygon` et JETAIT `fp.data.batiment`). Le
    // panneau « Bâtiment » l'affiche en PROPOSITION : rien n'est écrit sans un clic.
    setBatimentOsmPropose: (batiment) => shadingUi.setBatimentOsmPropose(batiment), // CALX132 câblage
    // CALX111 câblage — le pan ACTIF : sans lui, `Vue2DPlan` ne pouvait pas lire les
    // numéros du document (`registreAtelier.modules(panId)`) et rendait un plan MUET.
    panActifId: () => ctx.activeAreaId ?? '', // CALX111 câblage
    // CALX107 câblage — le fond que le document rouvert demande, et la pose de ce fond
    // avec le fichier que la page hôte est allée chercher. `mapDraw.setFond` existait et
    // n'avait AUCUN appelant : un dossier rouvert perdait son calque de fond.
    fondDuDocument: () => fondDuDocument(), // CALX107 câblage
    motifFondRefuse: () => motifFondRefuse(), // CALX107 câblage
    // CALX108 câblage — la ressource est MÉMORISÉE au passage : c'est la seule surface
    // qui porte l'URL servie et la taille naturelle du fichier, dont la vignette de
    // calage a besoin pour ramener un clic aux pixels du plan.
    poserFond: (fond, ressource) => {
      ressourceFondCourante = ressource ?? {}; // CALX108 câblage
      calageFondUi.rafraichir(); // CALX108 câblage
      return mapDraw.setFond(fond, ressource); // CALX107 câblage
    },
  });
}
