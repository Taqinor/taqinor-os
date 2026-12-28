/**
 * V6 — MATRICE de comparaison (toit plat) : balayage dense affiché, triable et
 * filtrable, optimum réel épinglé en tête + badgé « Recommandé ». Extrait de
 * roof-tool-pro11.ts (split modulaire 2026-06-20) — comportement INCHANGÉ.
 *
 * Le balayage pur (`fineGridMatrixV6`) reste dans lib/estimatorBrainV6 ; ce
 * module ne fait que l'afficher et router les clics de ligne vers le rendu
 * unifié de configuration (injecté : `renderConfig`).
 */
import { anneauPosableParArete } from '../../lib/estimatorBrainV7'; // ACAL1504
import { supplementsParArete } from '../../lib/roofSetbackEdge'; // ACAL1504
import { factureCarteDe } from './factureCarte'; // ACAL1505
import { balayageLong, balayerParTranches } from './balayageParTranches'; // L94 (Q6)
import {
  CIBLES_OPTIMISATION,
  fineGridMatrixV6,
  libelleCible,
  matrixGroupKey,
  paveLigneMatrice,
  resoudreCibleOptimisation,
  sortMatrix,
  type MatrixEvalV6,
  type MatrixSortKey,
} from '../../lib/estimatorBrainV6';
import {
  choixOptimisationCourant,
  cibleOptimisationSaisie,
  poserCibleOptimisation,
  type VariantCardId,
} from './optimizer';
import { catalogueAvecModulesDuDocument, estRefus, lireModulesDisponibles, resoudreModuleDuPan } from './moduleSelect'; // ACAL1514
import { PERIMETER_SETBACK_M, type PerimeterSetbacks } from '../../lib/roofPro2';
import { type LngLat } from '../../lib/roof';
import { $, celluleEconomies, esc, fmt, fmtKwcCourt } from './dom';
import { type Ctx } from './context';
import { type RenderConfigOpts } from './types';
import { motPanneaux } from './affichageErp';

export const VARIANT_TITLES: Record<VariantCardId, string> = {
  'couvre-besoin': 'Couvre le besoin',
  'south-max': 'Densité maximale (plein sud)',
  eastwest: 'Est-Ouest dos à dos',
  aligned: 'Aligné sur le toit',
};

/** Clé d'identité d'une ligne de balayage (dédoublonnage des cartes). */
export function variantRowKey(r: MatrixEvalV6): string {
  return `${r.family}|${r.tiltDeg}|${Math.round(r.azimuthDeg * 10)}|${r.orientation}|${r.margin}`;
}

/** Dépendances injectées (rendu de config + facture + obstacles). */
export interface MatrixDeps {
  /** Rendu unifié d'une configuration toit plat (carte + 3D + contrôles). */
  renderConfig: (o: RenderConfigOpts) => void;
  /** Facture mensuelle saisie (MAD). */
  monthlyBill: () => number;
  /** Anneaux lng/lat des obstacles (zones d'exclusion). */
  obstructionRings: () => LngLat[][];
  /** Demande croisée (balayage) — dégagements par obstacle (PV61) et retraits saisis (PV63), comme `buildMatrix`. */
  obstructionClearances?: () => number[] | undefined;
  setbacksOf?: () => PerimeterSetbacks | undefined;
  /** L94 (Q6) — un grand toit finit son balayage APRÈS le rendu : la carte de l'optimum et les variantes se peignent alors. */
  apresBalayage?: () => void;
}

export interface Matrix {
  paintComparison: () => void;
  renderMatrixRow: (r: MatrixEvalV6) => void;
  highlightRow: (id: string | null) => void;
  recomputeMatrix: () => void;
  setMatrixSort: (key: MatrixSortKey) => void;
}

/** ACAL1918 — une pose affichée à l'identique n'est montrée qu'une fois (la première reste). */
function sansDoublons(rows: MatrixEvalV6[]): MatrixEvalV6[] {
  const vues = new Set<string>();
  return rows.filter((r) => {
    const signature = `${r.label}|${r.placedCount}|${r.kwc.toFixed(1)}|${Math.round(r.annualKwh)}|${Math.round(r.pctOfTarget)}`;
    if (vues.has(signature)) return false;
    vues.add(signature);
    return true;
  });
}

export function createMatrix(ctx: Ctx, deps: MatrixDeps): Matrix {
  const { renderConfig, monthlyBill, obstructionRings } = deps;

  // W73 — MÊME clé de cache PVGIS que l'optimiseur (`v4Key`) : le tableau matrice et la
  // carte « reco » lisent le rendement spécifique au GPS exact dans le SEUL cache partagé
  // `ctx.v4YieldCache`, donc ils notent les configs sur la MÊME source. Tant que PVGIS
  // n'a rien renvoyé (cache vide) le yieldFn rend null → repli table « estimé » cohérent
  // des deux côtés.
  const v4Key = (tiltDeg: number, aspect: number): string => `${Math.round(tiltDeg)}|${Math.round(aspect * 10) / 10}`;
  const matrixYieldFn = (tiltDeg: number, aspect: number): number | null => {
    const v = ctx.v4YieldCache.get(v4Key(tiltDeg, aspect));
    return v == null ? null : v;
  };

  /** Clé stable d'une ligne (famille|inclinaison|azimut|pose|marge) — sert d'id de
   *  ligne (réutilise le highlight existant) et de comparaison au gagnant. */
  /** ACAL1504 — l'anneau posable du pan actif : contour rogné du retrait propre à chaque arête (`retraitM`, table
   *  société comprise), comme le solveur vivant ; le supplément ne dépend pas de la catégorie passée. */
  const anneauPose = (): LngLat[] =>
    anneauPosableParArete([...ctx.vertices], supplementsParArete(ctx.activeArea?.()?.edges, PERIMETER_SETBACK_M));

  /** ACAL1902 / ACAL1752 — débord, dégagements d'obstacle et retraits saisis : UNE source pour le balayage et le clic. */
  const toitDuBalayage = () => ({
    overhangM: ctx.overhangM,
    obstructionClearancesM: deps.obstructionClearances?.(),
    setbacksM: deps.setbacksOf?.(),
  });

  /** Lot 69 (D4) — le gagnant, ET seulement s'il pose ce que le remplissage automatique pose. */
  const estRecommandee = (r: MatrixEvalV6) => isMatrixWinner(r) && estLigneRecommandee(ctx, r.placedCount);

  function matrixRowKey(r: MatrixEvalV6): string {
    return `${r.family}|${r.tiltDeg}|${Math.round(r.azimuthDeg)}|${r.orientation}|${r.margin}`;
  }

  function isMatrixWinner(r: MatrixEvalV6): boolean {
    const w = ctx.matrixResult?.winner;
    return !!w && matrixRowKey(r) === matrixRowKey(w);
  }

  /** Lignes ordonnées selon le tri + filtre courants (vrai regroupement, lisible). */
  function matrixOrderedRows(): MatrixEvalV6[] {
    const matrixResult = ctx.matrixResult;
    if (!matrixResult) return [];
    const rows = ctx.matrixFilter === 'all' ? matrixResult.rows : matrixResult.rows.filter((r) => matrixGroupKey(r) === ctx.matrixFilter);
    return sortMatrix(rows, ctx.matrixSort.key, ctx.matrixSort.dir);
  }

  /** (Re)peuple le menu de filtre par orientation/pose à partir de la matrice. */
  function syncMatrixFilter() {
    const sel = $<HTMLSelectElement>('rp9-matrix-filter');
    const matrixResult = ctx.matrixResult;
    if (!sel || !matrixResult) return;
    const groups = [...new Set(matrixResult.rows.map(matrixGroupKey))].sort();
    const want = ['all', ...groups];
    // ACAL1916b — le nombre annoncé est celui des lignes MONTRÉES (sans les poses en double).
    const montrees = sansDoublons([matrixResult.winner, ...sortMatrix(matrixResult.rows, ctx.matrixSort.key, ctx.matrixSort.dir).filter((r) => !isMatrixWinner(r))]).length;
    const current = `${want.join('|')}#${montrees}`;
    if (sel.dataset.built !== current) {
      sel.innerHTML =
        `<option value="all">Toutes les orientations (${montrees} configs)</option>` +
        groups.map((g) => `<option value="${g}">${g}</option>`).join('');
      sel.dataset.built = current;
    }
    if (ctx.matrixFilter !== 'all' && !groups.includes(ctx.matrixFilter)) ctx.matrixFilter = 'all';
    sel.value = ctx.matrixFilter;
  }

  /** Reflète l'en-tête de tri actif (flèche + aria-sort sur la cellule) sur les
   *  colonnes triables. `data-rp9-sort` vit sur le bouton ; aria-sort sur son <th>. */
  function syncMatrixSortHeaders() {
    for (const btn of Array.from(document.querySelectorAll<HTMLElement>('[data-rp9-sort]'))) {
      const key = btn.dataset.rp9Sort as MatrixSortKey;
      const active = key === ctx.matrixSort.key;
      btn.dataset.active = active ? 'true' : 'false';
      const th = btn.closest('th');
      if (th) th.setAttribute('aria-sort', active ? (ctx.matrixSort.dir === 'desc' ? 'descending' : 'ascending') : 'none');
      const arrow = btn.querySelector('.rp9-sort-arrow');
      if (arrow) arrow.textContent = active ? (ctx.matrixSort.dir === 'desc' ? ' ↓' : ' ↑') : '';
    }
  }

  // ── CALX114 — la puce « objectif du classement », créée par le module ───────────
  /** Conteneur de la puce, créé en tête du bloc comparatif si la page ne le fournit
   *  pas (même patron que les contrôles d'obstacles/zones). */
  function cibleHost(): HTMLElement | null {
    const existant = $('rp9-cible');
    if (existant) return existant;
    const ancre = $('rp9-compare-wrap') ?? $('rp9-results');
    if (!ancre || typeof document.createElement !== 'function') return null;
    const host = document.createElement('div');
    host.id = 'rp9-cible';
    host.className = 'rp9-cible';
    ancre.insertBefore(host, ancre.firstChild);
    return host;
  }

  /** La phrase qui NOMME ce qui classe le balayage : celle du balayage lui-même dès
   *  qu'il a tourné (lui seul sait quelles mesures existent), sinon celle du choix
   *  saisi. Jamais un blanc : un classement muet est indiscernable d'un choix. */
  function motifCible(): string {
    const motif = ctx.matrixResult?.cible.motif ?? resoudreCibleOptimisation(choixOptimisationCourant()).motif;
    // W3e — le moteur nomme la clé du document ; à l'écran, la phrase reste en clair.
    return motif.replace(/ sur ce document \(« optimisation\.cible » absente\)/, '').replace('« optimisation.cible » : ', '');
  }

  /** Peint la puce : un bouton par objectif du contrat, l'objectif saisi pressé, et
   *  la phrase du classement dessous. Re-cliquer l'objectif pressé le RETIRE (retour
   *  à « aucun objectif saisi », qui reste un état nommé). */
  function renderCibleChips() {
    const host = cibleHost();
    if (!host) return;
    const saisie = cibleOptimisationSaisie();
    host.innerHTML = '';
    // ACAL1525 — de vraies puces, espacées et repliables dans la colonne étroite (aucune feuille de style ne les
    // range dans l'ERP) ; un espace entre chaque élément pour que le texte lu ne soit jamais collé.
    host.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem';
    const titre = document.createElement('span');
    titre.className = 'rp9-cible-titre';
    titre.textContent = 'Objectif du classement :';
    host.appendChild(titre);
    for (const c of CIBLES_OPTIMISATION) {
      host.appendChild(document.createTextNode(' '));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rp9-cible-chip';
      btn.style.cssText = 'min-height:2.75rem;padding:0 0.75rem;border:1px solid currentColor;border-radius:9999px';
      btn.dataset.cible = c.id;
      btn.textContent = c.label;
      btn.setAttribute('aria-pressed', String(saisie === c.id));
      btn.addEventListener('click', () => {
        poserCibleOptimisation(saisie === c.id ? null : c.id);
        recomputeMatrix(ctx.poseAuto); // lot 69 — même toit, même facture : la pose automatique ne change pas
        renderCibleChips();
      });
      host.appendChild(btn);
    }
    const note = document.createElement('p');
    note.id = 'rp9-cible-note';
    note.className = 'rp9-cible-note';
    note.style.flexBasis = '100%'; // ACAL1525 — la phrase sous les puces
    note.textContent = motifCible();
    host.appendChild(note);
  }

  function paintComparison() {
    // W35 — la matrice plate ne doit JAMAIS repeindre le tableau en mode pente
    // (le comparatif pente est rendu par paintPitchedComparison).
    if (ctx.roofType !== 'flat' || !ctx.rec || !ctx.matrixResult) return;
    const matrixResult = ctx.matrixResult;
    const tbody = $('rp9-compare');
    const wrap = $('rp9-compare-wrap');
    if (!tbody) return;
    syncMatrixFilter();
    syncMatrixSortHeaders();
    renderCibleChips(); // CALX114 — l'objectif est saisissable, et il est affiché
    const target = matrixResult.targetAnnualKwh;
    const winner = matrixResult.winner;
    // Optimum réel ÉPINGLÉ en tête, puis le reste de la matrice (triée/filtrée).
    const rest = matrixOrderedRows().filter((r) => !isMatrixWinner(r));
    // ACAL1918 — deux lignes qui s'affichent à l'identique (marge gardée / retirée sans effet sur le nombre posé)
    // sont UNE pose pour le lecteur : la première, le gagnant en tête, reste.
    const rows = sansDoublons([winner, ...rest]);
    tbody.innerHTML = '';
    for (const r of rows) {
      const tr = document.createElement('tr');
      const key = matrixRowKey(r);
      tr.dataset.id = key;
      const win = isMatrixWinner(r);
      const cache = estLigneRecommandee(ctx, r.placedCount) ? '' : ' hidden';
      const cover = target > 0 ? `${Math.round(r.pctOfTarget)} %` : '—'; // ACAL1525 — sans cible, aucun pourcentage
      // CALX114 — la ligne « Recommandé » dit SELON QUOI elle l'est : le classement
      // n'est plus un objectif implicite qu'il fallait connaître pour lire le tableau.
      const badge = win
        ? ` <span class="rp9-reco-ligne"${cache} style="color:var(--color-brass-300)">✓ Recommandé · ${esc(libelleCible(matrixResult.cible.appliquee).toLowerCase())}</span>`
        : '';
      tr.innerHTML =
        `<td>${r.label}${badge}${isMatrixWinner(r) ? raisonSansReco(ctx, r.placedCount) : ''}</td>` +
        `<td class="num">${fmt(r.placedCount)}</td>` +
        `<td class="num">${fmtKwcCourt(r.kwc)}</td>` +
        `<td class="num">${fmt(Math.round(r.annualKwh))}</td>` +
        `<td class="num">${cover}</td>` +
        celluleEconomies(wrap, r.savingsLow, r.savingsHigh);
      tr.addEventListener('click', () => renderMatrixRow(r));
      tbody.appendChild(tr);
    }
    if (wrap) wrap.hidden = false;
    highlightRow(isMatrixWinner(winner) ? matrixRowKey(winner) : null);
  }

  /** Rend EXACTEMENT cette ligne de la matrice en 3D (azimut span quelconque géré) :
   *  pavage à l'azimut/marge de la ligne, puis le rendu unifié toit plat. */
  function renderMatrixRow(r: MatrixEvalV6) {
    if (!ctx.closed || ctx.vertices.length < 3) return;
    ctx.useRecommended = false;
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-azimuth]'))) b.setAttribute('aria-pressed', String(b.dataset.azimuth === r.azimuthAxis)); // lot 17 — la pastille suit la ligne ; « span » (ni sud ni alignée) : aucune
    // ACAL1902 / ACAL1752 — le MÊME pavage que la ligne (`paveLigneMatrice`), avec les MÊMES entrées que le balayage.
    const { pack, setbackM } = paveLigneMatrice(anneauPose(), ctx.centroidLat, r, obstructionRings(), toitDuBalayage());
    const grid = r.orientation === 'portrait' ? pack.portrait : pack.landscape;
    const matrixResult = ctx.matrixResult;
    renderConfig({
      pack,
      grid,
      family: r.family,
      tiltDeg: r.tiltDeg,
      azimuthDeg: pack.azimuthDeg,
      isReco: estRecommandee(r),
      title: `${r.label}${estRecommandee(r) ? '  ·  ✓ recommandé' : ''}`,
      why: estRecommandee(r)
        ? matrixResult?.optimumRow.reason ?? ''
        : matrixResult && estLigneRecommandee(ctx, matrixResult.winner.placedCount)
          ? 'Vous explorez une configuration de la matrice. La ligne « Recommandé » reste le meilleur compromis pour votre facture.'
          : 'Vous explorez une configuration de la matrice.',
      sourceLabel: matrixResult?.yieldSource === 'pvgis' ? '(production affinée via PVGIS au GPS exact)' : '(production estimée — table par latitude)',
      rowId: matrixRowKey(r),
      setbackM, // ACAL549 — le retrait uniforme réellement passé à `packConfig` ci-dessus
    });
  }

  function highlightRow(id: string | null) {
    const tbody = $('rp9-compare');
    if (!tbody) return;
    for (const tr of Array.from(tbody.querySelectorAll('tr'))) {
      (tr as HTMLElement).dataset.active = (id != null && (tr as HTMLElement).dataset.id === id) ? 'true' : 'false';
    }
  }

  /** ACAL1514 — la puissance du module CHOISI sur le pan actif (celle de l'en-tête), `undefined` sans choix connu. */
  function wattDuModuleChoisi(): number | undefined {
    const moduleId = ctx.activeArea?.()?.moduleId;
    if (!moduleId) return undefined;
    const catalogue = catalogueAvecModulesDuDocument(lireModulesDisponibles(ctx.opts?.modulesDisponibles).choisissables, ctx.modulesDuDocument).catalogue;
    const module = resoudreModuleDuPan(catalogue, moduleId);
    return estRefus(module) || !((module.pmaxWc ?? 0) > 0) ? undefined : (module.pmaxWc as number);
  }

  /** Recalcule la matrice (estimation instantanée) et la peint. Le balayage PVGIS au
   *  GPS exact suit en asynchrone (computeMatrixPvgis). */
  function recomputeMatrix(poseDuMemeToit?: number) {
    if (!ctx.closed || ctx.vertices.length < 3 || ctx.roofType !== 'flat') return;
    const ring: LngLat[] = anneauPose(); // ACAL1504
    // W73 — note la matrice sur la MÊME source PVGIS que la carte « reco » : on passe le
    // yieldFn adossé à `ctx.v4YieldCache` (identique à `buildMatrix`/le solveur vivant).
    // Cache vide (PVGIS pas encore résolu) → repli table des DEUX côtés ; une fois PVGIS
    // en cache, la ligne badgée == la config recommandée (plus de désaccord transitoire).
    // CALX114 — le MÊME objectif saisi que l'affinage PVGIS (`optimizer.buildMatrix`) :
    // la ligne badgée et la carte reco ne peuvent pas classer sur deux objectifs.
    // ACAL1505 — cible du balayage = facture saisie, sinon celle du lead (mode calepinage : aucun champ `rp9-bill`).
    // un autre toit : la pose automatique n'est pas encore résolue (`typeof` : jamais un événement pris pour un nombre)
    ctx.poseAuto = typeof poseDuMemeToit === 'number' ? poseDuMemeToit : undefined;
    const calculer = () => {
      ctx.matrixResult = fineGridMatrixV6(ring, ctx.centroidLat, factureCarteDe(monthlyBill(), ctx.opts?.factureMensuelleMad), obstructionRings(), {
        yieldFn: matrixYieldFn,
        ...toitDuBalayage(), // demande croisée — le même toit que buildMatrix et le solveur vivant
        optimisation: choixOptimisationCourant(),
        moduleWatt: wattDuModuleChoisi(), // ACAL1514 — un seul chiffre par valeur : le kWc du tableau suit le module de l'en-tête
        neededPanelsPose: ctx.neededPanels, // ACAL1918 — le nombre annoncé est celui que la pose affiche au clic
      });
      paintComparison();
    };
    // L94 (Q6) — un grand toit : la comparaison se fait par tranches, l'écran reste utilisable et le tableau dit qu'elle est en cours.
    const jeton = ++balayage;
    const toit = [ring, ctx.centroidLat, obstructionRings(), toitDuBalayage()] as const;
    if (!balayageLong(...toit)) { calculer(); return; }
    ctx.matrixResult = null;
    direEnCours();
    const cle = JSON.stringify(ring);
    const encore = () => jeton === balayage && !ctx.matrixResult && ctx.closed && ctx.roofType === 'flat' && JSON.stringify(anneauPose()) === cle;
    void balayerParTranches(encore, ...toit).then((fini) => {
      if (!fini) return;
      calculer();
      accorderRecommandee(ctx);
      deps.apresBalayage?.();
    });
  }
  let balayage = 0;

  function direEnCours() {
    const tbody = $('rp9-compare');
    if (tbody) tbody.innerHTML = '<tr><td colspan="99" role="status">Comparaison des poses en cours…</td></tr>';
    const cadre = $('rp9-compare-wrap');
    if (cadre) cadre.hidden = false;
    const optimum = $('rp9-optimum-card');
    if (optimum) optimum.hidden = true; // jamais l'optimum d'un autre contour
  }

  // Bascule de tri (clic sur en-tête) : même colonne → inverse le sens, sinon nouvelle
  // colonne en décroissant. Repeint sans re-balayer (la matrice est déjà calculée).
  function setMatrixSort(key: MatrixSortKey) {
    if (ctx.roofType !== 'flat') return; // le tri/filtre n'existent qu'en toit plat
    if (ctx.matrixSort.key === key) ctx.matrixSort = { key, dir: ctx.matrixSort.dir === 'desc' ? 'asc' : 'desc' };
    else ctx.matrixSort = { key, dir: 'desc' };
    paintComparison();
  }

  return { paintComparison, renderMatrixRow, highlightRow, recomputeMatrix, setMatrixSort };
}

/** Lot 69 (D4) — un seul chiffre : « Recommandé » seulement sur un nombre égal à la pose automatique. Tant qu'elle n'est
 *  pas résolue, un contour rentrant (`maxInconnu` : les ailes peuvent loger plus) n'a aucun badge. */
export function estLigneRecommandee(ctx: Pick<Ctx, 'poseAuto' | 'matrixResult'>, poses: number): boolean {
  return ctx.poseAuto != null ? poses === ctx.poseAuto : !ctx.matrixResult?.maxInconnu;
}

/** La courte ligne qui dit POURQUOI aucune ligne n'est recommandée. */
function phraseSansReco(poseAuto: number | undefined): string {
  return poseAuto != null
    ? `Aucune ligne n’est recommandée : le remplissage automatique pose ${fmt(poseAuto)} ${motPanneaux(poseAuto)}, un autre nombre que cette ligne.`
    : 'Aucune ligne n’est recommandée pour l’instant : sur un toit à plusieurs ailes, une pose aile par aile peut loger davantage.';
}

/** La ligne gagnante porte la phrase, masquée tant que son badge est affiché. */
function raisonSansReco(ctx: Pick<Ctx, 'poseAuto' | 'matrixResult'>, poses: number): string {
  const cache = estLigneRecommandee(ctx, poses) ? ' hidden' : '';
  return `<small class="rp9-reco-absente"${cache}><br>${phraseSansReco(ctx.poseAuto)}</small>`;
}

/** Après la résolution vivante : retire (ou rend) le badge sans repeindre le tableau, et tait la carte « Optimum »
 *  qui annoncerait un autre nombre. */
export function accorderRecommandee(ctx: Pick<Ctx, 'poseAuto' | 'matrixResult'>): void {
  const gagnant = ctx.matrixResult?.winner;
  if (!gagnant) return;
  const ok = estLigneRecommandee(ctx, gagnant.placedCount);
  for (const e of Array.from(document.querySelectorAll<HTMLElement>('.rp9-reco-ligne'))) e.hidden = !ok;
  for (const e of Array.from(document.querySelectorAll<HTMLElement>('.rp9-reco-absente'))) {
    e.hidden = ok;
    e.innerHTML = `<br>${phraseSansReco(ctx.poseAuto)}`;
  }
  const carte = document.getElementById('rp9-optimum-card');
  if (carte && !ok) carte.hidden = true;
}
