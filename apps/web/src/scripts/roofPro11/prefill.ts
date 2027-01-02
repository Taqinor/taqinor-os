/**
 * Pré-remplissage du diagnostic enrichi (handoff vers le formulaire de lead) +
 * l'aire géodésique du tracé. Extrait de roof-tool-pro11.ts (split modulaire
 * 2026-06-20) — comportement INCHANGÉ.
 *
 * GARDE-FOU PERMANENT : ce module ne poste AUCUN lead. Il n'écrit QUE dans les
 * champs du diagnostic existant (`lf-area`, `lf-orient`, `lf-kwc-est`, W110 :
 * `lf-name`/`lf-phone`/`lf-city` quand on les lui fournit + la ville géocodée
 * depuis `rp9-address`, et — pour le diagnostic « une page » de pro-11 — les
 * selects OBLIGATOIRES `billRange`/`roofType` pré-remplis depuis le simulateur)
 * et défile vers `#simulateur` ; toute la plomberie (seuil, consentement,
 * webhook, CAPI) reste celle du formulaire existant. Aucune requête réseau (ni
 * route lead, ni route de simulation) n'est émise ici.
 */
import { ajouterTableOmbrage, garderTableRelue, type TableOmbrage } from './tableOmbrage'; // ACAL459
import { ajouterVueCiel, garderVueCielRelue } from './vueCiel'; // ACAL460
import { DEG2RAD, WGS84_RADIUS } from './constants';
import { $ } from './dom';
import { ecrireSurfaceDuToit } from '../roofToolShared'; // lot 22 — la surface refusée n'est jamais écrite au formulaire
import { type Ctx } from './context';
import { champsFormeObstacle, type AreaRecord, type CardData, type LeadPayload, type TiltMode, type OrientMode, type AzimuthMode, type MarginMode } from './types';
import { type LngLat, geodesicAreaM2, surfaceToitRefusee } from '../../lib/roof';
import { type Obstacle } from '../../lib/obstacles';
import { BILL_RANGES } from '../../lib/billRange';
import { PANEL2_WATT } from '../../lib/estimatorBrainV2';
import { ROOF_TYPES } from '../../lib/lead';
import { emptyCurve, type Appliance, type HourlyCurve } from '../../lib/applianceConsumption'; // CALX253/CALX254
import { type Measurement, type MeasureKind, isMeasureValid } from './mesureUi';
import { deduceEdgeTypes, fusionnerAretesSaisies, type SerializedEdge, type EdgeDeductionZone } from './edges';
import { nettoyerEnvironment, type EnvironmentObject } from './environment';
import { type ShadeObstruction } from '../../lib/shadingEngine'; // ACAL27
import { garderBesoinRelu, poseAComparer, retirerPosesVues } from './besoinDuPanVu'; import { zoneLue } from './besoinRouvert'; // O106-6
import { serializeExclusionZones, deserializeExclusionZones, idPanEnDouble, type ExclusionZone, type PanAuChoix } from './zones';
import { resolveSetbacks, PERIMETER_SETBACK_M, type PerimeterSetbacks } from '../../lib/roofPro2';
import { serializeHorizonProfile, type HorizonProfile } from '../../lib/horizonEngine';
export { serializeHorizonProfile, deserializeHorizonProfileFromLayout } from '../../lib/horizonEngine'; // ACAL517 : déplacées, ré-exportées
import { lireCoucheElectrique, type CoucheElectrique, type DocumentElectrique } from './electrique3d';
import { numeroterDocument, registreAtelier } from './numerotation'; // CALX111

import { emettreBatiments, type Batiment } from './batiment'; // CALX100
// CALX110 — le catalogue de modules et le module de chaque pan (CALX82). `prefill.ts`
// reste PUR : il ne décide rien ici, il délègue à la seule fonction qui sait écrire ce
// bloc (`moduleSelect.ts`), comme il délègue déjà `electrical` à sa propre couche.
import {
  cotesDeModule,
  ecrireModulesDansDocument,
  estRefus,
  kwcDuPan,
  MODULE_PAR_DEFAUT_ATELIER,
  garderPanneauDesPans, moduleIdDuPan, panneauDuPan, wattEnregistreDuPan,
  type AffectationModules,
  type ModuleDocument,
} from './moduleSelect';

import { underlayPourDocument } from './underlay'; // CALX107
import { emettrePourDocument } from './parcelle'; // ACAL233
import { emettreSurfacesPose, lireSurfacesPose, type SurfacePose } from './poseSurfaces'; // CALX123 ; ACAL26 — relecture
import { documentPorteUnePose, sansZoneVideSurUnePose } from './documentPose'; export { documentPorteUnePose }; // Lot 66 — une seule règle, trois entrées

import {
  ecrireOptimisationDansDocument,
  semerOptimisationDepuisDocument,
} from './optimisationDocument'; // CALX114 câblage
import { emettreAlleeTechnique } from './alleeTechnique'; import { emettreChassis } from './chassisPavage'; // ACAL258 (sorti), ACAL585
import { semerFondDepuisDocument, imageCapturePourDocument } from './fondDocument'; // CALX107 câblage ; ACAL509
import { epingleDuSite, panDejaRange } from './epingleSite'; // acceptation ACAL490 — épingle gardée sur un pan actif vide
import { emettreProvenanceEpingle } from './provenanceEpingle'; import { emettreReperesChantier } from './reperesChantier'; import { emettreCoupures } from './coupuresPavage'; // ACAL193 (sorti), ACAL593, ACAL576
import { emettreMargeChoisie, emettreSensChoisi, margeEpinglee, orientationEmise, sensEpingle } from './orientationDocument'; // ACAL608, lot 21
import { emettreMargesLibres } from './freeMode'; // ACAL549
import { hasManualEdits } from '../../lib/layoutVariability'; // relecture E6 M2 — poseManuelle
import { construireConsommation } from './consommationSerialisee'; import { type ChargeAvenir } from './chargesAvenir'; // ACAL780
import { pitchSourceEmise } from './provenancePente'; import { emettrePortee } from './piedsChassis'; // ACAL252 (sorti), ACAL579

/** W110 — coordonnées client OPTIONNELLES à reporter dans le diagnostic (handoff, jamais
 *  un POST). Toutes optionnelles : un champ absent/vide n'écrase rien. */
export interface LeadContact {
  name?: string;
  phone?: string;
  city?: string;
}

export interface Prefill {
  geodesicArea: () => number;
  prefillLead: (d: CardData, contact?: LeadContact) => void;
}

// Tranche de facture mensuelle (MAD) ↔ id `BILL_RANGES`. Le simulateur saisit un
// montant LIBRE en MAD/mois ; on le range dans le bon bucket pour pré-remplir le
// select obligatoire `billRange`. Bornes alignées 1:1 sur les libellés de
// `lib/billRange.ts` (lt800 · 800-1000 · 1000-1500 · 1500-3000 · 3000-5000 ·
// 5000-10000 · gt10000). Renvoie '' si le montant n'est pas un nombre fini > 0.
export function billRangeIdForAmount(mad: number): string {
  if (!Number.isFinite(mad) || mad <= 0) return '';
  if (mad < 800) return 'lt800';
  if (mad < 1000) return '800-1000';
  if (mad < 1500) return '1000-1500';
  if (mad < 3000) return '1500-3000';
  if (mad < 5000) return '3000-5000';
  if (mad < 10000) return '5000-10000';
  return 'gt10000';
}

// Type de toit du builder (flat/pitched) ↔ option `ROOF_TYPES` du formulaire.
// Toit plat → 'toit_plat' ; toit en pente → 'villa' (le plus courant en pente).
// Les deux ids existent dans `ROOF_TYPES` (lib/lead.ts) ; repli 'autre' sinon.
export function roofTypeIdForBuilder(t: 'flat' | 'pitched'): string {
  const id = t === 'flat' ? 'toit_plat' : 'villa';
  return ROOF_TYPES.some((r) => r.id === id) ? id : 'autre';
}

export function createPrefill(ctx: Ctx): Prefill {
  function geodesicArea(): number {
    // surface tracée (m²) pour pré-remplir le champ « surface toit »
    return geodesicAreaM2(ctx.vertices);
  }

  /** W85 — Orientation `enrichment.ORIENTATIONS` déduite de la config GAGNANTE,
   *  pour que le diagnostic reçoive la VRAIE face (et non « sud » en dur). Toit
   *  plat : la famille sud ET la famille est-ouest se rapportent au sud (la liste
   *  d'orientations n'a pas d'« est-ouest »). Toit en pente : on mappe l'azimut de
   *  face réel (180→sud, 135→sud-est, 225→sud-ouest, 90→est, 270→ouest), au plus
   *  proche, avec repli « sud ». Lecture PURE de l'état `ctx` — n'écrit rien dans
   *  le formulaire, ne poste rien. */
  function leadOrientationId(): string {
    if (ctx.roofType === 'pitched') {
      const az = ((ctx.facingAzimuthDeg % 360) + 360) % 360;
      const targets: { az: number; id: string }[] = [
        { az: 180, id: 'sud' },
        { az: 135, id: 'sud-est' },
        { az: 225, id: 'sud-ouest' },
        { az: 90, id: 'est' },
        { az: 270, id: 'ouest' },
      ];
      let best = 'sud';
      let bestDiff = Infinity;
      for (const t of targets) {
        const diff = Math.abs(((az - t.az + 540) % 360) - 180);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = t.id;
        }
      }
      return best;
    }
    // Toit plat : la famille sud ET la famille est-ouest se rapportent au sud.
    return 'sud';
  }

  function prefillLead(d: CardData, contact?: LeadContact) {
    // Pré-remplit le diagnostic enrichi — RÉUTILISE le même formulaire et toute sa
    // plomberie (seuil 1 000 MAD, consentement, webhook, CAPI) : on n'écrit que
    // dans ses champs, on ne poste AUCUN lead ici.
    const area = $<HTMLInputElement>('lf-area');
    const orient = $<HTMLSelectElement>('lf-orient');
    const kwc = $<HTMLInputElement>('lf-kwc-est');
    if (area) {
      // Correction « cos de la pente » : sur un toit incliné, le tracé satellite est la
      // projection HORIZONTALE — il paraît plus petit. La VRAIE surface de toiture =
      // projetée / cos(pente). Toit plat : inchangé (aucune correction). Garde-fou : si
      // cos(pente) ≤ 0 ou non fini (pente aberrante), on retombe sur la projetée.
      const projected = geodesicArea();
      let surface = projected;
      if (ctx.roofType === 'pitched') {
        const cosPitch = Math.cos(ctx.pitchDeg * DEG2RAD);
        if (Number.isFinite(cosPitch) && cosPitch > 0) surface = projected / cosPitch;
      }
      // Lot 22 (reprise c62ee427c) — LA décision de l'écran (`surfaceToitRefusee`) : une surface refusée n'est pas
      // écrite (le formulaire l'enverrait au lead) ; le champ reste vide et dit pourquoi. Lot 22 (reprise chaleur3) — le
      // refus juge la surface ÉCRITE (inclinée), par la borne du serveur ; l'aire tracée ne choisit que l'explication.
      ecrireSurfaceDuToit(area, surface, projected);
    }
    if (orient) orient.value = leadOrientationId(); // W85 : face réelle de la config gagnante
    if (kwc) kwc.value = String(Math.round(d.kwc * 100) / 100);

    // W110 — flux en une page : reporte Nom / Téléphone / Ville quand fournis, et — à défaut
    // de ville saisie — la VILLE GÉOCODÉE depuis #rp9-address (handoff, jamais un POST). On
    // n'écrase un champ que si on a une vraie valeur (champ vide → on n'efface rien).
    const name = $<HTMLInputElement>('lf-name');
    const phone = $<HTMLInputElement>('lf-phone');
    const city = $<HTMLInputElement>('lf-city');
    const trimmedName = contact?.name?.trim();
    const trimmedPhone = contact?.phone?.trim();
    const trimmedCity = contact?.city?.trim();
    const geocodedAddress = ($<HTMLInputElement>('rp9-address')?.value ?? '').trim();
    if (name && trimmedName) name.value = trimmedName;
    if (phone && trimmedPhone) phone.value = trimmedPhone;
    const cityValue = trimmedCity || geocodedAddress;
    if (city && cityValue && !city.value.trim()) city.value = cityValue;

    // Diagnostic « une page » (pro-11) : le visiteur ne tape que Nom/Téléphone/Adresse.
    // On pré-remplit les selects OBLIGATOIRES (billRange, roofType) depuis le simulateur,
    // pour que la soumission passe sans saisie supplémentaire. On n'écrit que des valeurs
    // sûres (id connu) — sinon le visiteur complète lui-même.
    const billSelect = $<HTMLSelectElement>('lf-bill');
    const billInput = document.getElementById('rp9-bill') as HTMLInputElement | null;
    if (billSelect && billInput) {
      const mad = Number(String(billInput.value).replace(/\s/g, '').replace(',', '.'));
      const id = billRangeIdForAmount(mad);
      if (id && BILL_RANGES.some((r) => r.id === id)) billSelect.value = id;
    }
    const roofSelect = $<HTMLSelectElement>('lf-roof');
    if (roofSelect) roofSelect.value = roofTypeIdForBuilder(ctx.roofType);

    const details = (area?.closest('details') as HTMLDetailsElement | null) ?? null;
    if (details) details.open = true;
    document.getElementById('simulateur')?.scrollIntoView({ behavior: ctx.opts.reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  return { geodesicArea, prefillLead };
}

// ═══════════ W113 — SÉRIALISATION / HYDRATATION DU LAYOUT (linchpin) ═══════════
// Le layout sérialisé est un JSON PUR et stable : la liste des zones (géométrie +
// dimensionnement par zone) + un repère léger (pin/outline) au niveau racine, pour
// que la capture client (pin seul) et l'étude Meriem (contour complet) parlent le
// MÊME format. Les champs DÉRIVÉS (résultat optimiseur, plan de rendu 3D, caches
// PVGIS) sont VOLONTAIREMENT exclus : ils sont recalculés au boot par l'optimiseur,
// jamais persistés. serializeLayout → deserializeLayout est une IDENTITÉ pour ces
// champs (garde de test).

/** WJ24 — géométrie PLEINE par pan (plane) d'une zone, pour que le devis/PDF ERP reflète
 *  le VRAI design multi-plan. Champ ADDITIF (optionnel) : n'existe que si la zone a un plan
 *  de rendu (renderPlan) ; jamais retiré ni renommé (le backend lit les champs existants). */
export interface SerializedZoneGeometry {
  /** Azimut de FACE du pan (°, 0=N, 90=E, 180=S, 270=O). */
  azimuthDeg: number;
  /** Inclinaison du pan (°). */
  tiltDeg: number;
  /** Famille de config (south / eastwest). */
  family: 'south' | 'eastwest';
  /** Pose affleurante (toit en pente) ? */
  flush: boolean;
  /** Puissance crête totale POSÉE (kWc) du plan. */
  kwc: number;
  /** Nombre de panneaux POSÉS. */
  count: number;
  /** Origine ENU (lng/lat) du repère des centres de panneaux. */
  origin: LngLat;
  /** Centres ENU (m) + face de CHAQUE panneau posé (repère `origin`).
   *  CALX113 — `angleDeg` (OPTIONNEL, placement LIBRE seulement) : l'orientation PROPRE
   *  du panneau, celle qu'une rotation ou une symétrie (`symetriserSelection`) lui a
   *  donnée. Absente = panneau aligné sur l'axe de rangée, exactement comme avant : un
   *  document sans rotation ressort octet pour octet identique. Sans cette clé, une
   *  symétrie appliquée était perdue au rechargement (les centres revenaient, pas
   *  l'orientation). */
  panels: Array<{ cx: number; cy: number; face?: 'E' | 'W'; angleDeg?: number; orient?: 'portrait' | 'landscape' }>;
  panelOrientation?: 'portrait' | 'landscape' | 'mixed';
  /**
   * PV30 — MODE de placement de ces panneaux. ADDITIF et OMIS par défaut : un pan calepiné
   * sur les emplacements validés sérialise exactement comme avant (octet pour octet), et
   * tout lecteur existant continue de ne lire que `panels`. `'free'` signale un PLACEMENT
   * LIBRE — les centres sont alors des positions choisies à la main, à recharger VERBATIM
   * (les re-snapper sur la lattice détruirait le gain de place qu'ils enregistrent).
   */
  mode?: 'free';
  /**
   * Relecture E6 M2 — la pose a-t-elle été AJUSTÉE À LA MAIN (`hasManualEdits` : panneau ajouté,
   * retiré ou déplacé, ou placement libre) ? Écrite à chaque export d'une géométrie pavée ; une
   * géométrie relue VERBATIM (pan non actif, document d'avant) garde ce qu'elle portait. Le
   * backend (`pose_pour_moteur.pose_servie`) la lit : un toit trop petit pour la cible, rempli
   * automatiquement, n'est plus pris pour une pose ajustée.
   */
  poseManuelle?: boolean;
  /**
   * CAL248 — ACCÈS SOLAIRE PAR MODULE, persisté avec le document. `pointSolarAccess` /
   * `cellsSolarAccess` vivaient côté client et ne sortaient jamais de l'écran : aucune
   * tâche backend ne pouvait les consommer. Champ ADDITIF et OPTIONNEL — absent =
   * comportement d'aujourd'hui, JAMAIS une valeur par défaut (un module sans accès
   * solaire calculé n'est pas un module à 100 %). Forme figée par le schéma v2
   * (`roof_layout_v2.schema.json`, `$defs/solarAccess`).
   */
  solarAccess?: SerializedSolarAccess;
  /** ACAL459 — table d'ombrage direct par direction du soleil (`calepinage_table_ombrage.json`). */
  shadeTable?: TableOmbrage;
  /**
   * CALX82/CALX110 — le module physique posé sur CE pan, désigné par son `id` dans le
   * catalogue `modules[]` de la racine. OPTIONNEL et additif : absent = le module par
   * défaut de l'atelier, comportement d'aujourd'hui byte pour byte. Quand il est présent,
   * `kwc` ci-dessus vaut `count × pmaxWc / 1000` de CE module — jamais la constante
   * globale, qui rendrait deux modèles identiques. Un `moduleId` absent de `modules[]`
   * est REFUSÉ par la porte d'import en nommant le champ (`services/io_layout.py`).
   */
  moduleId?: string;
  /** ACAL1401/ACAL1415 — `true` = `moduleId` a été CHOISI ; absent = module de départ, à confirmer. */
  moduleChoisi?: boolean;
}

/**
 * CAL248 — accès solaire par module tel qu'il voyage DANS le document. Forme exactement
 * celle du contrat v2 (`$defs/solarAccess`) : `values` aligné sur `panels`, la méthode
 * nommée, les hypothèses en objet libre, et la DATE de calcul (sans elle on ne sait pas
 * si ces valeurs précèdent la dernière édition du toit).
 */
export interface SerializedSolarAccess {
  /** Un facteur (0–1) par module, MÊME ORDRE et MÊME LONGUEUR que `panels`. `null` =
   *  module non calculé — jamais 1, qui se lirait « aucun ombrage mesuré ». */
  values: Array<number | null>;
  /** ACAL138 — méthode NOMMÉE (objet {horizon, rangees, resolution, description}). */
  method: Record<string, unknown>;
  assumptions: Record<string, unknown>;
  /** ISO 8601. */
  computedAt: string;
  /** ACAL721/731 — accès par BANDE (sous-chaîne) de chaque module, aval → amont ; `null` = module sans bandes. Additif. */
  bandes?: Array<number[] | null>;
}

/**
 * CAL248 — normalise un accès solaire avant écriture. Il n'est écrit QUE s'il est
 * exploitable : autant de valeurs que de modules posés (sinon les valeurs seraient
 * décalées d'un module à l'autre au rechargement), méthode non vide, date lisible.
 * Toute valeur hors [0;1] ou non finie devient `null` — non calculée, jamais corrigée
 * en silence. Renvoie `null` si rien n'est écrivable.
 */
export function serializeSolarAccess(
  raw: SerializedSolarAccess | null | undefined,
  panelCount: number,
): SerializedSolarAccess | null {
  if (!raw || !Array.isArray(raw.values) || raw.values.length !== panelCount || panelCount <= 0) return null;
  // ACAL138 — la méthode est un OBJET (contrat ACAL2) : une phrase libre n'est plus écrite.
  if (!raw.method || typeof raw.method !== 'object' || Array.isArray(raw.method)) return null;
  const values = raw.values.map((v) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null,
  );
  if (values.every((v) => v === null)) return null; // rien de calculé : on n'écrit rien
  // ACAL138 — la date est celle du CALCUL, fournie par l'appelant ; jamais refaite ici
  // (sinon deux sérialisations de suite différaient). Absente ⇒ rien n'est écrit.
  if (typeof raw.computedAt !== 'string' || !raw.computedAt) return null;
  const computedAt = raw.computedAt;
  const assumptions =
    raw.assumptions && typeof raw.assumptions === 'object' && !Array.isArray(raw.assumptions)
      ? { ...raw.assumptions }
      : {};
  // ACAL721 — liste de bandes alignée sur `values` (2 valeurs de [0;1] ou plus par module), sinon omise
  const bandes = Array.isArray(raw.bandes) && raw.bandes.length === panelCount
    ? raw.bandes.map((b) => (Array.isArray(b) && b.length >= 2 && b.every((v) => typeof v === 'number' && v >= 0 && v <= 1) ? b : null)) : null;
  return { values, method: { ...raw.method }, assumptions, computedAt, ...(bandes?.some(Boolean) ? { bandes } : {}) };
}

/** Lot 69 (ombrage-perime) — une géométrie réémise VERBATIM (pan non actif, pan actif pas re-pavé, ACAL28) ne garde sa
 *  table d'accès que si elle compte une valeur par panneau POSÉ (`panels`) : une table d'une autre pose (12 panneaux,
 *  2 valeurs) n'est jamais réécrite, le pan part sans table (« ombrage à calculer », dit par le serveur). Des bandes
 *  décalées tombent seules. Le document ne porte aucune signature de pose : à longueur égale, rien ne se voit ici. */
function garderAccesAligne(g: SerializedZoneGeometry): void {
  const acces = g.solarAccess as { values?: unknown; bandes?: unknown } | undefined;
  // Sans `panels` (document ancien), la table est gardée telle quelle — la même règle que le serveur.
  if (!acces || !Array.isArray(g.panels)) return;
  const n = g.panels.length;
  if (!Array.isArray(acces.values) || acces.values.length !== n) {
    delete g.solarAccess;
    return;
  }
  if (Array.isArray(acces.bandes) && acces.bandes.length !== n) delete acces.bandes;
}

/** CAL248 — relit l'accès solaire d'une géométrie de zone sérialisée. Absent, mal formé
 *  ou décalé ⇒ `null` : un document sans accès solaire se relit SANS erreur, et aucune
 *  valeur n'est reconstituée. */
export function deserializeSolarAccess(geometry: unknown, panelCount: number): SerializedSolarAccess | null {
  const raw = (geometry as { solarAccess?: SerializedSolarAccess } | null | undefined)?.solarAccess;
  // ACAL138 — un document ancien porte une PHRASE : tolérée en lecture (contrat ACAL2),
  // normalisée en objet sans rien inventer de plus que sa description.
  const methode = (raw as { method?: unknown } | null | undefined)?.method;
  if (raw && typeof methode === 'string' && methode.trim()) {
    return serializeSolarAccess({ ...raw, method: { description: methode } }, panelCount);
  }
  return serializeSolarAccess(raw, panelCount);
}

/** Une zone sérialisée (sous-ensemble plat et JSON-sûr d'AreaRecord). */
export interface SerializedZone {
  id: string;
  label: string;
  /** Contour lng/lat [[lng,lat],…]. */
  vertices: LngLat[];
  /** Obstacles (zones d'exclusion) — objets plats {id,centerLng,centerLat,lengthM,widthM}.
   *  PV61 — `type` (optionnel) porte le dégagement de l'obstacle ; absent = comportement
   *  historique (dégagement uniforme). Jamais émis pour un obstacle sans type. CAL66 —
   *  `heightM` (optionnel, SAISI) : absent = obstacle plan, aucune ombre. CAL72 —
   *  `provenance` (optionnel) : absent = comportement historique (aucun blocage). */
  obstacles: Obstacle[];
  /** F2 — OPTIONNELS : `serializeLayout` les écrit toujours, mais une zone posée
   *  par le SERVEUR depuis le tracé du client les OMET délibérément (personne n'a
   *  mesuré ce toit, et un champ écrit ici descend jusqu'à l'annexe « paramètres du
   *  site » de la proposition client). Les DEUX lecteurs — `deserializeLayout` (ERP)
   *  et `buildViewerFullPlan` (visionneuse publique) — appliquent alors les MÊMES
   *  valeurs de zone vierge que `newAreaRecord()`. */
  roofType?: 'flat' | 'pitched';
  pitchDeg?: number;
  /** ACAL252 — provenance de la pente du pan (mode + ses champs) ; additive, round-trip verbatim. */
  pitchSource?: Record<string, unknown>;
  facingAzimuthDeg?: number;
  facingManual: boolean;
  verrouille?: boolean; existant?: boolean; anneeMiseEnService?: number; coupuresPavage?: AreaRecord['coupuresPavage']; porteeEntrePieds?: AreaRecord['porteeEntrePieds']; chassis?: AreaRecord['chassis']; orientationChoisie?: AreaRecord['orientationChoisie']; margeChoisie?: AreaRecord['margeChoisie']; fermeSousTable?: boolean; contourOuvert?: true; // lot 52 (b4) // lot 21 (R1) // ACAL585 // ACAL520 cadenas ; ACAL510 pan existant ; ACAL576 ; ACAL579 — émis seulement quand ils sont posés
  neededPanels?: number; // ACAL2167 — absent sur un pan automatique : recalculé à chaque ouverture, jamais stocké
  neededAuto: boolean;
  /** WJ24 — géométrie pleine par pan (optionnel, additif). Présent seulement si un plan
   *  de rendu existe pour la zone. Le round-trip deserializeLayout l'ignore (dérivé,
   *  recalculé au boot) — il sert uniquement à l'export ERP (devis/PDF multi-plan). */
  geometry?: SerializedZoneGeometry;
  /** CAL59 — bâtiment auquel ce pan appartient. Optionnel et additif : absent = bâtiment
   *  unique, comportement historique. */
  buildingId?: string;
  /** CAL57 — type d'arête par segment de contour (déduit, corrigible à la main). Optionnel
   *  et additif : absent = aucune arête typée, comportement historique. */
  edges?: SerializedEdge[];
  /** ACAL355 — production du pan (kWh/an) écrite par l'atelier ; jamais `count`/`kwc` ici. */
  result?: { annualKwh: number };
}

// ═══════════ PV13 — SÉRIALISATION v2 (additive, jamais destructive) ═══════════
// La v2 AJOUTE au JSON de quoi le lire SANS rejouer l'optimiseur : le résultat global
// (panneaux/kWc/kWh/économies), le scénario commercial, la puissance panneau, la
// batterie et l'origine (devis ou lead). TOUS les champs v1 restent présents, au même
// endroit, avec la même valeur — un lecteur v1 continue de fonctionner tel quel, et
// `deserializeLayout` IGNORE purement et simplement les ajouts (champs dérivés).

/** Scénario commercial associé au design. */
export type LayoutScenario = 'reseau' | 'avec_batterie' | 'hybride';

/** Batterie retenue (forme minimale, tout optionnel). `null` = aucune batterie. */
export interface SerializedBattery {
  /** Capacité utile (kWh). */
  kwh?: number;
  /** Nombre de modules. */
  count?: number;
  /** Modèle/référence, tel qu'affiché. */
  model?: string;
}

/** Résultat GLOBAL du design, cohérent avec les géométries de zone exportées. */
export interface SerializedResult {
  /** Somme des panneaux POSÉS des géométries exportées. */
  panels: number;
  /** Somme des kWc des géométries exportées. */
  kwc: number;
  /** Production annuelle (kWh) — somme des résultats de zone déjà calculés à l'écran. */
  annualKwh: number;
  /** Économies annuelles (MAD) telles qu'AFFICHÉES, ou null si l'appelant ne les fournit pas. */
  savings: number | null;
}

/** Métadonnées passées par la page (jamais devinées ici). */
export interface SerializeMeta {
  scenario?: LayoutScenario;
  /** Puissance unitaire du panneau (W). Défaut : le panneau du moteur (720 W). */
  panelWatt?: number;
  battery?: SerializedBattery | null;
  /** D'où vient ce design : un devis existant, ou un lead. */
  source?: 'devis' | 'lead';
  devisId?: string | number | null;
  /** Économies annuelles (MAD) affichées. Ni recalculées ni inventées ici. */
  savingsMad?: number | null;
  /**
   * CAL248 — accès solaire par module, PAR ZONE (clé = id de zone). Fourni par
   * l'appelant (l'atelier le tient via `shadingUi.solarAccess()`) : `prefill.ts` reste
   * pur et ne calcule aucun ombrage. Une zone absente de cette table sort simplement
   * SANS accès solaire — jamais avec des valeurs par défaut.
   */
  solarAccessByZone?: Record<string, SerializedSolarAccess | null | undefined>;
  /** ACAL459 — table d'ombrage par direction, PAR ZONE, et la signature courante des sources d'ombrage. */
  shadeTableByZone?: Record<string, TableOmbrage | null | undefined>;
  signatureOmbrage?: string;
  /** Lot 65 — la signature des sources d'ombrage PAR PAN : un pan non actif garde sa table relue tant que SES sources n'ont pas bougé. */
  signatureOmbrageParZone?: Record<string, string>;
  /** CAL76 — les quatre retraits de rive RÉGLÉS dans l'atelier (PV63 + le joint CAL76),
   *  à écrire à la racine du document. Fourni par l'appelant (l'outil les tient dans
   *  `setbacks`, cf. roof-tool-pro11.ts) : `prefill.ts` reste pur et n'invente rien. */
  setbacksM?: PerimeterSetbacks;
  /** CAL93 — le profil d'horizon lointain RÉELLEMENT en vigueur (`ctx.horizonProfile`,
   *  tenu par `shadingUi.ts`). Fourni par l'appelant, comme `setbacksM` ci-dessus. */
  horizonProfile?: HorizonProfile;
  /**
   * CALX22x câblage — la couche électrique de l'atelier (CALX219-221/223,
   * `electrique3d.ts`), si l'appelant en tient une (`onApiReady`'s `electrique`).
   * Fournie par l'appelant, comme `setbacksM`/`horizonProfile` ci-dessus :
   * `prefill.ts` reste pur et ne recalcule ni ne recopie jamais la logique
   * d'écriture — elle reste ENTIÈREMENT déléguée à `couche.ecrireDansDocument`,
   * la seule source de vérité pour la forme de `electrical`. Absente ⇒ comportement
   * historique, aucune clé `electrical` dans le document sérialisé.
   */
  coucheElectrique?: Pick<CoucheElectrique, 'ecrireDansDocument'> | null;
  /**
   * CALX110 — le CATALOGUE de modules de la société + le module choisi pour chaque pan,
   * tels que l'atelier les tient (`moduleSelect.ts`). Fournis par l'appelant, comme
   * `setbacksM`/`horizonProfile` ci-dessus : `prefill.ts` ne lit aucun catalogue et n'en
   * choisit aucun. Absents ⇒ comportement historique, aucune clé `modules` ni `moduleId`
   * dans le document sérialisé, `panelWatt` et `result.kwc` inchangés.
   */
  modules?: AffectationModules | null;
  /** Numérotation stable (suite ACAL1720) — `true` pour la SEULE sérialisation qui est enregistrée : elle engage
   *  les numéros des modules. Absente (sondage, capture, lecture) : numéros provisoires, rien n'est engagé. */
  engagerNumeros?: boolean;
}

// ═══════════ PV71 — MATRICE D'OMBRAGE 12 × 24 (sérialisation) ═══════════
// `ctx.shadeFactors` est une matrice 12 mois × 24 heures de facteurs de dérate (0–1,
// 1 = aucun ombrage), calculée par le tracé d'ombres (shadingUi → hourlyShadeFactors).
// Elle vit sur le ctx GLOBALEMENT (pas par zone) — le layout la porte donc à la RACINE.
// Sans elle, rouvrir un dossier perdait tout le travail d'ombrage voisin et la production
// remontait artificiellement.

/** Mois et heures de la matrice — la taille est FIXE, donc la charge utile est bornée. */
export const SHADING_MONTHS = 12;
export const SHADING_HOURS = 24;
/** Décimales conservées par facteur : 3 → ±0,1 % de dérate, ~6 caractères par valeur. */
const SHADING_DECIMALS = 3;

/**
 * PV71 — normalise une matrice d'ombrage pour la sérialisation : exactement 12 × 24
 * facteurs, chacun borné à [0, 1] et arrondi à 3 décimales (taille bornée, ~1,5 ko).
 * Toute matrice de mauvaise forme (mois manquant, heure en trop, valeur non finie) est
 * REFUSÉE en bloc → `null` : mieux vaut aucune ombre qu'une matrice à moitié fausse.
 */
export function serializeShading(factors: readonly (readonly number[])[] | null | undefined): number[][] | null {
  if (!Array.isArray(factors) || factors.length !== SHADING_MONTHS) return null;
  const out: number[][] = [];
  const round = 10 ** SHADING_DECIMALS;
  for (const row of factors) {
    if (!Array.isArray(row) || row.length !== SHADING_HOURS) return null;
    const clean: number[] = [];
    for (const v of row) {
      if (typeof v !== 'number' || !Number.isFinite(v)) return null;
      clean.push(Math.round(Math.max(0, Math.min(1, v)) * round) / round);
    }
    out.push(clean);
  }
  return out;
}

/**
 * PV71 — relit une matrice d'ombrage sérialisée. Mêmes garde-fous que l'écriture (forme
 * exacte, valeurs bornées) : un JSON douteux rend `null` et l'outil repart sans ombrage
 * plutôt qu'avec un dérate inventé. Renvoie une matrice NEUVE (aucun alias sur le JSON).
 */
export function deserializeShading(json: unknown): number[][] | null {
  const raw = (json as { shading12x24?: unknown } | null | undefined)?.shading12x24 ?? json;
  return serializeShading(raw as readonly (readonly number[])[] | null | undefined);
}

// ═══════════ ACAL27 — OMBRES TRACÉES (sérialisation, contrat `$defs/shadeObstruction`) ═══════════
// Une ombre tracée (WJ19) est un PIED (`base`) et un BOUT d'ombre (`tip`) ; la hauteur en
// est DÉDUITE et la demi-largeur supposée. Le contrat (ACAL2) décrit une obstruction par
// `centre` + `rayonM` (ou un `contour`) et `hauteurM` : le pied est le centre, la
// demi-largeur le rayon, et le bout voyage sous `bout` (clé additive, le contrat admet
// des propriétés supplémentaires) — sans lui la hauteur ne se redéduirait pas. Une entrée
// que l'atelier ne sait pas recalculer (un `contour`, un arbre posé par `centre` seul) est
// transmise TELLE QUELLE : jamais complétée, jamais jetée.

/** Genre écrit pour une ombre tracée dans l'atelier. */
export const GENRE_OMBRE_TRACEE = 'ombre_tracee';

function coupleFini(v: unknown): v is [number, number] {
  return Array.isArray(v) && v.length >= 2 && Number.isFinite(v[0]) && Number.isFinite(v[1]);
}

/** ACAL27 — écrit `shadeObstructions[]` : les ombres tracées de la session puis les entrées
 *  relues que l'atelier ne sait pas recalculer (verbatim). Rien ⇒ aucune clé. */
export function serializeShadeObstructions(
  list: readonly ShadeObstruction[] | null | undefined,
  nonLues?: readonly Record<string, unknown>[] | null,
): { shadeObstructions?: Array<Record<string, unknown>> } {
  const out: Array<Record<string, unknown>> = [];
  for (const o of list ?? []) {
    if (!o || typeof o.id !== 'string' || !o.id || !coupleFini(o.base) || !coupleFini(o.tip)) continue;
    out.push({
      id: o.id,
      kind: GENRE_OMBRE_TRACEE,
      centre: [o.base[0], o.base[1]],
      bout: [o.tip[0], o.tip[1]],
      ...(Number.isFinite(o.halfWidthM) && o.halfWidthM > 0 ? { rayonM: o.halfWidthM } : {}),
      ...(Number.isFinite(o.heightM) && o.heightM >= 0 ? { hauteurM: o.heightM } : {}),
      source: 'ombre_tracee',
    });
  }
  for (const e of nonLues ?? []) if (e && typeof e === 'object') out.push(JSON.parse(JSON.stringify(e)));
  return out.length ? { shadeObstructions: out } : {};
}

/** ACAL27 — relit `shadeObstructions[]` : `lues` = les ombres tracées que le moteur
 *  d'ombrage sait recalculer ; `nonLues` = le reste, recopié tel quel pour être réémis. */
export function deserializeShadeObstructions(json: unknown): {
  lues: ShadeObstruction[];
  nonLues: Array<Record<string, unknown>>;
} {
  const brut = (json as { shadeObstructions?: unknown } | null | undefined)?.shadeObstructions;
  const lues: ShadeObstruction[] = [];
  const nonLues: Array<Record<string, unknown>> = [];
  if (!Array.isArray(brut)) return { lues, nonLues };
  for (const e of brut) {
    if (!e || typeof e !== 'object') continue;
    const o = e as Record<string, unknown>;
    const id = typeof o.id === 'string' ? o.id : '';
    if (
      id && o.kind === GENRE_OMBRE_TRACEE && coupleFini(o.centre) && coupleFini(o.bout)
      && typeof o.hauteurM === 'number' && Number.isFinite(o.hauteurM)
      && typeof o.rayonM === 'number' && Number.isFinite(o.rayonM) && o.rayonM > 0
    ) {
      lues.push({
        id,
        base: [o.centre[0], o.centre[1]] as LngLat,
        tip: [o.bout[0], o.bout[1]] as LngLat,
        heightM: o.hauteurM,
        halfWidthM: o.rayonM,
      });
    } else {
      nonLues.push(JSON.parse(JSON.stringify(o)));
    }
  }
  return { lues, nonLues };
}

// ═══════════ ACAL29 — CHOIX DE CONCEPTION ÉPINGLÉS (contrat `$defs/choixConception`) ═══════════
// `sel`/`pinned` de l'atelier ne quittaient jamais la mémoire : rouvrir un toit plat épinglé
// à 10° le repavait à l'inclinaison recommandée (live ATL-07 : 35°, est-ouest, 30 panneaux,
// une version créée). Chaque axe s'écrit avec sa valeur ÉPINGLÉE, sinon 'reco' ('auto' pour
// la pose, comme la puce de l'atelier) ; `epingles` liste les axes réellement épinglés.
// Correspondances : azimut plein sud = 180, aligné toit = l'azimut aligné RÉEL du toit (un
// nombre ≠ 180 se relit « aligné », l'angle est recalculé du toit) ; marge gardée = le
// retrait de rive de design (PERIMETER_SETBACK_M), pleine rive = 0.

/** Ordre fixe des axes (celui du contrat et des puces). */
const AXES_CHOIX = ['family', 'tilt', 'orient', 'azimuth', 'margin'] as const;
type AxeChoix = (typeof AXES_CHOIX)[number];

/** ACAL29 — ce que la relecture rend : la sélection des axes épinglés, la liste des
 *  épingles, et le bloc brut (ses clés inconnues sont retransmises telles quelles). */
export interface ChoixConceptionLu {
  sel: { family?: 'south' | 'eastwest'; tilt?: TiltMode; orient?: OrientMode; azimuth?: AzimuthMode; margin?: MarginMode };
  epingles: AxeChoix[];
  brut: Record<string, unknown>;
}

/** ACAL29 — écrit `choixConception` depuis `ctx.sel`/`ctx.pinned`. Aucun axe épinglé ⇒
 *  aucune clé (document identique). */
export function serializeChoixConception(ctx: Ctx): { choixConception?: Record<string, unknown> } {
  const pinned = ctx.pinned;
  const sel = ctx.sel;
  if (!pinned || !sel || pinned.size === 0) return {};
  const epingles = AXES_CHOIX.filter((a) => pinned.has(a));
  const alignedDeg = ctx.rec?.roofAlignedAzimuthDeg;
  const choix: Record<string, unknown> = {
    family: pinned.has('family') ? sel.family : 'reco',
    tilt: pinned.has('tilt') && typeof sel.tilt === 'number' ? sel.tilt : 'reco',
    orient: pinned.has('orient') ? sel.orient : 'auto',
    azimuth: pinned.has('azimuth')
      ? sel.azimuth === 'aligned'
        ? typeof alignedDeg === 'number' && Number.isFinite(alignedDeg) ? alignedDeg : 'auto'
        : 180
      : 'reco',
    margin: pinned.has('margin') ? (sel.margin === 'remove' ? 0 : PERIMETER_SETBACK_M) : 'reco',
    epingles,
  };
  // Clés inconnues du bloc relu (le contrat admet des propriétés additionnelles).
  const relu = ctx.choixConceptionRelu;
  const extras = relu
    ? Object.fromEntries(Object.entries(relu).filter(([k]) => !(AXES_CHOIX as readonly string[]).includes(k) && k !== 'epingles'))
    : {};
  return { choixConception: { ...choix, ...extras } };
}

/** ACAL29 — relit `choixConception`. Absent, illisible ou sans aucune épingle ⇒ null. */
export function lireChoixConception(json: unknown): ChoixConceptionLu | null {
  const brut = (json as { choixConception?: unknown } | null | undefined)?.choixConception;
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const c = brut as Record<string, unknown>;
  const epingles = Array.isArray(c.epingles)
    ? AXES_CHOIX.filter((a) => (c.epingles as unknown[]).includes(a))
    : [];
  if (!epingles.length) return null;
  const sel: ChoixConceptionLu['sel'] = {};
  if (epingles.includes('family') && (c.family === 'south' || c.family === 'eastwest')) sel.family = c.family;
  if (epingles.includes('tilt') && typeof c.tilt === 'number' && Number.isFinite(c.tilt)) sel.tilt = c.tilt;
  if (epingles.includes('orient') && (c.orient === 'portrait' || c.orient === 'landscape' || c.orient === 'mixed')) {
    sel.orient = c.orient;
  }
  if (epingles.includes('azimuth') && typeof c.azimuth === 'number' && Number.isFinite(c.azimuth)) {
    sel.azimuth = c.azimuth === 180 ? 'south' : 'aligned';
  }
  if (epingles.includes('margin') && typeof c.margin === 'number' && Number.isFinite(c.margin)) {
    sel.margin = c.margin === 0 ? 'remove' : 'keep';
  }
  // Une épingle sans valeur exploitable n'est pas reposée (jamais une valeur devinée).
  const reposables = epingles.filter((a) => sel[a] !== undefined);
  if (!reposables.length) return null;
  return { sel, epingles: reposables, brut: JSON.parse(JSON.stringify(c)) };
}

// ═══════════ CAL102 — MESURES (sérialisation) ═══════════
// Mêmes garanties que `shading12x24` : un tableau de MAUVAISE forme est REFUSÉ EN BLOC
// (mieux vaut aucune mesure au rechargement qu'une mesure à moitié fausse) — mais ici
// chaque ENTRÉE est validée INDIVIDUELLEMENT (`isMeasureValid`), les entrées valides d'un
// tableau par ailleurs correct sont donc conservées ; seule une entrée invalide (genre
// inconnu, points manquants) est ÉCARTÉE, jamais silencieusement corrigée.
const MEASURE_KINDS: readonly MeasureKind[] = ['distance', 'area', 'angle'];

/** Normalise la liste de mesures pour la sérialisation : chaque mesure doit porter un id
 *  non vide, un genre reconnu et des points géométriquement valides pour ce genre. */
export function serializeMeasurements(list: readonly Measurement[] | null | undefined): Measurement[] {
  if (!Array.isArray(list)) return [];
  const out: Measurement[] = [];
  // `Array.isArray` rétrécit un tableau en lecture seule vers `any[]` : on redonne le type déclaré à l'élément.
  for (const m of list as readonly Measurement[]) {
    if (!m || typeof m.id !== 'string' || !m.id) continue;
    if (!MEASURE_KINDS.includes(m.kind)) continue;
    if (!Array.isArray(m.points) || !isMeasureValid(m)) continue;
    const points = m.points.filter(
      (p): p is LngLat => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]),
    );
    if (points.length !== m.points.length || !isMeasureValid({ kind: m.kind, points })) continue;
    out.push({ id: m.id, kind: m.kind, points: points.map((p) => [p[0], p[1]] as LngLat), ...(m.label ? { label: m.label } : {}) });
  }
  return out;
}

/** Relit une liste de mesures sérialisée — mêmes garde-fous que l'écriture. Accepte soit
 *  le layout complet (lit `.measurements`), soit déjà le tableau brut. */
export function deserializeMeasurements(json: unknown): Measurement[] {
  const raw = (json as { measurements?: unknown } | null | undefined)?.measurements ?? json;
  return serializeMeasurements(raw as readonly Measurement[] | null | undefined);
}

// ═══════════ CAL67 — ENVIRONNEMENT (arbres/bâtiments voisins, sérialisation) ═══════════
// Même garantie que `measurements` : une entrée géométriquement invalide (id vide, genre
// inconnu) est ÉCARTÉE individuellement — jamais silencieusement corrigée ni inventée.
/** Normalise la liste d'objets d'environnement pour la sérialisation (ACAL500 : la copie vit dans `environment.ts`). */
export function serializeEnvironment(list: readonly EnvironmentObject[] | null | undefined): EnvironmentObject[] {
  return Array.isArray(list) ? list.map(nettoyerEnvironment).filter((o): o is EnvironmentObject => o != null) : [];
}

/** Relit une liste d'environnement sérialisée — mêmes garde-fous que l'écriture. Accepte
 *  soit le layout complet (lit `.environment`), soit déjà le tableau brut. */
export function deserializeEnvironment(json: unknown): EnvironmentObject[] {
  const raw = (json as { environment?: unknown } | null | undefined)?.environment ?? json;
  return serializeEnvironment(raw as readonly EnvironmentObject[] | null | undefined);
}

// ═══════════ CALX251/CALX253 — CONSOMMATION (« Affiner ma consommation », sérialisation) ═══
// Contrat `$defs/consumption` de `roof_layout_v2.schema.json` (CALX251). `methode` est
// DÉDUITE de ce que l'utilisateur a réellement fait, jamais choisie par défaut ni saisie à
// part : `ctx.consHandEdited` ⇒ `courbe` (la courbe a été éditée à la main dans l'atelier,
// elle prime sur tout le reste) ; sinon des appareils présents ⇒ `appareils` ; sinon
// `facture` (seul un socle mensuel a été saisi, `ctx.consDailyTarget`). Le bloc est OMIS EN
// BLOC — jamais une courbe plate inventée (D-CALX 7) — quand RIEN de ce qui précède n'est
// vrai ET que la modulation saisonnière W95 (`ctx.consSeasonal`) n'a pas été activée : c'est
// l'état d'un `Ctx` vierge, panneau « Affiner » jamais ouvert.

/**
 * CALX251/CALX253 — la consommation affinée dans l'atelier (panneau « Affiner ma
 * consommation », W68/W95), forme figée par `roof_layout_v2.schema.json`
 * (`$defs/consumption`).
 */
export interface SerializedConsumption {
  /** Courbe horaire (kWh/h) EFFECTIVEMENT utilisée, 24 valeurs — `ctx.consCurve`. */
  courbe24?: number[];
  /** W95 — facteurs multiplicatifs saisonniers SAISIS (`ctx.consSummerFactor` /
   *  `ctx.consWinterFactor`). Omis quand la modulation saisonnière n'a pas été activée. */
  saisons?: { ete: number; hiver: number };
  /** Appareils du calculateur (`ctx.consAppliances`). Omis si aucun appareil. */
  appareils?: Appliance[];
  /** ACAL780 — charges à venir (voiture, PAC) : saisies, ou relues et réémises telles quelles. */
  charges?: ChargeAvenir[];
  /** Comment la courbe a été obtenue — DÉDUITE, jamais un choix par défaut. */
  methode: 'facture' | 'courbe' | 'appareils';
  /** Provenance déclarative du bloc (jamais un chiffre, D-CALX 7). */
  source: { origine: string; saisi_le: string; bareme?: string };
}

/**
 * Sérialise la consommation affinée depuis `ctx` (contrat `$defs/consumption`, CALX251).
 * `methode` est déduite (jamais choisie) : voir l'en-tête de section ci-dessus. Bloc OMIS
 * ENTIER si l'utilisateur n'a rien touché — jamais une courbe plate inventée. Défensif sur
 * chaque champ `ctx.cons*` (un `Ctx` de test partiel, construit par cast, ne les porte pas
 * tous) : un champ absent/du mauvais type se lit comme sa valeur historique, jamais une
 * exception.
 */
export function serializeConsumption(ctx: Ctx): { consumption?: SerializedConsumption } {
  const consHandEdited = Boolean(ctx.consHandEdited);
  const appareilsSrc: Appliance[] = Array.isArray(ctx.consAppliances) ? ctx.consAppliances : [];
  // R100 F3 — le socle du SEUL repli d'affichage (facture du lead, `consumption.ts::rebuildConsCurve`)
  // n'est pas une saisie : sans autre geste, aucun bloc « atelier » n'est écrit.
  const consDailyTarget =
    typeof ctx.consDailyTarget === 'number' && Number.isFinite(ctx.consDailyTarget) && !ctx.consCibleRepli
      ? ctx.consDailyTarget : 0;
  const consSeasonal = Boolean(ctx.consSeasonal);
  // ACAL26 — un bloc RELU du document (`ctx.consSource` posée par l'hydratation) est
  // toujours réémis : rouvrir puis enregistrer sans geste ne l'efface jamais.
  const relu = ctx.consSource != null;
  const touche = consHandEdited || appareilsSrc.length > 0 || consDailyTarget > 0 || consSeasonal || relu
    || ((ctx as { consCharges?: unknown[] }).consCharges?.length ?? 0) > 0; // ACAL780 — une charge seule suffit
  if (!touche) return {};

  return { consumption: construireConsommation(ctx, appareilsSrc, consHandEdited, consSeasonal) }; // ACAL780 — corps extrait
}

/** Layout complet sérialisé : version + zones + repère léger (pin/outline). */
export interface SerializedLayout {
  version: 1 | 2;
  /** Pin {lat,lng} (le centroïde du contour, ou le repère client posé), ou null. */
  pin: { lat: number; lng: number } | null;
  /** Contour de la zone active en [[lat,lng],…] (vide si pas de tracé fermé). */
  outline: Array<[number, number]>;
  /** ACAL193 (D-ACAL-13) — provenance de l'épingle : 'lead' (suit le GPS du lead) ou
   *  'manuel' (déplacée à la main dans l'atelier). Absente ⇒ provenance inconnue. */
  pinSource?: 'lead' | 'manuel';
  /** ACAL193 (D-ACAL-13) — le repère du lead dont la dérive a été ACQUITTÉE (« Garder ce
   *  repère », posé par le serveur) : réémis tel quel, jamais recalculé ici. */
  repereAcquitte?: { lat: number; lng: number } | null;
  /** Consommation annuelle (kWh) issue de la facture, si connue. */
  billKwh: number | null;
  zones: SerializedZone[];
  /** Id de la zone active au moment de la sérialisation. */
  activeAreaId: string;
  // — PV13, ajouts v2 (tous DÉRIVÉS ou fournis ; `deserializeLayout` les ignore) —
  /** Résultat global cohérent avec les géométries exportées. */
  result?: SerializedResult;
  /** Scénario commercial ; clé absente tant que personne n'a choisi (le devis suit alors le souhait du lead). */
  scenario?: LayoutScenario;
  /** Puissance unitaire du panneau (W). */
  panelWatt?: number;
  /** Batterie retenue, ou null. */
  battery?: SerializedBattery | null;
  /** Origine du design (défaut `lead`). */
  source?: 'devis' | 'lead';
  /** Identifiant du devis d'origine, ou null. */
  devisId?: string | number | null;
  /** PV71 — matrice d'ombrage 12 mois × 24 heures (facteurs 0–1), ou null si aucune ombre
   *  n'a été tracée. Taille FIXE, donc charge utile bornée. */
  shading12x24?: number[][] | null;
  /** ACAL27 — les OMBRES TRACÉES (contrat `$defs/shadeObstruction`) : sans elles, la
   *  matrice `shading12x24` ne pouvait pas être recalculée à l'identique à la réouverture.
   *  Omis ou vide = aucune ombre tracée (comportement historique, byte pour byte). */
  shadeObstructions?: Array<Record<string, unknown>>;
  /** ACAL29 — les CHOIX DE CONCEPTION épinglés (contrat `$defs/choixConception`). Omis tant
   *  qu'aucun axe n'est épinglé (document d'hier, byte pour byte). */
  choixConception?: Record<string, unknown>;
  /** CAL102 — mesures posées (distance/surface/angle), annotations du calepinage. Omis ou
   *  vide = aucune mesure (comportement historique, byte pour byte). */
  measurements?: Measurement[];
  /** CAL67 — objets d'environnement (arbres/bâtiments voisins) posés HORS contour. Omis
   *  ou vide = aucun objet (comportement historique, byte pour byte). */
  environment?: EnvironmentObject[];
  /** CAL68/CAL69 — zones INTERDITE/RESERVEE/PREFEREE tracées dans l'atelier. Le nom du
   *  tableau est `exclusionZones` (CAL232 : `zones` est PRIS par les pans depuis la v1).
   *  Omis ou vide = aucune zone (comportement historique, byte pour byte). */
  exclusionZones?: ReturnType<typeof serializeExclusionZones>;
  /** CAL76 — les QUATRE retraits de rive (PV63 latéral/extrémité/acrotère + le joint
   *  ajouté par CAL76) tels que RÉGLÉS dans l'atelier au moment de l'export. Champ RACINE
   *  (un seul jeu de retraits pour tout le document, pas par zone). Omis ⇒ un lecteur
   *  reprend `uniformSetbacks()` (comportement historique, byte pour byte) — voir
   *  `deserializeSetbacksFromLayout`. Forme figée par `roof_layout_v2.schema.json`
   *  (`$defs/perimeterSetbacks`). */
  setbacksM?: PerimeterSetbacks;
  /** CAL93 — le profil d'horizon lointain (CAL92 PVGIS, ou saisi) RÉELLEMENT en vigueur au
   *  moment de l'export. Champ RACINE (une seule valeur pour tout le document). Omis ⇒
   *  aucun horizon lointain modélisé — comportement historique, byte pour byte. Forme
   *  figée par `roof_layout_v2.schema.json` (`$defs/horizonProfile`). */
  horizonProfile?: HorizonProfile;
  /** CALX119 — l'instant du soleil de SCÈNE (jour + heure) RÉELLEMENT affiché au moment de
   *  l'export (contrat CALX88, `roof_layout_v2.schema.json` `$defs/scene`). Aucun calcul
   *  n'en dépend (un point de vue, pas une donnée d'ingénierie). Omis seulement si
   *  `ctx.sunDay`/`ctx.sunHour` ne sont pas finis (ne devrait pas arriver) — sinon TOUJOURS
   *  écrit, pour que rouvrir le document restaure l'instant réellement vu (sinon chaque
   *  rechargement retombe au solstice d'hiver/midi, l'incident que CALX119 corrige). */
  scene?: ScenePoint;
  /**
   * CALX22x câblage — la couche électrique (organes + cheminements), écrite par
   * `couche.ecrireDansDocument` (voir `meta.coucheElectrique` ci-dessous) quand
   * l'appelant en tient une ET qu'elle porte au moins un organe ou un cheminement.
   * Omis sinon (aucune couche fournie, ou couche vide) — comportement historique,
   * byte pour byte. Forme figée par `electrique3d.ts` (`DocumentElectrique`) /
   * `roof_layout_v2.schema.json` (`electrical.equipements[]` / `electrical.cheminements[]`).
   */
  electrical?: DocumentElectrique;
  /**
   * CALX84/CALX100 — les BÂTIMENTS du site (hauteur SAISIE + sa provenance, étages,
   * hauteur d'étage, relevé d'acrotère), ceux que `zones[].buildingId` (CAL59) désigne.
   * Clé RACINE, écrite par `batiment.ts` (`emettreBatiments`). Omise tant qu'aucun
   * bâtiment n'apprend rien au document — comportement historique, byte pour byte.
   * Forme figée par `roof_layout_v2.schema.json` (`$defs/building`).
   */
  buildings?: Batiment[];
   /**
   * CALX82/CALX110 — le CATALOGUE des modules physiques utilisés par ce document : une
   * entrée par modèle RÉELLEMENT posé, désignée par `zones[].geometry.moduleId`. Clé
   * RACINE optionnelle et additive : absente, tous les pans posent le module par défaut
   * de l'atelier et `panelWatt` ci-dessus suffit — comportement d'aujourd'hui, byte pour
   * byte. Écrite par `moduleSelect.ts::ecrireModulesDansDocument` (voir `meta.modules`),
   * jamais ici. Forme figée par `roof_layout_v2.schema.json` (`$defs/moduleDocument`).
   */
  modules?: ModuleDocument[];
  /**
   * CALX251/CALX253 — la consommation affinée dans l'atelier (panneau « Affiner ma
   * consommation », W68/W95 : `ctx.consCurve`/`consAppliances`/`consSeasonal`/
   * `consSummerFactor`/`consWinterFactor`/`consHandEdited`). Clé RACINE OPTIONNELLE et
   * additive : absente ou omise, comportement d'aujourd'hui — aucune consommation
   * reconstruite, byte pour byte. Écrite par `serializeConsumption` (voir plus haut) :
   * jamais émise pour une session qui n'a rien touché dans le panneau « Affiner ». Forme
   * figée par `roof_layout_v2.schema.json` (`$defs/consumption`).
   */
  consumption?: SerializedConsumption;
  /** Suite ACAL1720 — par pan, le plus haut numéro de module JAMAIS attribué, quand il dépasse le plus haut `n`
   *  encore posé (`numerotation.ts::ecrirePlafonds`). Absente = le plafond est le plus haut `n` posé. */
  plafondsNumerotation?: Record<string, number>;
  /** D-ACAL-427 — par pan, emplacement → numéro des places quittées (`numerotation.ts::CLE_MEMOIRE`). */
  memoireNumerotation?: Record<string, Record<string, number>>;
}

/** Centroïde {lat,lng} d'un contour lng/lat, ou null si < 1 sommet. */
function centroidOf(vertices: LngLat[]): { lat: number; lng: number } | null {
  if (vertices.length < 1) return null;
  let lng = 0;
  let lat = 0;
  for (const [x, y] of vertices) {
    lng += x;
    lat += y;
  }
  return { lng: lng / vertices.length, lat: lat / vertices.length };
}

/**
 * Sérialise l'état du builder en un JSON PUR (zones + repère léger). Lit `ctx`
 * (les zones vivent dans ctx.areas + l'état d'édition de la zone active) sans
 * écrire nulle part. `billKwh` est optionnel (passé par l'appelant — l'outil ne
 * connaît pas la conversion facture→kWh ici).
 */
/** ACAL64 — erreur NOMMÉE d'un document que l'atelier refuse d'émettre (jamais un document
 *  faux) : l'écran hôte affiche son message tel quel. */
export class ErreurDocumentAtelier extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErreurDocumentAtelier';
  }
}

/** Lot 22 (critique A-3) — le kWc d'une pose de `posed` modules sur le pan `a`, au module DU PAN : la même résolution
 *  que l'écran (`panneauDuPan` — catalogue choisissable + modules du document, un module archivé reste le sien —
 *  puis `kwcDuPan`, comme `zones.ts` pour la ligne du pan et le total du site). Sans choix, ou un module qui ne se pave
 *  pas, c'est le module par défaut : celui avec lequel l'optimiseur pave alors (`optimizer.ts::cotesDuPanActif`).
 *  Jamais le watt du devis ni le watt majoritaire du site, qui ne sont pas forcément celui de ce pan. */
function kwcDeLaPoseDuPan(ctx: Ctx, a: AreaRecord, posed: number): number {
  const resolu = panneauDuPan(ctx, a);
  const module = estRefus(resolu) || estRefus(cotesDeModule(resolu)) ? MODULE_PAR_DEFAUT_ATELIER : resolu;
  return kwcDuPan(posed, module) ?? 0;
}

/** ACAL31 — le watt unitaire que le document déclare : celui fourni par l'appelant, sinon celui du document RELU,
 *  sinon le module par défaut (la racine `panelWatt` ; le kWc d'un pan se lit au module DU PAN, `kwcDeLaPoseDuPan`). */
function wattDuDocument(ctx: Ctx, meta?: SerializeMeta): number {
  const relu = ctx.documentRelu ?? null;
  if (typeof meta?.panelWatt === 'number' && Number.isFinite(meta.panelWatt)) return meta.panelWatt;
  if (typeof relu?.panelWatt === 'number' && Number.isFinite(relu.panelWatt)) return relu.panelWatt;
  return PANEL2_WATT;
}

/** Lot 69 (reprise, C2) — la matrice 12×24 que le document écrit : celle du document (`matriceDocument`), sauf si le pan qui
 *  l'a écrite n'existe plus — jamais une matrice périmée : la matrice vivante (`shadeFactors`) la remplace alors. */
function matriceAEcrire(ctx: Ctx): number[][] | null | undefined {
  if (ctx.matriceDocument === undefined) return ctx.shadeFactors;
  const auteur = ctx.matriceDocumentAuteur?.pan;
  if (auteur && !ctx.areas.some((a) => a.id === auteur)) return ctx.shadeFactors;
  return ctx.matriceDocument;
}

export function serializeLayout(ctx: Ctx, billKwh: number | null = null, meta?: SerializeMeta): SerializedLayout {
  // ACAL64 — deux pans de même identifiant : refus nommé, jamais un document émis (le second
  // pan écraserait le premier côté serveur, et le compte publié serait faux).
  const doublon = idPanEnDouble(ctx.areas);
  if (doublon) {
    throw new ErreurDocumentAtelier(
      `Deux pans portent l'identifiant « ${doublon} » : rien n'est enregistré — supprimez ou retracez l'un des deux.`,
    );
  }
  // On part des zones figées (ctx.areas) et on superpose l'état d'édition VIVANT de
  // la zone active (vertices/obstacles/roofType… vivent sur ctx, pas encore re-figés).
  // Lot 52 (b4) — un tracé NON refermé (`closed` faux, des points posés) n'est jamais un toit tracé : ses sommets
  // restent (repris à la réouverture), marqués `contourOuvert`, et aucun `outline` n'en sort.
  const traceOuvert = ctx.closed === false && ctx.vertices.length >= 1;
  const zones: SerializedZone[] = ctx.areas.map((a) => {
    const isActive = a.id === ctx.activeAreaId;
    const vertices = isActive ? ctx.vertices : a.vertices;
    const obstacles = isActive ? ctx.obstacles : a.obstacles;
    const zone: SerializedZone = {
      id: a.id,
      label: a.label,
      vertices: vertices.map(([lng, lat]) => [lng, lat] as LngLat),
      obstacles: obstacles.map((o) => ({
        id: o.id,
        centerLng: o.centerLng,
        centerLat: o.centerLat,
        lengthM: o.lengthM,
        widthM: o.widthM,
        ...(o.type ? { type: o.type } : {}), // PV61 — additif, jamais émis si absent
        ...(o.heightM != null ? { heightM: o.heightM } : {}), // CAL66 — additif
        ...(o.provenance ? { provenance: o.provenance } : {}), // CAL72 — additif
        ...champsFormeObstacle(o), // CALX103/CALX104 — forme/contour/rayon, additifs
      })),
      roofType: isActive ? ctx.roofType : a.roofType,
      pitchDeg: isActive ? ctx.pitchDeg : a.pitchDeg,
      // ACAL252 — la provenance de la pente voyage avec elle, tant qu'elle la décrit encore.
      ...pitchSourceEmise(a.pitchSource, isActive ? ctx.pitchDeg : a.pitchDeg),
      facingAzimuthDeg: isActive ? ctx.facingAzimuthDeg : a.facingAzimuthDeg,
      facingManual: isActive ? ctx.facingManual : a.facingManual ?? false,
      ...emettreSensChoisi(isActive ? sensEpingle(ctx) : a.orientationChoisie), ...emettreMargeChoisie(isActive ? margeEpinglee(ctx) : a.margeChoisie), // lot 21 — le sens épinglé du pan, absent si jamais choisi
      ...(a.fermeSousTable === true ? { fermeSousTable: true } : {}), // lot 21 (R1) — `edges.ts::panSousTable`
      ...(a.verrouille ? { verrouille: true } : {}), ...emettreCoupures(a.coupuresPavage), ...emettrePortee(a.porteeEntrePieds), ...emettreChassis(a.chassis), ...(a.existant ? { existant: true, ...(Number.isInteger(a.anneeMiseEnService) ? { anneeMiseEnService: a.anneeMiseEnService as number } : {}) } : {}), // ACAL520, ACAL510 — additifs
      ...((isActive ? ctx.neededAuto : a.neededAuto) ? {} : { neededPanels: isActive ? ctx.neededPanels : a.neededPanels }), // ACAL2167 — pan automatique : rien n'est stocké
      neededAuto: isActive ? ctx.neededAuto : a.neededAuto,
      ...(a.buildingId ? { buildingId: a.buildingId } : {}), // CAL59 — additif
      ...(isActive && traceOuvert ? { contourOuvert: true as const } : {}), // lot 52 (b4)
    };
    // WJ24 — géométrie pleine par pan (additif) : depuis le plan de rendu figé de la zone
    // (a.renderPlan) ou, pour la zone active, le plan gagnant vivant (ctx.layoutPlan). Les
    // panneaux POSÉS = les `count` premiers du pavage (l'occupation personnalisée reste un
    // sur-ensemble de la lattice ; on exporte le design du gagnant). Absent si pas de plan.
    // ACAL28 — un pan NON actif qui porte sa géométrie enregistrée (document relu, ou pose
    // capturée en le quittant) est réémis VERBATIM : avant, seule une zone à `renderPlan` ou
    // active sortait une géométrie, et un « Enregistrer » sans geste perdait les autres pans.
    if (!isActive && a.geometrieEnregistree) {
      zone.geometry = JSON.parse(JSON.stringify(a.geometrieEnregistree)) as SerializedZoneGeometry;
      garderAccesAligne(zone.geometry); // lot 69 — jamais la table d'une autre pose
      const sources = { signatureOmbrage: meta?.signatureOmbrageParZone?.[a.id] ?? meta?.signatureOmbrage }; // lot 65 — celles de CE pan
      garderTableRelue(zone.geometry, sources.signatureOmbrage); // ACAL459 — gardée seulement si les sources n'ont pas bougé
      garderVueCielRelue(zone.geometry, sources); // ACAL460
      return zone;
    }
    const rp = isActive && ctx.layoutPlan ? null : a.renderPlan; // ACAL2167 — pan actif : le plan VIVANT (l'écran), jamais un rendu plus ancien
    const g = rp
      ? { pack: rp.pack, grid: rp.grid, tiltDeg: rp.tiltDeg, family: rp.family, flush: rp.flush, count: rp.count }
      : isActive && ctx.layoutPlan
        ? {
            pack: ctx.layoutPlan.pack,
            grid: ctx.layoutPlan.grid,
            tiltDeg: ctx.layoutPlan.tiltDeg,
            family: ctx.layoutPlan.family,
            flush: ctx.layoutPlan.flush,
            count: ctx.layoutOptimalCount,
          }
        : null;
    // ACAL1916 — un pan jamais pavé (aucun panneau posé, aucune édition à la main) n'émet pas une géométrie VIDE : choisir ce pan
    // dans la liste ne doit pas ajouter au document une clé que l'enregistrement n'avait pas (« modifié » à tort).
    const jamaisPave = !!g && Math.round(g.count) < 1 && !(isActive && ctx.freeMode && ctx.freeState)
      && !(isActive && ctx.layoutState && ctx.layoutState.cells.length === g.grid.panels.length);
    // R74-D2 — une grille CALCULÉE et vide (le réglage courant n'y laisse aucun emplacement : seuil d'accès solaire, pan trop
    // petit, module trop grand, retraits) est une pose de 0 panneau : elle s'écrit telle que l'écran la montre. Avant, elle
    // tombait dans la branche ACAL28 ci-dessous et le document gardait l'ancienne pose (6 modules enregistrés, simulés,
    // chiffrables, pour 0 à l'écran). Un pan sans pose enregistrée n'en gagne aucune (ACAL1916) : 0 dans les deux cas.
    const grilleCalculeeVide = !!g && g.grid.panels.length === 0 && !!a.geometrieEnregistree;
    // Reprise lot 22 — des panneaux posés à la main en placement LIBRE sont la pose, même sur une grille vide.
    const libreAvecPanneaux = isActive && !!ctx.freeMode && !!ctx.freeState && ctx.freeState.panels.length > 0;
    if (g && (grilleCalculeeVide || libreAvecPanneaux || (g.grid.panels.length && !jamaisPave))) {
      // PV27 — les panneaux exportés sont les cellules RÉELLEMENT OCCUPÉES, pas les
      // `count` premières du pavage. L'ancien `slice(0, count)` était un mensonge dès que
      // la disposition avait été éditée à la main : retirer le panneau nº12 et en garder
      // un nº47 exportait quand même « les 46 premiers », donc l'édition manuelle était
      // silencieusement effacée à l'export (puis au ré-import). La liste occupée n'existe
      // que pour la zone ACTIVE (c'est la seule en cours d'édition) ; une zone figée garde
      // le comportement historique (les `count` premières du pavage).
      // PV30 — PLACEMENT LIBRE de la zone active : les panneaux ne sont plus des cellules
      // de la lattice mais des positions continues choisies à la main. Elles sont déjà des
      // centres ENU dans le repère `origin` — donc AUCUN nouveau format de coordonnées :
      // on remplace simplement la liste, et `mode: 'free'` dit au rechargement de ne pas
      // les re-snapper. Hors placement libre, tout ce bloc est ignoré et la sérialisation
      // reste identique au byte près.
      const freePosed = isActive && ctx.freeMode && ctx.freeState ? ctx.freeState.panels : null;
      const live =
        isActive && ctx.layoutState && ctx.layoutState.cells.length === g.grid.panels.length
          ? [...ctx.layoutState.occupied].filter((i) => i >= 0 && i < g.grid.panels.length).sort((a, b) => a - b)
          : null;
      const posedIdx =
        live ?? Array.from({ length: Math.max(0, Math.min(g.grid.panels.length, Math.round(g.count))) }, (_, i) => i);
      const ori = orientationEmise(g.grid, freePosed ?? posedIdx.map((i) => g.grid.panels[i])); // ACAL608
      const panels = freePosed
        ? freePosed.map((p) => ({
            cx: p.cx,
            cy: p.cy,
            ...(p.face ? { face: p.face } : {}),
            // CALX113 câblage — l'orientation PROPRE du panneau (rotation/symétrie) voyage
            // avec lui ; jamais écrite quand personne ne l'a donnée.
            ...(typeof p.angleDeg === 'number' && Number.isFinite(p.angleDeg)
              ? { angleDeg: p.angleDeg }
              : {}),
          }))
        : posedIdx.map((i) => {
            const p = g.grid.panels[i];
            return { cx: p.cx, cy: p.cy, ...(p.face ? { face: p.face } : {}), ...(ori.panelOrientation === 'mixed' ? { orient: p.orient } : {}) };
          });
      const posed = panels.length;
      zone.geometry = {
        azimuthDeg: g.pack.azimuthDeg,
        tiltDeg: g.tiltDeg,
        family: g.family,
        flush: g.flush,
        // Reprise lot 22 — grille vide : la puissance de `posed` modules ; 0 panneau → 0. Critique A-3 : au module DU PAN
        // (`kwcDeLaPoseDuPan`, la résolution de l'écran), comme la grille pleine (`roofPro2.ts`, `panels × moduleP.watt`),
        // jamais au `panelWatt` racine (watt du devis ou watt majoritaire du site).
        kwc: g.grid.panels.length > 0 && moduleIdDuPan(a, ctx.modulesDuDocument, ctx.documentRelu?.panelWatt) === a.moduleId && wattEnregistreDuPan(a, ctx.modulesDuDocument, ctx.documentRelu?.panelWatt) === null ? (g.grid.kwc * posed) / g.grid.panels.length : kwcDeLaPoseDuPan(ctx, a, posed),
        count: posed,
        // Relecture E6 M2 — la marque « ajustée à la main » (placement libre, ou occupation vivante
        // ≠ les `count` premières cellules) ; un pan figé exporte les `count` premières : false.
        // Lot 15 — l'occupation vivante se compare à l'optimum dont elle est née (`layoutOptimalCount`), jamais au compte DESSINÉ
        // du plan (`renderPlan.count` : 0 quand l'étape Toit masque la pose, ACAL1945 — d'où un « à la main » sans geste).
        poseManuelle: !!freePosed || (live !== null && hasManualEdits(ctx.layoutState, ctx.layoutOptimalCount)),
        origin: [g.pack.origin[0], g.pack.origin[1]] as LngLat,
        panels,
        ...ori, // ACAL608
        // PV30 — jamais émis hors placement libre (additif, rétro-compatible).
        ...(freePosed ? { mode: 'free' as const } : {}),
      };
      // CAL248 — l'accès solaire par module voyage AVEC la géométrie du pan : mêmes
      // modules, même ordre. Écrit seulement s'il est exploitable (autant de valeurs que
      // de modules posés) ; sinon omis, jamais complété.
      const access = serializeSolarAccess(meta?.solarAccessByZone?.[a.id], posed);
      if (access) zone.geometry.solarAccess = access;
      ajouterTableOmbrage(zone.geometry, meta?.shadeTableByZone?.[a.id]); // ACAL459 — émise à CHAQUE sérialisation
      ajouterVueCiel(zone.geometry, meta, a.id); // ACAL460
    } else if (a.geometrieEnregistree) {
      // ACAL28 — pan actif pas (encore) re-pavé (aucun plan calculé), ou pose masquée par l'étape Toit (grille pleine,
      // 0 dessiné, ACAL1945) : sa géométrie enregistrée, jamais rien. Une grille calculée VIDE n'arrive plus ici (R74-D2).
      zone.geometry = JSON.parse(JSON.stringify(a.geometrieEnregistree)) as SerializedZoneGeometry;
      garderAccesAligne(zone.geometry); // lot 69 — idem pan non actif
      garderTableRelue(zone.geometry, meta?.signatureOmbrage); // ACAL459 — idem : seulement si les sources n'ont pas bougé
      garderVueCielRelue(zone.geometry, meta); // ACAL460
    }
    return zone;
  });
  // CAL57 — déduit le type de chaque arête de CHAQUE zone depuis sa géométrie + ses
  // voisines (mêmes valeurs EFFECTIVES que ci-dessus : vertices/roofType/azimut déjà
  // résolus sur `zone`). Additif : jamais émis pour une zone < 3 sommets.
  const edgeZones: EdgeDeductionZone[] = zones.map((z) => ({
    vertices: z.vertices,
    roofType: z.roofType ?? 'flat',
    facingAzimuthDeg: z.facingAzimuthDeg ?? 180,
    // CALX94 — crochet laissé par CALX93 : la pente SAISIE du pan voyage jusqu'à la
    // déduction (sans elle, aucune noue ni arêtier n'apparaît dans le vrai document).
    // Absente/non finie ⇒ omise, et l'arête reste « inconnue » plutôt que supposée.
    ...(typeof z.pitchDeg === 'number' && Number.isFinite(z.pitchDeg) ? { pitchDeg: z.pitchDeg } : {}),
  }));
  zones.forEach((z, i) => {
    const others = edgeZones.filter((_, j) => j !== i);
    const edges = deduceEdgeTypes(edgeZones[i], others);
    if (edges.length) z.edges = edges;
  });
  // CALX94 — les SAISIES d'arête (type corrigé à la main `manuel: true`, retrait propre
  // `retraitM`) sont superposées à la déduction ci-dessus : une correction n'est jamais
  // ré-écrasée, et une arête non corrigée reste re-déduite. Une seule ligne d'appel vers
  // la fonction pure `fusionnerAretesSaisies` (edges.ts) — aucune logique dupliquée ici.
  zones.forEach((z, i) => {
    const fusion = fusionnerAretesSaisies(ctx.areas[i]?.edges, z.edges); // lot 21 (b) — les retraits de la séance, tels quels
    if (fusion) z.edges = fusion;
  });
  // ACAL2167 (b) — un tracé REFUSÉ (plus de 10 hectares, `surfaceToitRefusee` : la borne unique `SURFACE_TOIT_MAX_M2`, même
  // décision que l'écran et que `bornes_saisie.py::_pan_trop_grand`) n'entre pas dans le document enregistré ; son motif reste
  // montré à l'écran (panStats, statut du pan). Jugé sur l'aire projetée des sommets, comme le serveur.
  // Un pan DÉJÀ rangé tel quel dans le document ouvert (`panDejaRange`) reste écrit, comme le serveur le tolère : rien ne disparaît
  // en silence ; la borne ne juge que les tracés neufs ou modifiés.
  const refuse = zones.map((z) => z.vertices.length >= 3 && !panDejaRange(ctx.documentRelu, z) && surfaceToitRefusee(geodesicAreaM2(z.vertices)));
  const activeVerts = ctx.vertices.length >= 1 ? ctx.vertices : ctx.areas.find((a) => a.id === ctx.activeAreaId)?.vertices ?? [];
  const outline: Array<[number, number]> =
    activeVerts.length >= 3 && !traceOuvert && !refuse[ctx.areas.findIndex((a) => a.id === ctx.activeAreaId)] ? activeVerts.map(([lng, lat]) => [lat, lng] as [number, number]) : [];
  // PV13 — RÉSULTAT GLOBAL, cohérent avec ce qui vient d'être exporté : panneaux et kWc
  // sont la SOMME des `zone.geometry` émises ci-dessus (si le JSON dit 42 panneaux, le
  // résultat dit 42) ; la production est la somme des résultats de zone DÉJÀ calculés à
  // l'écran (même source que le total « Plusieurs zones ») ; les économies ne sont JAMAIS
  // recalculées ni sommées ici (une somme zone à zone sur-compte le plafond facture) :
  // l'appelant fournit le chiffre affiché, sinon `null`.
  const vues = retirerPosesVues(ctx, zones, serializeChoixConception(ctx)); // ACAL2167 — un pan seulement regardé n'écrit ni pose ni production
  let panelsTotal = 0;
  let kwcTotal = 0;
  for (const [i, z] of zones.entries()) {
    if (refuse[i] || !z.geometry) continue;
    panelsTotal += z.geometry.count;
    kwcTotal += z.geometry.kwc;
  }
  let annualKwhTotal = 0;
  // ACAL28 — un pan non recalculé dans la session garde sa production ENREGISTRÉE
  // (`annualKwhEnregistre`, posée à la relecture), jamais 0. ACAL355 — chaque pan écrit
  // SA production (`zones[i].result`) et le total en est la somme.
  ctx.areas.forEach((a, i) => {
    const kwh = a.result && !vues.has(a.id) ? a.result.annualKwh : a.annualKwhEnregistre;
    if (refuse[i] || typeof kwh !== 'number' || !Number.isFinite(kwh)) return;
    annualKwhTotal += kwh;
    zones[i].result = { annualKwh: kwh };
  });
  const savings = typeof meta?.savingsMad === 'number' && Number.isFinite(meta.savingsMad) ? meta.savingsMad : null;
  const relu = ctx.documentRelu ?? null; // ACAL31

  const layout: SerializedLayout = {
    version: 2,
    pin: epingleDuSite(centroidOf(activeVerts), ctx.documentRelu, centroidOf(ctx.areas.find((a) => a.vertices.length >= 3)?.vertices ?? [])),
    outline,
    billKwh: Number.isFinite(billKwh as number) ? billKwh : null,
    zones: sansZoneVideSurUnePose(zones.filter((_, i) => !refuse[i]), ctx.surfacesPose), // Lot 67 — la « Zone 1 » vide par défaut jamais écrite sur une pose
    activeAreaId: refuse[ctx.areas.findIndex((a) => a.id === ctx.activeAreaId)] ? zones.find((_, i) => !refuse[i])?.id ?? ctx.activeAreaId : ctx.activeAreaId,
    // — ajouts v2 (aucun champ v1 déplacé ni modifié) —
    result: { panels: panelsTotal, kwc: kwcTotal, annualKwh: annualKwhTotal, savings },
    // ACAL31 — sans valeur fournie par l'appelant, l'atelier réémet celle du document RELU
    // (scénario, puissance panneau, batterie, origine) : jamais une valeur inventée.
    ...(meta?.scenario ?? relu?.scenario ? { scenario: (meta?.scenario ?? relu?.scenario) as LayoutScenario } : {}),
    panelWatt: wattDuDocument(ctx, meta),
    battery: meta && 'battery' in meta ? meta.battery ?? null : ((relu?.battery as SerializedBattery | null | undefined) ?? null),
    source: meta?.source ?? (relu?.source === 'devis' || relu?.source === 'lead' ? relu.source : 'lead'),
    devisId: meta && 'devisId' in meta ? meta.devisId ?? null : ((relu?.devisId as string | number | null | undefined) ?? null),
    // PV71 — les ombres tracées voyagent avec le design (sinon la production remonte
    // artificiellement au ré-import).
    shading12x24: serializeShading(matriceAEcrire(ctx)), // Lot 69 — la matrice du DOCUMENT, jamais celle du pan regardé
    // ACAL27 — les ombres tracées voyagent avec la matrice qu'elles produisent : relues par
    // `appliquerHydratationAuCtx`, elles redonnent la MÊME matrice au recalcul.
    ...serializeShadeObstructions(ctx.shadeObstructions, ctx.shadeObstructionsNonLues),
    // ACAL29 — les choix épinglés (famille, inclinaison, pose, azimut, marge) : réappliqués
    // AVANT le pavage à la réouverture, ils redonnent exactement la grille enregistrée.
    ...serializeChoixConception(ctx),
    // CAL102 — les mesures posées voyagent avec le design (sinon rouvrir le dossier les
    // perd, comme n'importe quelle autre annotation de l'atelier).
    ...(ctx.measurements && ctx.measurements.length ? { measurements: serializeMeasurements(ctx.measurements) } : {}), ...emettreReperesChantier(ctx.reperesChantier), // ACAL593
    // CAL67 — les objets d'environnement (arbres/bâtiments voisins) voyagent avec le
    // design, comme les mesures et l'ombrage tracé ci-dessus.
    ...(ctx.environment && ctx.environment.length ? { environment: serializeEnvironment(ctx.environment) } : {}),
    // CAL69 — additif : rien n'est émis tant qu'aucune zone n'est tracée.
    ...(ctx.exclusionZones && ctx.exclusionZones.length
      ? { exclusionZones: serializeExclusionZones(ctx.exclusionZones) }
      : {}),
    // CAL76 — les quatre retraits de rive RÉGLÉS voyagent avec le document (jusqu'ici
    // perdus au rechargement : `setbacks` ne vivait qu'en mémoire dans l'outil).
    ...(meta?.setbacksM ? { setbacksM: { ...meta.setbacksM } } : {}),
    ...emettreMargesLibres(ctx.freeMargins), // ACAL549 — marges du placement libre saisies (rien aux valeurs de l'étude)
    // CAL93 — le profil d'horizon lointain voyage avec le document, comme `setbacksM`.
    // Rien n'est écrit tant qu'aucun profil n'est renseigné (≥ 2 points exploitables).
    ...(meta?.horizonProfile && meta.horizonProfile.points.length >= 2
      ? { horizonProfile: serializeHorizonProfile(meta.horizonProfile) }
      : {}),
    // CALX119 — l'instant du soleil de scène RÉELLEMENT affiché voyage avec le document,
    // comme l'horizon et les retraits ci-dessus (sinon rouvrir le dossier ramène toujours
    // midi au solstice d'hiver, l'incident que cette tâche corrige).
    ...serializeScene(ctx.sunDay, ctx.sunHour),

    ...emettreBatiments(ctx.batiments), // CALX100 — hauteurs SAISIES + provenance (batiment.ts)

    ...emettreAlleeTechnique(ctx.alleeTechnique), // ACAL258 — l'allée de CE calepinage ; aucune allée ⇒ aucune clé

    ...emettrePourDocument(ctx.parcelle), // ACAL233 — la parcelle tracée ; aucune parcelle ⇒ aucune clé

    ...underlayPourDocument(ctx), ...imageCapturePourDocument(), // CALX107 / ACAL509 — le calque de fond calé voyage par le document (contrat CALX86) ; aucun fond ⇒ aucune clé

    ...emettreSurfacesPose(ctx.surfacesPose), // CALX123 — les surfaces de pose tracées (contrat `poseSurfaces[]`) ; aucune surface ⇒ aucune clé

    ...serializeConsumption(ctx), // CALX253 — consommation affinée dans l'atelier (contrat CALX251) ; rien touché ⇒ aucune clé
  };
  // CALX111 — numéros STABLES des modules : sème la mémoire depuis ce que le document porte
  // déjà, puis écrit `n`/`rangee`/`numerotation` (bascule « Numéroter » éteinte par défaut ⇒
  // document inchangé, octet pour octet). L'attribution elle-même est PURE (`numerotation.ts`).
  // ACAL307 — les pans PAVÉS dans la session (pose différente de celle du document relu,
  // ou pan sans pose relue) sont numérotés d'office ; un pan dont la pose est celle du
  // document n'est jamais renuméroté par un simple enregistrement.
  // Suite ACAL1720 — seule la sérialisation ENREGISTRÉE engage des numéros (`meta.engagerNumeros`).
  // Lot 69 / D-ACAL-426 — un pan repavé entièrement et non câblé à la main repart du premier numéro. Revue : table
  // d'affectation non servie (chargement, échec, recalcul — `affectationServie` faux) ⇒ `pansCables` indéfini ⇒ rien ne repart.
  numeroterDocument(layout, undefined, undefined, { pansPaves: pansPavesDansLaSession(layout, ctx), engager: meta?.engagerNumeros === true, pansCables: ctx.affectationServie === true ? ctx.pansCablesMain ?? new Set() : undefined });
  // CALX110 — le catalogue `modules[]` + le `moduleId` de chaque pan (contrat CALX82) :
  // le kWc de chaque pan est recalculé depuis SON module, le total du site en devient la
  // somme, et `panelWatt` racine reste servi (watt du module MAJORITAIRE). Sans catalogue
  // ni pan affecté, le document repart INCHANGÉ, byte pour byte.
  ecrireModulesDansDocument(layout, meta?.modules);
  emettreModuleChoisi(layout, ctx.areas); // ACAL1415 — le drapeau « choisi » suit le `moduleId` émis
  // CALX114 câblage — l'objectif d'optimisation SAISI (contrat CALX88, clé racine
  // `optimisation`) : sans cette ligne il ne quittait jamais la mémoire de l'optimiseur et
  // était perdu au rechargement. Aucun objectif saisi ⇒ aucune clé, document inchangé.
  ecrireOptimisationDansDocument(layout, ctx.documentRelu); // CALX114 câblage ; ACAL1970 — motifs des pans inchangés tels que lus
  // CALX22x câblage — la couche électrique s'écrit EN DERNIER, par son PROPRE crochet
  // d'export (`ecrireDansDocument`) : jamais une deuxième copie de sa logique ici — elle
  // gère seule la copie profonde et l'absence de la clé quand le document ne porte ni
  // organe ni cheminement. Sans couche fournie, `layout` repart inchangé (byte pour byte).
  const ecrit = meta?.coucheElectrique ? meta.coucheElectrique.ecrireDansDocument(layout) : layout;
  // ACAL31 — ce que l'atelier n'a pas changé repart tel qu'il a été LU.
  // ACAL193 — puis la provenance de l'épingle (après le repère relu : un déplacement à la
  // main l'emporte sur l'épingle du document).
  // `garderPanneauDesPans` en dernier : `modules[]` émis est connu.
  return garderPanneauDesPans(emettreProvenanceEpingle(reconcilierAvecDocumentRelu(ecrit, ctx), ctx), ctx.documentRelu as Parameters<typeof garderPanneauDesPans>[1]);
}

/** ACAL1415 — `geometry.moduleChoisi: true` seulement pour un pan CHOISI dont le `moduleId` émis est le sien ;
 *  sinon la clé est retirée (une géométrie relue verbatim ne garde jamais un choix défait). */
function emettreModuleChoisi(layout: SerializedLayout, areas: readonly PanAuChoix[]): void {
  for (const z of layout.zones) {
    const a = areas.find((p) => p.id === z.id);
    if (!z.geometry) continue;
    if (a?.moduleChoisi && z.geometry.moduleId && z.geometry.moduleId === a.moduleId) z.geometry.moduleChoisi = true;
    else delete z.geometry.moduleChoisi;
  }
}

/** ACAL307 — positions (et faces) d'une pose, sans les numéros : ce qui définit un pavage. */
function empreintePose(panels: unknown): string {
  return JSON.stringify(
    (Array.isArray(panels) ? panels : []).map((p: { cx?: number; cy?: number; face?: string }) => [p?.cx, p?.cy, p?.face ?? null]),
  );
}

/** ACAL307 — les pans dont la pose émise n'est PAS celle du document relu (pavés ou repavés
 *  dans la session), ou qui n'avaient aucune pose relue. */
function pansPavesDansLaSession(layout: SerializedLayout, ctx: Ctx): Set<string> {
  const relu = ctx.documentRelu;
  const zonesRelues = relu && Array.isArray(relu.zones) ? (relu.zones as Array<{ id?: string; geometry?: { panels?: unknown } }>) : [];
  const parId = new Map(zonesRelues.map((z) => [z.id, z]));
  const paves = new Set<string>();
  for (const z of layout.zones) {
    if (!z.geometry?.panels?.length) continue;
    const rz = parId.get(z.id);
    if (!rz?.geometry || empreintePose(rz.geometry.panels) !== empreintePose(z.geometry.panels)) paves.add(z.id);
  }
  return paves;
}

// ═══════════ ACAL31 — ALLER-RETOUR OCTET-IDENTIQUE ═══════════
/** Clés RACINE que l'atelier écrit lui-même ; toute autre clé relue est transmise telle quelle. */
const CLES_RACINE_ATELIER = new Set([
  'version', 'pin', 'outline', 'billKwh', 'zones', 'activeAreaId', 'result', 'scenario', 'panelWatt',
  'battery', 'source', 'devisId', 'shading12x24', 'shadeObstructions', 'choixConception', 'measurements', 'reperesChantier',
  'environment', 'exclusionZones', 'setbacksM', 'horizonProfile', 'scene', 'buildings', 'underlay', 'imageCapture',
  'poseSurfaces', 'consumption', 'modules', 'optimisation', 'motifsPansVides', 'electrical', 'parcelle', 'alleeTechnique',
  'pinSource', 'repereAcquitte', // ACAL193 — réémises par `emettreProvenanceEpingle`
  'freeMargins', // ACAL549 — réémise par `emettreMargesLibres` (retirée aux valeurs de l'étude)
  'plafondsNumerotation', 'memoireNumerotation', // suite ACAL1720 — réémises (ou retirées) par `numeroterDocument`, jamais recopiées telles quelles
]);
/** Clés de PAN que l'atelier écrit lui-même ; toute autre clé relue est transmise telle quelle. */
const CLES_PAN_ATELIER = new Set([
  'id', 'label', 'vertices', 'obstacles', 'roofType', 'pitchDeg', 'pitchSource', 'facingAzimuthDeg', 'facingManual', 'verrouille', 'existant', 'anneeMiseEnService', 'coupuresPavage', 'porteeEntrePieds', 'chassis', 'orientationChoisie', 'margeChoisie', 'fermeSousTable', 'contourOuvert',
  'neededPanels', 'neededAuto', 'geometry', 'buildingId', 'edges', 'result',
]);

/** Clés triées : le jsonb de PostgreSQL rend un objet dans un autre ordre que celui émis (ACAL1552). */
const clesTriees = (_k: string, x: unknown): unknown => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1))) : x);
export const memeJson = (a: unknown, b: unknown): boolean => JSON.stringify(a, clesTriees) === JSON.stringify(b, clesTriees);
const copieJson = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** ACAL367 / D-ACAL-VER2-1 — entrées d'ombrage (clés triées) et signature de la production émise (`result.signatureOmbrage`, aucune sans ombrage). */
const ombrageCanon = (d: Record<string, unknown>): string => JSON.stringify([d.horizonProfile ?? null, d.shading12x24 ?? null, d.shadeObstructions ?? null],
  (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1))) : x));
const signatureOmbrage = (d: Record<string, unknown>, c = ombrageCanon(d)): string | undefined => (c === '[null,null,null]' ? undefined
  : `fnv1a-${[...c].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 0x811c9dc5).toString(16)}`);

/**
 * ACAL31 — réconcilie le document émis avec le document RELU, sans rien inventer :
 *  - clés racine et de pan que l'atelier ne possède pas (pitchSuggestion, parcelle, …) :
 *    transmises telles quelles ;
 *  - repère (`pin`/`outline`) : celui du document tant que le pan actif n'a pas bougé ;
 *  - arêtes d'un pan dont ni la forme ni les arêtes saisies n'ont changé : celles du document
 *    (ni recalculées ni ajoutées) ;
 *  - `result` : celui du document tant qu'aucune géométrie de pan n'a changé ;
 *  - `modules[]` relu gardé quand aucun pan n'en désigne (catalogue du document intact).
 */
function reconcilierAvecDocumentRelu<T extends SerializedLayout>(layout: T, ctx: Ctx): T {
  const sortie = layout as unknown as Record<string, unknown>;
  const signature = signatureOmbrage(sortie); // D-ACAL-VER2-1 — la production émise porte la signature de son dérate
  if (signature && layout.result) Object.assign(layout.result, { signatureOmbrage: signature });
  const relu = ctx.documentRelu;
  if (!relu || typeof relu !== 'object') return layout;
  for (const [cle, valeur] of Object.entries(relu)) {
    if (!CLES_RACINE_ATELIER.has(cle) && !(cle in sortie)) sortie[cle] = copieJson(valeur);
  }
  const zonesRelues = Array.isArray(relu.zones) ? (relu.zones as Array<Record<string, unknown>>) : [];
  const parId = new Map(zonesRelues.filter((z) => z && typeof z.id === 'string').map((z) => [z.id as string, zoneLue(z)]));
  let geometriesIntactes = zonesRelues.length === layout.zones.length;
  for (const zone of layout.zones) {
    const rz = parId.get(zone.id);
    if (!rz) {
      geometriesIntactes = false;
      continue;
    }
    const z = zone as unknown as Record<string, unknown>;
    for (const [cle, valeur] of Object.entries(rz)) {
      if (!CLES_PAN_ATELIER.has(cle) && !(cle in z)) z[cle] = copieJson(valeur);
    }
    const formeIntacte = ['vertices', 'roofType', 'pitchDeg', 'facingAzimuthDeg'].every((k) => memeJson(z[k], rz[k]));
    const area = ctx.areas.find((a) => a.id === zone.id);
    const aretesSaisiesIntactes = memeJson(area?.edges ?? null, rz.edges ?? null);
    if (formeIntacte && aretesSaisiesIntactes) {
      if (Array.isArray(rz.edges)) z.edges = copieJson(rz.edges);
      else delete z.edges;
      garderBesoinRelu(z, rz, memeJson([poseAComparer(z.geometry), z.obstacles ?? []], [poseAComparer(rz.geometry), rz.obstacles ?? []])); } // ACAL2167 — document ancien sans geste : réémis tel quel
    if (!memeJson(z.geometry ?? null, rz.geometry ?? null) || ['pitchDeg', 'facingAzimuthDeg'].some((k) => typeof rz[k] === 'number' && z[k] !== rz[k])) geometriesIntactes = false; // ACAL366 — pente/azimut changés ⇒ production recalculée
  }
  // Repère : celui du document tant que le pan actif est celui relu, à la même forme.
  const actifRelu = parId.get(ctx.activeAreaId);
  const actif = layout.zones.find((z) => z.id === ctx.activeAreaId);
  if (relu.activeAreaId === ctx.activeAreaId && actifRelu && actif && memeJson(actif.vertices, actifRelu.vertices)) {
    if ('pin' in relu) sortie.pin = copieJson(relu.pin);
    if ('outline' in relu && !actif.contourOuvert && !actifRelu.contourOuvert) sortie.outline = copieJson(relu.outline); // lot 52 (b4)
  }
  const relue = geometriesIntactes && ombrageCanon(sortie) === ombrageCanon(relu) // ACAL367 — ombrage émis = relu, signature égale
    && (relu.result as { signatureOmbrage?: string } | null | undefined)?.signatureOmbrage === signature;
  if (relue && relu.result && typeof relu.result === 'object') sortie.result = copieJson(relu.result);
  for (const zone of relue ? layout.zones : []) { // ACAL355 — production de pan : celle LUE (ou aucune)
    const rz = parId.get(zone.id);
    if (rz && 'result' in rz) zone.result = copieJson(rz.result) as SerializedZone['result'];
    else delete zone.result;
  }
  const modulePose = layout.zones.some((z) => typeof z.geometry?.moduleId === 'string');
  if (!('modules' in sortie) && !modulePose && Array.isArray(relu.modules)) sortie.modules = copieJson(relu.modules);
  return layout;
}

/**
 * CAL76 — relit les quatre retraits de rive d'un layout sérialisé. Mêmes garde-fous que
 * `deserializeShading`/`deserializeMeasurements` : un JSON douteux (clé manquante, valeur
 * non finie, négative) ne casse jamais l'ouverture — `resolveSetbacks` renvoie des valeurs
 * saines (repli sur `PERIMETER_SETBACK_M` pour les trois retraits historiques, 0 pour le
 * joint). Renvoie `null` quand le document ne porte aucun `setbacksM` (documents
 * antérieurs à CAL76) : l'appelant garde alors `uniformSetbacks()`, comportement
 * strictement inchangé.
 */
export function deserializeSetbacksFromLayout(json: unknown): PerimeterSetbacks | null {
  const raw = (json as { setbacksM?: Partial<PerimeterSetbacks> } | null | undefined)?.setbacksM;
  if (!raw || typeof raw !== 'object') return null;
  return resolveSetbacks(raw);
}

/**
 * CALX119 — l'instant du soleil de SCÈNE (jour + heure AFFICHÉS), round-trip verbatim
 * (contrat CALX88, `scene{sunDay,sunHour}` de `roof_layout_v2.schema.json`). AUCUN calcul
 * n'en dépend (le contrat le dit) : ce n'est qu'un point de vue sauvegardé, jamais une
 * donnée d'ingénierie — donc jamais recalculé ici, seulement recopié.
 */
export interface ScenePoint {
  sunDay: number;
  sunHour: number;
}

/** Sérialise l'instant de scène courant. `sunDay`/`sunHour` non finis (ne devrait jamais
 *  arriver — `ctx` les garde toujours valides) ⇒ rien n'est émis, jamais une valeur
 *  inventée. */
export function serializeScene(sunDay: number, sunHour: number): { scene?: ScenePoint } {
  if (!Number.isFinite(sunDay) || !Number.isFinite(sunHour)) return {};
  return { scene: { sunDay, sunHour } };
}

/**
 * Relit l'instant de scène d'un layout sérialisé. Absent (document antérieur à
 * CALX88/CALX119) ou non exploitable ⇒ `null` : l'appelant garde alors le défaut
 * historique (solstice d'hiver, midi) — comportement d'aujourd'hui, jamais un jour deviné.
 */
export function deserializeSceneFromLayout(json: unknown): ScenePoint | null {
  const raw = (json as { scene?: { sunDay?: unknown; sunHour?: unknown } } | null | undefined)?.scene;
  const sunDay = raw?.sunDay;
  const sunHour = raw?.sunHour;
  if (typeof sunDay !== 'number' || !Number.isFinite(sunDay)) return null;
  if (typeof sunHour !== 'number' || !Number.isFinite(sunHour)) return null;
  return { sunDay, sunHour };
}

/**
 * Reconstruit la liste d'AreaRecord à partir d'un layout sérialisé. Les champs
 * dérivés (result/renderPlan) repartent à null — l'optimiseur les recalcule au
 * boot. C'est l'inverse de serializeLayout : round-trip = identité sur la géométrie
 * et le dimensionnement.
 */
export function deserializeLayout(json: SerializedLayout): AreaRecord[] {
  // CALX111 câblage — un dossier ROUVERT reprend SES numéros : la mémoire de l'atelier est
  // semée par ce que le document porte déjà (`n`, `rangee`, `numerotation`), sinon le
  // premier enregistrement suivant repartait de zéro et renumérotait tout le pan.
  // `absorberDocument` est idempotent et n'écrit RIEN dans le document.
  // R3 (visuel lot 7) — un document NEUF repart d'une mémoire vide : les pans portent des ids génériques
  // (`area-2`), un pan sans `n` ne réécrit pas la mémoire, et les numéros (et le plafond) d'un AUTRE
  // document ouvert avant dans la page déborderaient sur celui-ci. Seul appelant : `hydrateFromDevis`
  // (boot, une fois par page) ; les réhydratations de la session n'y passent pas.
  registreAtelier.oublier();
  registreAtelier.absorberDocument(json); // CALX111 câblage
  // CALX114 câblage — l'objectif d'optimisation du document rouvert repart dans
  // l'optimiseur (et un document sans objectif l'y REMET à « aucun objectif saisi »,
  // sinon celui du dossier précédent déborderait sur celui-ci).
  semerOptimisationDepuisDocument(json); // CALX114 câblage
  // CALX107 câblage — le calque de FOND que le document demande (clé racine `underlay`,
  // contrat CALX86) : mémorisé ici pour que la page hôte aille chercher son FICHIER et le
  // redonne au constructeur (l'atelier ne parle jamais à Django). Aucun `underlay` ⇒
  // « aucun fond », et la mémoire est remise à zéro.
  semerFondDepuisDocument(json); // CALX107 câblage
  const zones = Array.isArray(json?.zones) ? json.zones : [];
  // ACAL355 — la production enregistrée de CHAQUE pan (`zones[i].result.annualKwh`) d'abord ;
  // REPLI (document antérieur à ACAL355, total seul) : ACAL28, prorata du kWc. Jamais 0.
  const totalKwh = json?.result?.annualKwh;
  const totalKwc = json?.result?.kwc;
  const partEnregistree = (z: SerializedZone): number | undefined => {
    const propre = z.result?.annualKwh;
    if (typeof propre === 'number' && Number.isFinite(propre)) return propre;
    const kwc = z.geometry?.kwc;
    if (typeof totalKwh !== 'number' || !Number.isFinite(totalKwh) || typeof totalKwc !== 'number' || !(totalKwc > 0)) {
      return undefined;
    }
    if (typeof kwc !== 'number' || !Number.isFinite(kwc)) return undefined;
    return (totalKwh * kwc) / totalKwc;
  };
  return zones.map((z) => ({
    id: z.id,
    label: z.label,
    vertices: (z.vertices ?? []).map(([lng, lat]) => [lng, lat] as LngLat),
    obstacles: (z.obstacles ?? []).map((o) => ({
      id: o.id,
      centerLng: o.centerLng,
      centerLat: o.centerLat,
      lengthM: o.lengthM,
      widthM: o.widthM,
      ...(o.type ? { type: o.type } : {}), // PV61 — le type survit au round-trip
      ...(o.heightM != null ? { heightM: o.heightM } : {}), // CAL66 — round-trip verbatim
      ...(o.provenance ? { provenance: o.provenance } : {}), // CAL72 — round-trip verbatim
      ...champsFormeObstacle(o), // CALX103/CALX104 — la forme survit au round-trip
    })),
    // F2 (fondateur 26/08/2026) — une zone posée par le SERVEUR depuis le tracé du
    // client n'écrit PAS ces trois champs : personne n'a mesuré ce toit, et un champ
    // écrit dans le layout descend jusqu'à l'annexe « paramètres du site » de la
    // proposition CLIENT (voir apps/ventes/services.zone_toit_depuis_contour). L'écran,
    // lui, a besoin d'une valeur pour calculer : il applique donc SES propres valeurs
    // de zone vierge — les MÊMES que `newAreaRecord()` dans roof-tool-pro11.ts — là où
    // elles sont visiblement modifiables. Un layout sérialisé par le builder porte
    // TOUJOURS les trois clés, donc ce repli ne change rien pour un dossier enregistré.
    roofType: z.roofType ?? 'flat',
    pitchDeg: z.pitchDeg ?? 22,
    // ACAL252 — la provenance de la pente revient telle quelle (copie profonde).
    ...(z.pitchSource && typeof z.pitchSource === 'object' && !Array.isArray(z.pitchSource)
      ? { pitchSource: JSON.parse(JSON.stringify(z.pitchSource)) as Record<string, unknown> }
      : {}),
    facingAzimuthDeg: z.facingAzimuthDeg ?? 180,
    facingManual: z.facingManual,
    ...emettreSensChoisi(z.orientationChoisie), ...emettreMargeChoisie(z.margeChoisie), // lot 21 — une valeur inconnue n'est pas reposée
    ...(z.fermeSousTable === true ? { fermeSousTable: true } : {}), // lot 21 (R1)
    ...(z.verrouille === true ? { verrouille: true } : {}), ...emettreCoupures(z.coupuresPavage), ...emettrePortee(z.porteeEntrePieds), ...emettreChassis(z.chassis), ...(z.existant === true ? { existant: true, anneeMiseEnService: Number.isInteger(z.anneeMiseEnService) ? z.anneeMiseEnService : null } : {}), // ACAL520, ACAL510
    // ACAL2167 (D-ACAL-318) — un document ancien porte encore un nombre sur un pan automatique : lu sans effet, il est
    // recalculé à l'ouverture. Seul un nombre choisi à la main est repris.
    neededPanels: z.neededAuto ? 0 : z.neededPanels ?? 0,
    neededAuto: z.neededAuto,
    result: null,
    renderPlan: null,
    // CAL59 — round-trip verbatim (absent = bâtiment unique, comportement historique).
    ...(z.buildingId ? { buildingId: z.buildingId } : {}),
    // CAL57 — round-trip verbatim ; un document sans arêtes n'en gagne aucune ici (elles
    // sont recalculées à la sérialisation SUIVANTE, pas devinées à la lecture).
    ...(z.edges && z.edges.length ? { edges: z.edges } : {}),
    // CALX109/CALX110 câblage — le MODÈLE posé sur ce pan revient tel quel
    // (`geometry.moduleId`, contrat CALX82) : sans cette ligne, rouvrir un dossier reposait
    // tout le site sur le module par défaut et le kWc enregistré cessait d'être reproductible.
    // Absent ⇒ aucun champ ajouté, pan identique à celui d'aujourd'hui.
    ...(typeof z.geometry?.moduleId === 'string' && z.geometry.moduleId.trim()
      ? { moduleId: z.geometry.moduleId.trim(), ...(z.geometry.moduleChoisi === true ? { moduleChoisi: true } : {}) } // ACAL1415
      : {}),
    // ACAL28 — la géométrie ENREGISTRÉE du pan (copie profonde) : réémise verbatim tant que
    // le pan n'est pas actif, reposée à ses positions quand on le charge.
    ...(z.geometry && typeof z.geometry === 'object' && Array.isArray(z.geometry.panels)
      ? { geometrieEnregistree: JSON.parse(JSON.stringify(z.geometry)) as SerializedZoneGeometry }
      : {}),
    ...(partEnregistree(z) !== undefined ? { annualKwhEnregistre: partEnregistree(z) } : {}),
  }));
}

/**
 * ACAL28 — la géométrie VIVANTE du pan actif, telle que `serializeLayout` l'écrirait (une
 * seule source : on sérialise et on lit la zone active). Capturée par l'atelier quand on
 * QUITTE un pan, pour que ce pan soit ensuite réémis et reposé à SES positions.
 */
export function geometrieZoneActive(ctx: Ctx, meta?: SerializeMeta): SerializedZoneGeometry | null {
  const zone = serializeLayout(ctx, null, meta).zones.find((z) => z.id === ctx.activeAreaId);
  return zone?.geometry ? (JSON.parse(JSON.stringify(zone.geometry)) as SerializedZoneGeometry) : null;
}

/** Lot 69 (reprise) — l'empreinte de la POSE vivante du pan actif : sa géométrie telle que l'enregistrement l'écrirait,
 *  sans ce qui vient d'ailleurs que les panneaux (accès solaire, table d'ombrage, fournis par l'ombrage). Deux empreintes
 *  égales = mêmes panneaux, même sens, même famille, même module, mêmes centres. null sans pose. */
export function empreintePoseVivante(geo: SerializedZoneGeometry | null | undefined): string | null {
  if (!geo) return null;
  const { solarAccess: _sa, shadeTable: _st, ...pose } = geo;
  void _sa; void _st;
  return JSON.stringify(pose);
}

/** Lot 69 (reprise) — la pose vivante est-elle ENCORE EXACTEMENT celle rejouée depuis le document ? Vrai seulement si le
 *  marqueur posé à la fin du rejeu est toujours là (aucun chemin de re-pavage passé) ET égal à l'empreinte d'aujourd'hui. */
export function poseVivanteIntacte(ctx: Pick<Ctx, 'poseRejouee'>, geo: SerializedZoneGeometry | null | undefined): boolean {
  return ctx.poseRejouee != null && ctx.poseRejouee === empreintePoseVivante(geo);
}

/** ACAL1916 — « Voir » un pan : vrai quand le pan actif est EXACTEMENT ce que le document porte déjà (forme, réglages,
 *  nombre, pose), donc quitter ce pan n'a rien à réécrire. Faux dès qu'une valeur diffère ou qu'aucune pose n'est enregistrée. */
export function selectionSansChangement(
  a: Pick<AreaRecord, 'vertices' | 'obstacles' | 'roofType' | 'pitchDeg' | 'facingAzimuthDeg' | 'facingManual' | 'neededPanels' | 'neededAuto' | 'geometrieEnregistree'>,
  vif: Pick<AreaRecord, 'vertices' | 'obstacles' | 'roofType' | 'pitchDeg' | 'facingAzimuthDeg' | 'facingManual' | 'neededPanels' | 'neededAuto'>,
  geo: SerializedZoneGeometry | null,
  poseIntacte?: boolean,
): boolean {
  if (!a.geometrieEnregistree || !geo) return false;
  if (poseIntacte === true) {
    // Lot 69 (reprise) — la pose vivante est ENCORE EXACTEMENT celle rejouée depuis le document (empreinte prise à la fin du
    // rejeu, égale à celle d'aujourd'hui, aucun chemin de re-pavage passé entre-temps) : « Voir » ne la compare plus à la pose
    // re-dérivée (ses numéros, ses centres peuvent différer du document sans que rien n'ait changé) mais à ses ENTRÉES.
    // Dans le doute l'appelant passe faux : la comparaison complète ci-dessous, et la pose est capturée telle qu'elle est.
    const auto = a.neededAuto === true && vif.neededAuto === true;
    const entrees: ReadonlyArray<keyof typeof vif> = ['vertices', 'obstacles', 'roofType', 'pitchDeg', 'facingAzimuthDeg', 'facingManual', 'neededAuto', ...(auto ? [] : ['neededPanels' as const])];
    const saved = a.geometrieEnregistree;
    return entrees.every((k) => memeJson(a[k] ?? null, vif[k] ?? null))
      && (['azimuthDeg', 'tiltDeg', 'mode'] as const).every((k) => memeJson(saved[k] ?? null, geo[k] ?? null))
      && (typeof saved.moduleId !== 'string' || saved.moduleId === geo.moduleId); // un modèle CHOISI depuis l'enregistrement est un changement d'entrée
  }
  const cles = (['vertices', 'obstacles', 'roofType', 'pitchDeg', 'facingAzimuthDeg', 'facingManual', 'neededPanels', 'neededAuto'] as const)
    .filter((k) => k !== 'neededPanels' || !(a.neededAuto && vif.neededAuto)); // ACAL2167 — automatique des deux côtés : le nombre se re-dérive
  // Lot 69 (reprise) — hors pose intacte, TOUTE la pose compte (famille, sens, mode, module, origine… pas seulement nombre,
  // centres et angles) : une famille changée à centres égaux était sinon gardée à l'ancienne. Tables d'ombrage / accès solaire
  // relus restent ceux du document (hors empreinte).
  return cles.every((k) => memeJson(a[k] ?? null, vif[k] ?? null)) && empreintePoseVivante(a.geometrieEnregistree) === empreintePoseVivante(geo);
}

// ═══════════ PV19 — HYDRATATION DEPUIS UN DEVIS ═══════════
// Un devis EXISTANT porte déjà un design (le layout sérialisé) et une CIBLE commerciale
// (le nombre de panneaux vendus). Repartir de la facture serait un contresens : le devis
// fait foi. `hydrateFromDevis` est le jumeau PUR de `hydrateFromLead` — aucun effet de
// bord, aucun fetch — et le boot lead reste INCHANGÉ quand `hydrate.devis` est absent.

/** Payload devis minimal consommé par l'hydratation (tout est optionnel). */
export interface DevisPayload {
  id?: string | number | null;
  /** Géométrie du devis : le layout sérialisé s'il existe, sinon un repère lead-like. */
  geometrie?: {
    roof_layout?: SerializedLayout | null;
    roof_point?: { lat: number; lng: number } | null;
    roof_outline?: Array<[number, number]> | null;
  } | null;
  /** Cible commerciale : ce qui a été VENDU (panneaux, puissance unitaire, scénario). */
  cible?: {
    panneaux?: number | null;
    panel_watt?: number | null;
    scenario?: LayoutScenario | null;
  } | null;
  /**
   * CAL37 — ce document porte-t-il une cible VENDUE ? `false` UNIQUEMENT pour un
   * document qui n'a aucun devis derrière lui (un calepinage autonome, contrat
   * `calepinage_design_context.json` : « LA CIBLE N'EST JAMAIS INVENTÉE », `cible`
   * vaut alors `null`). ABSENT ⇒ `true` ⇒ comportement devis/AO strictement
   * inchangé : là, une cible vide est une CIBLE VENDUE DE ZÉRO (L2, incident
   * DEV-202608-0016) et l'optimiseur ne pose RIEN. Sur un calepinage sans devis,
   * il n'y a rien de vendu du tout : l'optimiseur doit travailler librement,
   * exactement comme pour un lead sans facture.
   */
  cibleVendue?: boolean;
  fullName?: string;
  phone?: string;
  city?: string;
  [k: string]: unknown;
}

// ═══════════ CALX254 — RÉ-HYDRATATION DE LA CONSOMMATION ═══════════
// Contrepartie de `serializeConsumption` (CALX253) : relit `consumption` (CALX251) d'un
// layout sérialisé et rend les six champs `Ctx` qu'il repeuple. Mêmes garde-fous que
// `deserializeSetbacksFromLayout`/`deserializeSceneFromLayout` : un JSON douteux (longueur de
// courbe ≠ 24, facteur non fini, appareil sans `kind`/`dailyKwh`) est ASSAINI plutôt que de
// casser l'hydratation — jamais une exception. Bloc `consumption` absent (document antérieur
// à CALX251, ou atelier jamais ouvert) ⇒ l'état par défaut d'AUJOURD'HUI : `consCurve` vide,
// `consAppliances` vide, `consHandEdited`/`consSeasonal` à `false`, `consSummerFactor`/
// `consWinterFactor` à `null` (l'appelant garde SON propre réglage par défaut — dupliquer ici
// le 1,3/0,9 de `roof-tool-pro11.ts` serait une seconde source de vérité, jamais une courbe
// PARTIELLE ni un facteur inventé, D-CALX 7).

/** Les six champs `Ctx` que le bloc `consumption` (CALX251) repeuple. */
export interface ConsumptionHydration {
  consCurve: HourlyCurve;
  consHandEdited: boolean;
  consAppliances: Appliance[];
  consSeasonal: boolean;
  /** `null` = non renseigné dans le document : l'appelant garde SON défaut. */
  consSummerFactor: number | null;
  /** `null` = non renseigné dans le document : l'appelant garde SON défaut. */
  consWinterFactor: number | null;
}

/**
 * CALX254 — relit le bloc `consumption` d'un layout sérialisé (ou déjà le bloc brut) et rend
 * les six champs `Ctx` qu'il repeuple. Utilisée par `hydrateFromDevis` ET `hydrateFromLead` :
 * les DEUX chemins d'hydratation lisent la MÊME fonction, jamais une seconde logique dupliquée.
 */
export function deserializeConsumptionFromLayout(json: unknown): ConsumptionHydration {
  const defaut: ConsumptionHydration = {
    consCurve: emptyCurve(),
    consHandEdited: false,
    consAppliances: [],
    consSeasonal: false,
    consSummerFactor: null,
    consWinterFactor: null,
  };
  const raw = ((json as { consumption?: unknown } | null | undefined)?.consumption ?? null) as {
    courbe24?: unknown;
    saisons?: { ete?: unknown; hiver?: unknown } | null;
    appareils?: unknown;
    methode?: unknown;
  } | null;
  if (!raw || typeof raw !== 'object') return defaut;

  const courbe24 =
    Array.isArray(raw.courbe24) && raw.courbe24.length === 24
    && raw.courbe24.every((v) => typeof v === 'number' && Number.isFinite(v))
      ? (raw.courbe24 as number[]).slice()
      : emptyCurve();

  const appareils: Appliance[] = Array.isArray(raw.appareils)
    ? (raw.appareils as Array<Record<string, unknown>>)
        .filter((a) => a && typeof a.kind === 'string' && typeof a.dailyKwh === 'number' && Number.isFinite(a.dailyKwh))
        .map((a) => ({
          kind: a.kind as string,
          label: typeof a.label === 'string' ? a.label : '',
          dailyKwh: a.dailyKwh as number,
          startHour: typeof a.startHour === 'number' && Number.isFinite(a.startHour) ? a.startHour : 0,
          endHour: typeof a.endHour === 'number' && Number.isFinite(a.endHour) ? a.endHour : 24,
          billing: a.billing === 'inBill' ? ('inBill' as const) : ('onTop' as const),
        }))
    : [];

  const eteBrut =
    raw.saisons && typeof raw.saisons.ete === 'number' && Number.isFinite(raw.saisons.ete) ? raw.saisons.ete : null;
  const hiverBrut =
    raw.saisons && typeof raw.saisons.hiver === 'number' && Number.isFinite(raw.saisons.hiver) ? raw.saisons.hiver : null;
  // La modulation saisonnière est PAIRE (comme à l'écriture, `serializeConsumption` : elle
  // n'est publiée que si LES DEUX facteurs sont finis) : un facteur non fini ne doit jamais
  // laisser l'AUTRE survivre seul — sinon `consSeasonal === false` mentirait en gardant un
  // `consWinterFactor` chiffré. Les deux valent null dès que l'un des deux est douteux.
  const seasonPaireValide = eteBrut != null && hiverBrut != null;
  const ete = seasonPaireValide ? eteBrut : null;
  const hiver = seasonPaireValide ? hiverBrut : null;

  return {
    consCurve: courbe24,
    // La courbe éditée à la main PRIME (CALX253) : `methode === 'courbe'` est la seule marque
    // fiable de `ctx.consHandEdited` — un document sans `consumption` (defaut ci-dessus) laisse
    // ce champ à `false`, exactement l'état d'un atelier jamais ouvert.
    consHandEdited: raw.methode === 'courbe',
    consAppliances: appareils,
    consSeasonal: seasonPaireValide,
    consSummerFactor: ete,
    consWinterFactor: hiver,
  };
}

// ═══════════ ACAL26 — LES COUCHES DU DOCUMENT RELUES AU BOOT ═══════════
// Cinq clés du document existaient en écriture SANS lecteur au boot : surfaces de pose,
// environnement, matrice d'ombrage enregistrée, provenance de la consommation et couche
// électrique. Rouvrir puis « Enregistrer » sans geste les effaçait (live ATL-01/04/05/06).
// `lireCouchesDocument` les relit avec les lecteurs EXISTANTS (jamais réécrits) ; les DEUX
// boots (devis et lead) les rendent, et `hydratation.ts::appliquerHydratationAuCtx` est la
// SEULE fonction qui les pose dans le ctx.

/** Provenance déclarative du bloc `consumption` (contrat `$defs/consumption.source`). */
export interface SourceConsommation {
  origine: string;
  saisi_le: string;
  bareme?: string; // ACAL311 — « societe » quand les kWh viennent du serveur
}

/** ACAL26 — les couches du document que le boot relit en plus des zones. */
export interface CouchesDocument {
  /** `poseSurfaces[]` relues par `lireSurfacesPose` (vide sans clé). */
  surfacesPose: SurfacePose[];
  /** `environment[]` relu par `deserializeEnvironment` (vide sans clé). */
  environment: EnvironmentObject[];
  /** `shading12x24` ENREGISTRÉE (`deserializeShading`), ou null. */
  shading12x24: number[][] | null;
  /** ACAL27 — ombres tracées relues (`deserializeShadeObstructions`) : celles que l'atelier
   *  sait recalculer, et les autres, transmises telles quelles. */
  shadeObstructions: ShadeObstruction[];
  shadeObstructionsNonLues: Array<Record<string, unknown>>;
  /** ACAL29 — choix de conception épinglés relus, ou null (aucun choix épinglé). */
  choixConception: ChoixConceptionLu | null;
  /** ACAL30 — le catalogue `modules[]` du document relu (copie) : fusionné en lecture
   *  seule au catalogue de la société pour qu'un produit archivé reste résoluble. */
  modulesDuDocument: Array<Record<string, unknown>>;
  /** ACAL31 — le document RELU tel quel (copie profonde), ou null : source des valeurs que
   *  l'atelier réémet sans geste (repère, résultat, arêtes, clés qu'il ne possède pas). */
  documentRelu: Record<string, unknown> | null;
  /** `consumption.source` relue telle quelle, ou null (aucun bloc / provenance illisible). */
  consSource: SourceConsommation | null;
  /** `electrical` relu par `lireCoucheElectrique`, ou null quand le document n'en porte pas. */
  electrical: DocumentElectrique | null;
}

/** ACAL26 — relit les cinq couches d'un document (ou `null` : tout vide). PURE. */
export function lireCouchesDocument(json: unknown): CouchesDocument {
  const doc = (json && typeof json === 'object' ? json : null) as Record<string, unknown> | null;
  const brutSource = (doc?.consumption as { source?: unknown } | null | undefined)?.source as
    | { origine?: unknown; saisi_le?: unknown; bareme?: unknown }
    | null
    | undefined;
  const consSource =
    brutSource && typeof brutSource.origine === 'string' && typeof brutSource.saisi_le === 'string'
      ? { origine: brutSource.origine, saisi_le: brutSource.saisi_le,
          ...(typeof brutSource.bareme === 'string' ? { bareme: brutSource.bareme } : {}) } // ACAL311
      : null;
  let electrical: DocumentElectrique | null = null;
  if (doc && doc.electrical && typeof doc.electrical === 'object') {
    const lu = lireCoucheElectrique(doc);
    electrical = { equipements: lu.equipements, cheminements: lu.cheminements };
  }
  return {
    surfacesPose: lireSurfacesPose(doc),
    environment: doc && Array.isArray(doc.environment) ? deserializeEnvironment(doc) : [],
    shading12x24: doc ? deserializeShading(doc.shading12x24 ?? null) : null,
    ...(() => {
      const ombres = deserializeShadeObstructions(doc);
      return { shadeObstructions: ombres.lues, shadeObstructionsNonLues: ombres.nonLues };
    })(),
    choixConception: lireChoixConception(doc),
    documentRelu: doc ? (JSON.parse(JSON.stringify(doc)) as Record<string, unknown>) : null,
    modulesDuDocument: doc && Array.isArray(doc.modules)
      ? (JSON.parse(JSON.stringify(doc.modules)) as Array<Record<string, unknown>>).filter((m) => m && typeof m === 'object')
      : [],
    consSource,
    electrical,
  };
}

/** Ce que l'hydratation devis rend au boot (rien n'est appliqué ici). */
export interface DevisHydration extends ConsumptionHydration, CouchesDocument {
  /** Contour lng/lat de la zone ACTIVE (vide si seul un pin est disponible). */
  vertices: LngLat[];
  /** Centre de vol lng/lat, ou null. */
  center: LngLat | null;
  contact: { name?: string; phone?: string; city?: string };
  /** Zones reconstruites depuis `roof_layout`, ou null si le devis n'en porte pas. */
  zones: AreaRecord[] | null;
  /** Id de zone active du layout, ou null. */
  activeAreaId: string | null;
  /** Nombre de panneaux VENDU : impose la cible de l'optimiseur (null si absent). */
  neededPanels: number | null;
  /** false dès qu'une cible est imposée : le devis pilote, pas la facture. */
  neededAuto: boolean;
  /** CAL37 — le document porte-t-il une cible VENDUE ? (voir `DevisPayload.cibleVendue`) */
  cibleVendue: boolean;
  /** Puissance unitaire vendue (W), ou null. */
  panelWatt: number | null;
  scenario: LayoutScenario | null;
  devisId: string | number | null;
}

/** Entier positif, ou null (une cible de 0/−3/NaN panneaux n'impose rien). */
function positiveInt(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

/**
 * PV19 — Reconstruit l'état de départ du builder à partir d'un DEVIS. Deux chemins :
 *  1. `geometrie.roof_layout` présent → les zones sont reconstruites par
 *     `deserializeLayout` (le design du devis, à l'identique) ;
 *  2. sinon → repli exactement lead-like (pin / contour), pour qu'un devis sans design
 *     ouvre quand même la bonne toiture.
 * Dans les DEUX cas, la CIBLE du devis (`cible.panneaux`) devient le besoin IMPOSÉ
 * (`neededAuto = false`) : c'est le nombre vendu qui pilote l'optimiseur, jamais la
 * facture. PURE : aucun effet de bord, l'appelant applique le résultat.
 */
export function hydrateFromDevis(devis: DevisPayload | null | undefined): DevisHydration {
  const empty: DevisHydration = {
    vertices: [],
    center: null,
    contact: {},
    zones: null,
    activeAreaId: null,
    neededPanels: null,
    neededAuto: true,
    panelWatt: null,
    scenario: null,
    devisId: null,
    cibleVendue: true,
    ...deserializeConsumptionFromLayout(null), // CALX254
    ...lireCouchesDocument(null), // ACAL26
  };
  if (!devis) return empty;

  const geo = devis.geometrie ?? null;
  const layout = geo?.roof_layout ?? null;
  let zones: AreaRecord[] | null = null;
  let activeAreaId: string | null = null;
  let vertices: LngLat[] = [];
  let center: LngLat | null = null;

  if (layout && Array.isArray(layout.zones) && layout.zones.length) {
    zones = deserializeLayout(layout);
    const wanted = typeof layout.activeAreaId === 'string' ? layout.activeAreaId : null;
    const active = zones.find((z) => z.id === wanted) ?? zones[0];
    activeAreaId = active?.id ?? null;
    vertices = active ? active.vertices.map(([lng, lat]) => [lng, lat] as LngLat) : [];
    const pin = layout.pin;
    if (pin && Number.isFinite(pin.lat) && Number.isFinite(pin.lng)) center = [pin.lng, pin.lat];
  }
  if (!vertices.length || !center) {
    // Repli lead-like : le devis n'a pas (encore) de design, ou pas de pin.
    const seed = hydrateFromLead({ roof_point: geo?.roof_point ?? null, roof_outline: geo?.roof_outline ?? null });
    // Lot 66 (H813-1) — un document qui porte déjà une pose (surface de pose seule, sans pan) n'est jamais repavé
    // depuis le tracé client : il se rouvre tel qu'enregistré.
    if (!vertices.length && !documentPorteUnePose(layout)) vertices = seed.vertices;
    if (!center) center = seed.center ?? (vertices.length ? centroidOf(vertices) && ([centroidOf(vertices)!.lng, centroidOf(vertices)!.lat] as LngLat) : null);
  }

  const contact: { name?: string; phone?: string; city?: string } = {};
  if (typeof devis.fullName === 'string' && devis.fullName.trim()) contact.name = devis.fullName.trim();
  if (typeof devis.phone === 'string' && devis.phone.trim()) contact.phone = devis.phone.trim();
  if (typeof devis.city === 'string' && devis.city.trim()) contact.city = devis.city.trim();

  const neededPanels = positiveInt(devis.cible?.panneaux);
  const panelWatt = positiveInt(devis.cible?.panel_watt);
  const scenario = devis.cible?.scenario ?? null;
  return {
    vertices,
    center,
    contact,
    zones,
    activeAreaId,
    neededPanels,
    // Une cible vendue IMPOSE le besoin ; sans cible, on laisse la facture décider.
    neededAuto: neededPanels == null,
    panelWatt,
    scenario,
    devisId: devis.id ?? null,
    // ABSENT ⇒ true : un appelant qui ne connaît pas ce drapeau (devis, AO) garde
    // EXACTEMENT le comportement d'avant.
    cibleVendue: devis.cibleVendue !== false,
    // CALX254 — la consommation affinée voyage avec le design du devis (contrat CALX251),
    // comme les zones ci-dessus ; document sans `consumption` ⇒ l'état par défaut.
    ...deserializeConsumptionFromLayout(layout),
    // ACAL26 — surfaces de pose, environnement, matrice d'ombrage, provenance de la
    // consommation et couche électrique : relues ici, appliquées par
    // `hydratation.ts::appliquerHydratationAuCtx` (une seule fonction, deux boots).
    ...lireCouchesDocument(layout),
  };
}

/**
 * W113 — Sème le contour/pin de la zone active depuis un payload lead. Renvoie le
 * contour lng/lat à appliquer (vide si seul un pin est disponible) + le centre de
 * vol. PURE (aucun effet de bord) : le boot consomme le résultat pour poser
 * vertices/centroid/flyTo. Les coordonnées lead sont en [lat,lng] (convention CRM)
 * et sont converties en [lng,lat] (convention MapLibre/builder).
 */
export function hydrateFromLead(lead: LeadPayload | null | undefined): {
  vertices: LngLat[];
  center: LngLat | null;
  contact: { name?: string; phone?: string; city?: string };
} & ConsumptionHydration & CouchesDocument {
  const empty = {
    vertices: [] as LngLat[],
    center: null as LngLat | null,
    contact: {},
    ...deserializeConsumptionFromLayout(null), // CALX254
    ...lireCouchesDocument(null), // ACAL26
  };
  if (!lead) return empty;
  // AP-F1 (fondateur 26/08/2026) — UN SEUL validateur de contour : avant ce correctif,
  // cette fonction ré-implémentait son propre filtre et n'acceptait QUE la forme
  // `[lat, lng]`, alors que `referenceContourRing` (plus bas dans ce fichier) accepte
  // déjà les DEUX formes RÉELLES de `Lead.roof_outline` (`[lat, lng]` du webhook ET
  // `{lat, lng}` de l'import/saisie manuelle), avec le MÊME bornage. La divergence
  // faisait qu'un contour `{lat, lng}` se dessinait comme calque passif de référence
  // (referenceContourRing l'acceptait) mais ne semait AUCUNE zone éditable — les
  // panneaux n'apparaissaient jamais tant que le commercial ne retraçait pas le toit
  // à la main. Sortie IDENTIQUE à avant pour la forme tuple (même conversion
  // [lat,lng] → [lng,lat], même règle ≥ 3 sommets valides, même bornage).
  // ACAL251 — un contour que le serveur dit inutilisable (repère hors du toit) n'ensemence aucun pan.
  const ring = lead.contour_utilisable === false ? null : referenceContourRing(lead.roof_outline);
  const vertices: LngLat[] = ring ?? [];
  let center: LngLat | null = null;
  const pt = lead.roof_point;
  if (pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lng)) {
    center = [pt.lng, pt.lat];
  } else {
    center = centroidOf(vertices) ? ([centroidOf(vertices)!.lng, centroidOf(vertices)!.lat] as LngLat) : null;
  }
  const contact: { name?: string; phone?: string; city?: string } = {};
  if (typeof lead.fullName === 'string' && lead.fullName.trim()) contact.name = lead.fullName.trim();
  if (typeof lead.phone === 'string' && lead.phone.trim()) contact.phone = lead.phone.trim();
  if (typeof lead.city === 'string' && lead.city.trim()) contact.city = lead.city.trim();
  // CALX254 — un lead PEUT porter un `roof_layout` (calepinage autonome sans devis, CAL37) ;
  // `LeadPayload` ne le type pas explicitement (son index `[k: string]: unknown` le tolère
  // déjà), donc on le lit défensivement ici. Un lead d'aujourd'hui n'en porte aucun ⇒ l'état
  // par défaut, exactement le comportement historique.
  const layoutLead = (lead as { roof_layout?: unknown }).roof_layout;
  return {
    vertices,
    center,
    contact,
    ...deserializeConsumptionFromLayout(layoutLead),
    ...lireCouchesDocument(layoutLead), // ACAL26 — mêmes couches que le boot devis
  };
}

/** Un point du contour brut, TEL QUE rencontré en base : `[lat, lng]` (le
 *  webhook) ou `{lat, lng}` (import/saisie manuelle) — les DEUX formes que
 *  `Lead.roof_outline` porte réellement. */
export type RawContourPoint = [number, number] | { lat: number; lng: number };

/** Borne lat/lng STRICTE — MÊME predicat que `borne()` de traceToit.js (côté
 *  ERP, frontend/src/features/crm/workspace/traceToit.js) : dupliqué ici
 *  (les deux packages ne partagent aucun module — apps/web et frontend/ sont
 *  deux builds distincts) mais avec la MÊME formule, jamais une version plus
 *  permissive qui accepterait ce que l'ERP refuse. Toute divergence future
 *  entre les deux doit se lire comme un bug, pas une variation voulue. */
function coordonneeValide(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && lat >= -90 && lat <= 90
    && Number.isFinite(lng) && lng >= -180 && lng <= 180;
}

/**
 * L-MAP (fondateur 26/08/2026 : « i want it visible on the map in the 3D
 * layouter ») — le contour ORIGINAL dessiné par le client, en `[lng, lat]` ×
 * n, prêt pour un calque GÉO-RÉFÉRENCÉ passif (`roof-tool-pro11.ts`, source
 * `rp9-ref-contour`). MÊME validation que `normaliserContour` (traceToit.js,
 * ERP) — les DEUX formes de points (`[lat, lng]` ET `{lat, lng}`) et le MÊME
 * bornage lat ∈ [-90, 90] / lng ∈ [-180, 180], jamais une version plus
 * permissive : un contour que l'écran hôte refuse (légende/bascule absentes)
 * ne doit JAMAIS dessiner un polygone orphelin, sans bascule pour le masquer,
 * sur la carte. Usage différent de `hydrateFromLead`/`vertices` ci-dessus
 * (qui SÈMENT la zone active éditable) : celui-ci reste une trace PERMANENTE
 * et NON ÉDITABLE, distincte du calepinage courant même après une édition.
 * `null` sans contour exploitable (< 3 sommets valides) — jamais un tableau
 * vide qui dessinerait un polygone dégénéré, jamais un contour deviné.
 */
export function referenceContourRing(brut: RawContourPoint[] | null | undefined): LngLat[] | null {
  if (!Array.isArray(brut)) return null;
  const ring: LngLat[] = [];
  for (const p of brut) {
    let lat: number;
    let lng: number;
    if (Array.isArray(p) && p.length >= 2) {
      lat = Number(p[0]);
      lng = Number(p[1]);
    } else if (p && typeof p === 'object') {
      lat = Number((p as { lat?: unknown }).lat);
      lng = Number((p as { lng?: unknown }).lng);
    } else {
      continue;
    }
    if (coordonneeValide(lat, lng)) ring.push([lng, lat]);
  }
  return ring.length >= 3 ? ring : null;
}

/** CAL69 — relit les zones d'exclusion d'un document d'atelier. Accepte soit le layout
 *  complet (lit `.exclusionZones`), soit déjà le tableau brut. JSON douteux ⇒ tableau
 *  vide, jamais une exception — même esprit que `deserializeMeasurements`. */
export function deserializeExclusionZonesFromLayout(json: unknown): ExclusionZone[] {
  const raw = (json as { exclusionZones?: unknown } | null | undefined)?.exclusionZones ?? json;
  return deserializeExclusionZones(raw);
}
