/**
 * CAL84 — statistiques PAR PAN (modules, kWc, orientation, pente, surface utile, taux
 * d'occupation), totalisées par bâtiment (CAL59) puis par site. Géométrie PURE (aucun
 * Three, aucun DOM) : toutes les colonnes sont CALCULÉES depuis la géométrie/le résultat
 * déjà connus — rien n'est saisi ici, rien n'est inventé.
 */
import { CELLULE_SURFACE_REFUSEE, geodesicAreaM2, MOTIF_SURFACE_REFUSEE, motifSurfacesRefusees, PANEL_LENGTH_M, PANEL_WIDTH_M, SURFACE_TOIT_MAX_M2, surfaceToitRefusee } from '../../lib/roof';
// CALX126 — formatage FR + échappement partagés (chaînes pures : ce module reste sans DOM).
import { esc as escHtml, fmt } from './dom';
import { type AreaResult } from '../../lib/roofAreas';
import { NORTH_FACING_OFFSOUTH_DEG, NORTH_FACING_TOLERANCE_DEG } from '../../lib/estimatorBrainV3';
import { type AreaRecord } from './types';
// CALX110 — le kWc d'un pan vient de SON module, et la mention « plusieurs modèles »
// est prononcée par la seule fonction qui sait la prononcer (`moduleSelect.ts`).
import {
  kwcDuPan,
  syntheseModules,
  type ModuleDocument,
  type SyntheseModules,
} from './moduleSelect';
import { motModules } from './affichageErp';
import { compte } from './accord';

/** Surface au sol (m²) d'UN panneau — même constante physique que le reste de l'outil
 *  (PANEL_LENGTH_M × PANEL_WIDTH_M). Sert à CALCULER le taux d'occupation, jamais à
 *  dimensionner un pavage. */
export const PANEL_FOOTPRINT_M2 = PANEL_LENGTH_M * PANEL_WIDTH_M;

/** E110-7 — pan en pente tourné vers le nord : le solveur n'y propose aucune pose (même seuil que lui). */
export function panTourneAuNord(a: Pick<AreaRecord, 'roofType' | 'facingAzimuthDeg'>): boolean {
  const horsSud = Math.abs((((a.facingAzimuthDeg % 360) + 360) % 360) - 180);
  return a.roofType === 'pitched' && horsSud > NORTH_FACING_OFFSOUTH_DEG + NORTH_FACING_TOLERANCE_DEG;
}

export interface PanStat {
  id: string;
  label: string;
  buildingId: string | null;
  panels: number;
  kwc: number;
  azimuthDeg: number | null;
  pitchDeg: number | null;
  /** Surface utile du pan (m²), déduite du contour tracé. 0 si aucun contour (< 3 sommets). */
  areaM2: number;
  /** ACAL981 — nombre de sommets du contour : < 3 ⇒ contour non tracé ; ≥ 3 et aire nulle ⇒ à vérifier. */
  sommets?: number;
  /** Taux d'occupation (0–1) : surface au sol des panneaux posés / surface utile.
   *  null si le pan n'a pas de surface exploitable (division par zéro évitée). */
  occupancyRate: number | null;
  /** Motif d'un pan à ZÉRO panneau (jamais un total vide sans explication). '' si le
   *  pan porte des panneaux. */
  zeroReason: string;
  /** CALX110 — le modèle de module posé sur CE pan (`id` du catalogue), ou `null` quand
   *  le pan reste sur le module par défaut de l'atelier. Additif : une colonne de plus,
   *  jamais une colonne changée. */
  moduleId: string | null;
  /** CALX110 — son libellé, pour que l'écran NOMME le modèle au lieu d'un identifiant. */
  moduleLibelle: string | null;
  /** ACAL1431 — pan « déjà en place » (ACAL510) : son étiquette suit la ligne jusqu'au tableau Site. Absent sinon. */
  existant?: boolean;
  anneeMiseEnService?: number | null;
}

export interface BuildingTotal {
  buildingId: string | null;
  panels: number;
  kwc: number;
  areaM2: number;
}

export interface PanStatsResult {
  pans: PanStat[];
  byBuilding: BuildingTotal[];
  site: BuildingTotal;
  /** CALX110 — la synthèse des modèles posés sur le site : watt du modèle majoritaire,
   *  « plusieurs modèles » dès que les pans divergent, et la mention à afficher. Sans
   *  résolveur de module, elle décrit le module unique d'aujourd'hui. */
  modules: SyntheseModules;
}

/** Une ligne par pan : `resultFor(a)` fournit le résultat (live pour la zone active,
 *  snapshot sinon) — injecté pour rester pur (aucun accès à `ctx` ici).
 *
 *  CALX110 — `moduleFor` (OPTIONNEL) donne le module posé sur chaque pan. Absent, tout se
 *  comporte comme avant : le kWc reste celui du résultat de zone et l'empreinte celle du
 *  module unique. Présent, le kWc d'un pan vaut `nombre × puissance de SON module` — c'est
 *  ce qui empêche deux modèles de rendre le même kWc — et le taux d'occupation se mesure
 *  sur l'empreinte RÉELLE de ce module. Un module sans puissance ne fabrique aucun chiffre :
 *  le kWc du résultat de zone reste affiché tel quel. */
export function computePanStats(
  areas: readonly AreaRecord[],
  resultFor: (a: AreaRecord) => Pick<AreaResult, 'panels' | 'kwc'> | null,
  moduleFor?: (a: AreaRecord) => ModuleDocument | null,
): PanStatsResult {
  const modulesParPan: Record<string, string | undefined> = {};
  const catalogue: ModuleDocument[] = [];
  const pans: PanStat[] = areas.map((a) => {
    const r = resultFor(a);
    const areaM2 = a.vertices.length >= 3 ? geodesicAreaM2(a.vertices) : 0;
    const panels = r?.panels ?? 0;
    const modulePan = moduleFor?.(a) ?? null;
    if (modulePan) {
      modulesParPan[a.id] = modulePan.id;
      if (!catalogue.some((m) => m.id === modulePan.id)) catalogue.push(modulePan);
    }
    // CALX110 — la puissance de CE module fait foi ; si elle manque, on n'invente rien et
    // le chiffre déjà calculé pour la zone reste celui qui s'affiche.
    const kwc = (modulePan ? kwcDuPan(panels, modulePan) : null) ?? r?.kwc ?? 0;
    const empreinteM2 = modulePan && modulePan.longueurMm && modulePan.largeurMm
      ? (modulePan.longueurMm * modulePan.largeurMm) / 1e6
      : PANEL_FOOTPRINT_M2;
    // D-ACAL-232 — une aire refusée ne fonde aucun taux (il serait faux, ≈ 0 %).
    const occupancyRate = areaM2 > 0 && !surfaceToitRefusee(areaM2) ? (panels * empreinteM2) / areaM2 : null;
    let zeroReason = '';
    if (panels <= 0) {
      zeroReason = a.vertices.length < 3 ? 'toit non tracé' : r ? 'aucun panneau ne tient (obstacles/retraits)' : panTourneAuNord(a) ? 'aucune pose : pan tourné vers le nord' : 'à calculer';
    }
    return {
      id: a.id,
      label: a.label,
      buildingId: a.buildingId ?? null,
      panels,
      kwc,
      azimuthDeg: a.roofType === 'pitched' ? a.facingAzimuthDeg : null,
      pitchDeg: a.roofType === 'pitched' ? a.pitchDeg : null,
      areaM2,
      sommets: a.vertices.length,
      occupancyRate,
      zeroReason,
      moduleId: modulePan?.id ?? null,
      moduleLibelle: modulePan?.libelle ?? null,
      ...(a.existant ? { existant: true, anneeMiseEnService: a.anneeMiseEnService ?? null } : {}), // ACAL1431
    };
  });

  const groupKeys = Array.from(new Set(pans.map((p) => p.buildingId)));
  const byBuilding: BuildingTotal[] = groupKeys.map((buildingId) => {
    const rows = pans.filter((p) => p.buildingId === buildingId);
    return {
      buildingId,
      panels: rows.reduce((s, p) => s + p.panels, 0),
      kwc: rows.reduce((s, p) => s + p.kwc, 0),
      areaM2: rows.reduce((s, p) => s + p.areaM2, 0),
    };
  });

  const site: BuildingTotal = {
    buildingId: null,
    panels: pans.reduce((s, p) => s + p.panels, 0),
    kwc: pans.reduce((s, p) => s + p.kwc, 0),
    areaM2: pans.reduce((s, p) => s + p.areaM2, 0),
  };

  // CALX110 — la mention affichée au-dessus des totaux : elle NOMME les modèles posés, et
  // dit « plusieurs modèles » dès que deux pans divergent. Le catalogue passé ici est celui
  // que les pans désignent vraiment (ordre de première apparition) — aucun modèle du stock
  // qui ne serait posé nulle part n'y entre.
  const modules = syntheseModules(
    { catalogue, parPan: modulesParPan },
    pans.map((p) => ({ id: p.id, panels: p.panels })),
  );

  return { pans, byBuilding, site, modules };
}

/** true si AU MOINS un pan porte un `buildingId` — sinon un seul groupe (site == le
 *  seul « bâtiment »), pas la peine d'afficher des sous-totaux redondants. */
export function hasMultipleBuildings(result: PanStatsResult): boolean {
  return result.byBuilding.length > 1 || (result.byBuilding.length === 1 && result.byBuilding[0].buildingId !== null);
}

/* ════════════════════════════════════════════════════════════════════════════
   CALX126 — TOTALISER LE SITE : LES PANS **ET** LES SURFACES DE POSE.
   ----------------------------------------------------------------------------
   Constat : la table par pan existait (CAL84) et `setAreaBuilding` rattachait
   déjà un pan à son bâtiment (CAL59), mais les surfaces de pose — sol, ombrière,
   façade — ne figuraient dans AUCUN total de l'atelier : seul l'écran Ombrière
   tenait une table par bâtiment, hors atelier. Une toiture, un carport et un
   champ au sol du même site se lisaient donc dans trois endroits différents.

   LA RÈGLE DE CETTE TABLE : elle n'est qu'un ASSEMBLAGE. Les modules d'une
   surface de pose viennent du MOTEUR (`engine.modules`) ; son aire vient du
   contour TRACÉ ; son kWc vient de `kwcDuPan` et de la puissance SAISIE du
   module. Rien n'y est (re)calculé — et toute valeur que le moteur n'a pas
   publiée reste une cellule VIDE, jamais un 0, avec son motif en clair.

   Ce module reste PUR : aucun Three, aucun DOM. `htmlTableSite` rend une CHAÎNE
   que l'écran insère — c'est du texte, pas une manipulation d'arbre.
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * CALX126 — ce qu'une surface de pose (`poseSurfaces[]`, contrat CAL89/CAL91/CALX87)
 * apporte à la table, et rien de plus. Type STRUCTUREL délibéré : `panStats` ne
 * dépend d'aucun module de scène et reste pur.
 */
export interface SurfacePoseLigne {
  kind: string;
  id: string;
  label?: string;
  buildingId?: string;
  areaM2?: number | null;
  engine?: { modules?: number | null } | null;
  /** ACAL607 — puissance unitaire SAISIE (Wc) de la surface ; repli quand `moduleFor` ne donne rien. */
  moduleWc?: number | null;
}

/** Genre d'une ligne de la table du site. */
export type GenreLigneSite = 'pan' | 'sol' | 'ombriere' | 'facade';

/** Libellé FRANÇAIS de chaque genre de ligne — l'écran n'affiche jamais la clé. */
export const LIBELLE_GENRE_LIGNE: Readonly<Record<GenreLigneSite, string>> = {
  pan: 'Pan de toit',
  sol: 'Champ au sol',
  ombriere: 'Ombrière',
  facade: 'Façade',
};

/** Une LIGNE de la table du site : un pan de toit, ou une surface de pose. */
export interface LigneSite {
  id: string;
  label: string;
  genre: GenreLigneSite;
  buildingId: string | null;
  /** Aire (m²). `null` = non mesurée ⇒ cellule VIDE, jamais 0. */
  areaM2: number | null;
  /** Modules posés. `null` = le moteur n'a rien publié ⇒ cellule VIDE. */
  modules: number | null;
  /** Puissance (kWc). `null` = modules ou puissance du module manquants. */
  kwc: number | null;
  /** Pourquoi une cellule est vide, en clair. `''` quand tout est rempli. */
  motif: string;
  /** Reprise R68 (D-ACAL-232) — l'aire du tracé dépasse le seuil : refusée, jamais affichée ni totalisée. */
  surfaceRefusee?: true;
  /** Le pan démesuré est DÉJÀ rangé tel quel (`gardes`) : conservé, non compté — pas un refus de tracé neuf. */
  surfaceGardee?: true;
  /** ACAL1431 — pan existant : l'étiquette « Existant <année> » de la ligne. */
  existant?: boolean;
  anneeMiseEnService?: number | null;
}

/** Un TOTAL (par bâtiment, ou pour le site). Une somme partielle le DIT. */
export interface TotalSite {
  buildingId: string | null;
  modules: number | null;
  kwc: number | null;
  areaM2: number | null;
  /** Ce qui manque dans ce total, nommé. `''` quand il est complet. */
  motif: string;
}

/** La table du site : une ligne par surface, un total par bâtiment, un total de site. */
export interface SiteStats {
  lignes: LigneSite[];
  parBatiment: TotalSite[];
  site: TotalSite;
}

/** Somme des valeurs CONNUES d'une colonne, et le nombre de cellules vides. */
function sommePartielle(valeurs: readonly (number | null)[]): { total: number | null; manquants: number } {
  let total: number | null = null;
  let manquants = 0;
  for (const v of valeurs) {
    if (v === null) manquants++;
    else total = (total ?? 0) + v;
  }
  return { total, manquants };
}

/** Totalise un groupe de lignes — une somme incomplète est NOMMÉE, pas arrondie à 0. */
function totaliser(buildingId: string | null, lignes: readonly LigneSite[]): TotalSite {
  const modules = sommePartielle(lignes.map((l) => l.modules));
  const kwc = sommePartielle(lignes.map((l) => l.kwc));
  const aire = sommePartielle(lignes.map((l) => l.areaM2));
  const gardees = lignes.filter((l) => l.surfaceGardee).length;
  const refusees = lignes.filter((l) => l.surfaceRefusee).length - gardees;
  const manques: string[] = [];
  if (modules.manquants) manques.push(`${compte(modules.manquants, 'surface')} sans plan du moteur`);
  if (kwc.manquants > modules.manquants) manques.push('puissance de module non renseignée');
  if (aire.manquants > refusees + gardees) manques.push(`${compte(aire.manquants - refusees - gardees, 'surface')} sans contour mesuré`);
  if (refusees) manques.push(motifSurfacesRefusees(refusees));
  if (gardees) manques.push(motifSurfacesGardees(gardees));
  return {
    buildingId,
    modules: modules.total,
    kwc: kwc.total,
    areaM2: aire.total,
    motif: manques.length ? `total partiel — ${manques.join(' ; ')}` : '',
  };
}

/** ACAL981 — le nom d'un bâtiment : son identifiant saisi, sinon « Bâtiment <rang> » (rang à partir de 1). */
export function libelleBatiment(buildingId: string | null, rang: number): string {
  return buildingId ? buildingId : `Bâtiment ${Math.max(1, rang)}`;
}

/** Le genre d'une surface de pose, ramené aux genres que la table sait nommer. */
function genreLigne(kind: string): GenreLigneSite {
  if (kind === 'sol' || kind === 'ombriere' || kind === 'facade') return kind;
  return 'sol';
}

/**
 * CALX126 — la table du SITE : une ligne par pan de toit ET par surface de pose,
 * plus un total par bâtiment et un total de site.
 *
 * `moduleFor` (OPTIONNEL) donne le module posé sur une surface de pose, pour que
 * son kWc soit `modules × puissance SAISIE` (même règle que les pans, CALX110).
 * Absent, ou fiche sans puissance : le kWc reste VIDE et le motif le dit — jamais
 * un kWc fabriqué à partir d'une puissance supposée.
 */
/** Le motif d'un pan démesuré déjà rangé tel quel (`gardes` de `computeSiteStats`, via `panDejaRange`) : il reste enregistré, sa
 *  surface n'est pas comptée, toute modification sera refusée — jamais « redessinez » pour un pan que rien ne force à redessiner. */
export const motifPanGarde = (): string =>
  `tracé de plus de ${SURFACE_TOIT_MAX_M2 / 10_000} hectares déjà enregistré : conservé tel quel, sa surface n’est pas comptée et toute modification sera refusée`;

/** Le total d'un groupe qui laisse de côté des pans déjà rangés tel quel : conservés, non comptés (mots de `motifPanGarde`). */
export const motifSurfacesGardees = (n: number): string =>
  `${n} surface${n > 1 ? 's conservées' : ' conservée'} (tracé de plus de ${SURFACE_TOIT_MAX_M2 / 10_000} hectares déjà enregistré, non comptée${n > 1 ? 's' : ''})`;

/** La cellule « m² » d'un pan déjà rangé tel quel : conservé, non compté (le motif complet en infobulle). */
export const CELLULE_SURFACE_GARDEE = 'conservée, non comptée';

export function computeSiteStats(
  pans: PanStatsResult,
  surfaces: readonly SurfacePoseLigne[] | null | undefined,
  moduleFor?: (s: SurfacePoseLigne) => ModuleDocument | null,
  gardes?: ReadonlySet<string>,
): SiteStats {
  const lignes: LigneSite[] = pans.pans.map((p) => {
    // D-ACAL-232 — une aire au-delà du seuil n'est pas un toit : cellule vide, refus en clair, hors total.
    const refusee = surfaceToitRefusee(p.areaM2);
    return {
      id: p.id,
      label: p.label || p.id,
      genre: 'pan' as const,
      buildingId: p.buildingId,
      // Un pan déjà totalisé par CAL84 : ses chiffres sont repris TELS QUELS.
      areaM2: p.areaM2 > 0 && !refusee ? p.areaM2 : null,
      modules: p.panels,
      kwc: p.kwc,
      motif: refusee
        ? [gardes?.has(p.id) ? motifPanGarde() : MOTIF_SURFACE_REFUSEE, p.zeroReason].filter(Boolean).join(' ; ')
        : p.areaM2 > 0 ? p.zeroReason : (p.sommets ?? 0) < 3 ? 'contour du pan non tracé' : 'aire nulle : vérifiez le contour',
      ...(refusee ? { surfaceRefusee: true } : {}),
      ...(refusee && gardes?.has(p.id) ? { surfaceGardee: true } : {}),
      ...(p.existant ? { existant: true, anneeMiseEnService: p.anneeMiseEnService ?? null } : {}), // ACAL1431
    };
  });

  for (const s of surfaces ?? []) {
    if (!s || typeof s.id !== 'string' || !s.id.length) continue;
    const modules =
      typeof s.engine?.modules === 'number' && Number.isFinite(s.engine.modules)
        ? s.engine.modules
        : null;
    const module = moduleFor?.(s) ?? null;
    const wcSaisi = typeof s.moduleWc === 'number' && Number.isFinite(s.moduleWc) && s.moduleWc > 0 ? s.moduleWc : null;
    // `moduleFor` garde la priorité ; sans lui, la puissance SAISIE sur la surface (jamais supposée).
    const kwc = modules === null ? null : module ? kwcDuPan(modules, module) : wcSaisi === null ? null : (modules * wcSaisi) / 1000;
    const aire = typeof s.areaM2 === 'number' && Number.isFinite(s.areaM2) && s.areaM2 > 0 ? s.areaM2 : null;
    const manques: string[] = [];
    if (modules === null) manques.push('plan du moteur non reçu');
    else if (kwc === null) manques.push('puissance du module non renseignée');
    if (aire === null) manques.push('contour non mesuré');
    lignes.push({
      id: s.id,
      label: s.label || s.id,
      genre: genreLigne(s.kind),
      buildingId: (s.buildingId ?? '').trim() || null,
      areaM2: aire,
      modules,
      kwc,
      motif: manques.join(' ; '),
    });
  }

  const groupes = Array.from(new Set(lignes.map((l) => l.buildingId)));
  return {
    lignes,
    parBatiment: groupes.map((b) => totaliser(b, lignes.filter((l) => l.buildingId === b))),
    site: totaliser(null, lignes),
  };
}

/** ACAL511/ACAL1431 — l'étiquette d'un pan « déjà en place » (HTML) : liste des pans, tableau par pan et tableau Site ;
 *  vide pour un pan à poser. */
export function etiquettePanExistant(pan: { existant?: boolean; anneeMiseEnService?: number | null } | undefined): string {
  if (!pan?.existant) return '';
  return ` <span class="text-lune-faint" data-pan-existant>· Existant ${pan.anneeMiseEnService ?? '(année non saisie)'}</span>`;
}

/** Reprise R68 (D-ACAL-232) — la cellule « m² » du tableau par pan : l'aire arrondie, « — » sans
 *  contour, ou le refus en clair (motif complet en infobulle) au-delà du seuil. */
export function celluleSurfaceDuPan(areaM2: number, garde = false): string {
  if (surfaceToitRefusee(areaM2) && garde) return `<span title="${escHtml(motifPanGarde())}">${CELLULE_SURFACE_GARDEE}</span>`;
  if (surfaceToitRefusee(areaM2)) return `<span title="${escHtml(MOTIF_SURFACE_REFUSEE)}">${CELLULE_SURFACE_REFUSEE}</span>`;
  return areaM2 > 0 ? String(Math.round(areaM2)) : '—';
}

/** Une cellule : le nombre formaté, ou VIDE (jamais 0) quand la valeur manque. */
function cellule(v: number | null, decimales = 0): string {
  if (v === null) return '<span class="text-lune-faint" data-cellule-vide>—</span>';
  return decimales
    ? v.toLocaleString('fr-FR', { maximumFractionDigits: decimales })
    : fmt(Math.round(v));
}

/**
 * CALX126 — la table du site en HTML (chaîne PURE : l'écran l'insère, ce module ne
 * touche jamais l'arbre). Une ligne par surface, un total par bâtiment, un total de
 * site ; chaque cellule vide porte son motif, visible à l'écran.
 */
export function htmlTableSite(stats: SiteStats): string {
  // ACAL981 — un groupe sans identifiant se nomme par son rang (« Bâtiment 1 »), jamais « sans id ».
  const rangDe = (id: string | null): number => stats.parBatiment.findIndex((b) => b.buildingId === id) + 1;
  // ACAL1513 (K-COLONNE-ETROITE) — chaque ligne est une FICHE empilée sur deux cellules (qui / chiffres), aucune largeur
  // minimale : le tableau tient dans la colonne de droite (≈ 270 px) sans défilement horizontal.
  const chiffres = (v: { areaM2: number | null; modules: number | null; kwc: number | null; motif: string }): string => `
      <td class="px-2 py-1 text-right align-top"><span class="block">${cellule(v.modules)} ${motModules(v.modules)}</span><span class="block">${cellule(v.kwc, 2)} kWc</span>`
    + `<span class="block text-lune-faint">${cellule(v.areaM2)} m²</span>${v.motif ? `<span class="block text-lune-faint">${escHtml(v.motif)}</span>` : ''}</td>`;
  const ligneHtml = (l: LigneSite): string => `<tr data-site-ligne="${escHtml(l.id)}" data-site-genre="${escHtml(l.genre)}" class="border-t border-white/10">
      <td class="px-2 py-1 align-top"><span class="text-white">${escHtml(l.label)}</span>${etiquettePanExistant(l)}`
    + `<span class="block text-lune-faint">${escHtml(LIBELLE_GENRE_LIGNE[l.genre])} · ${escHtml(libelleBatiment(l.buildingId, rangDe(l.buildingId)))}</span></td>${chiffres(l)}
    </tr>`;
  const totalHtml = (t: TotalSite): string => `<tr data-site-total="${escHtml(t.buildingId ?? '')}" class="border-t border-white/15 font-semibold">
      <td class="px-2 py-1 align-top text-white">Total ${escHtml(t.buildingId ?? (stats.parBatiment.includes(t) ? libelleBatiment(null, rangDe(null)) : 'du site'))}</td>${chiffres(t)}
    </tr>`;
  const corps = stats.parBatiment
    .map(
      (b) =>
        stats.lignes.filter((l) => l.buildingId === b.buildingId).map(ligneHtml).join('') +
        totalHtml(b),
    )
    .join('');
  const s = stats.site; // ACAL1513 — le total du SITE en tête, toujours visible (le pied ne porte que les totaux de bâtiment)
  return `<table data-site-stats class="mt-3 w-full border-collapse text-xs tabular-nums text-lune-soft">
      <caption class="pb-1 text-left text-[11px] uppercase tracking-wide text-lune-faint">Site — pans de toit et surfaces de pose`
    + `<span data-site-resume class="block text-xs font-semibold normal-case tracking-normal text-white">Total du site : ${cellule(s.modules)} ${motModules(s.modules)} · ${cellule(s.kwc, 2)} kWc</span></caption>
      <thead>
        <tr class="border-b border-white/15 text-left text-[11px] uppercase tracking-wide text-lune-faint">
          <th class="px-2 py-1">Surface</th>
          <th class="px-2 py-1 text-right">Modules · kWc · aire</th>
        </tr>
      </thead>
      <tbody>${corps}</tbody>
    </table>`;
}
