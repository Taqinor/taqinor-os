// CAL106 — re-snap en masse, sorti À L'IDENTIQUE de `layoutEditor.ts` (ACAL510 : un fichier de
// 2 000 lignes ou plus ne grossit pas). `layoutEditor.ts` le ré-exporte pour ses importeurs.

/* ════════════════════════════════════════════════════════════════════════════
   CAL106 — TENIR LA CHARGE DES GRANDS CHAMPS : LE RE-SNAP EN MASSE.
   ----------------------------------------------------------------------------
   Constat mesuré : le coût qui explose sur un grand champ n'est pas le rendu,
   c'est le RE-SNAP EN MASSE. `nearestEmptyCell` balaie TOUTES les cellules de
   la lattice pour UN centre ; les trois chemins de masse (retour depuis le
   placement libre, `reenterCustomLayout` après un re-pavage, `hydrateLayout` au
   rechargement d'un dossier) l'appellent une fois PAR panneau. C'est du
   N × M : 2 000 panneaux sur une lattice de 2 000 cellules = 4 000 000 de
   distances par geste, sur le fil d'exécution de l'interface. Dimensionné pour
   la villa (quelques dizaines), jamais mesuré sur un champ.

   `resnapEnMasse` fait le MÊME travail avec un index par cases : les cellules
   vides sont rangées dans une grille de cases, et la recherche part de la case
   du centre puis s'élargit en anneaux jusqu'à ce que l'anneau suivant ne puisse
   plus contenir mieux. Le coût redevient proportionnel au voisinage, pas à la
   lattice entière.

   ÉQUIVALENCE STRICTE, PAS « À PEU PRÈS PAREIL » — c'est la condition posée par
   la tâche (« aucun chiffre de calepinage ne change ») :
     * même critère : la cellule VIDE la plus proche au carré de la distance ;
     * même départage : à distance ÉGALE, la cellule qui vient en PREMIER dans
       l'ordre de la lattice — exactement ce que produit le balayage linéaire,
       qui n'améliore que sur un `<` strict ;
     * même effet de bord : chaque centre occupe sa cellule AVANT que le centre
       suivant ne cherche la sienne (l'ordre des centres compte, et il est
       préservé).
   Le test jumeau confronte les deux implémentations sur des cas aléatoires et
   exige des ensembles d'index IDENTIQUES.
   ══════════════════════════════════════════════════════════════════════════ */
import { accordS, motModules } from './affichageErp';

/** Un centre à re-snapper (repère ENU, mètres). */
export interface CentreASnapper {
  cx: number;
  cy: number;
}

/**
 * CAL106 — RÉFÉRENCE : le balayage linéaire historique, extrait tel quel pour
 * que le test puisse confronter la version rapide à la sémantique d'origine.
 * Ce n'est pas du code mort : c'est l'étalon de l'équivalence.
 */
export function resnapNaif(
  cells: readonly { index: number; cx: number; cy: number }[],
  centres: readonly CentreASnapper[],
): number[] {
  const occupees = new Set<number>();
  const retenus: number[] = [];
  for (const p of centres) {
    let best = -1;
    let bestD = Infinity;
    for (const c of cells) {
      if (occupees.has(c.index)) continue;
      const dx = c.cx - p.cx;
      const dy = c.cy - p.cy;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = c.index;
      }
    }
    if (best >= 0) {
      occupees.add(best);
      retenus.push(best);
    }
  }
  return retenus;
}

/** Taille de case de l'index (m). Une case ≈ une travée : assez grande pour que
 *  le voisinage utile tienne en un ou deux anneaux, assez petite pour élaguer. */
const CASE_RESNAP_M = 4;

/**
 * CAL106 — re-snap en masse INDEXÉ. Rend les index de cellules occupées, dans
 * l'ordre des centres — strictement les mêmes que `resnapNaif`.
 */
export function resnapEnMasse(
  cells: readonly { index: number; cx: number; cy: number }[],
  centres: readonly CentreASnapper[],
): number[] {
  if (!cells.length || !centres.length) return [];

  // Rang de chaque cellule dans l'ORDRE DE LA LATTICE : c'est lui qui départage
  // à distance égale, comme le fait le balayage linéaire.
  const rang = new Map<number, number>();
  for (let i = 0; i < cells.length; i++) rang.set(cells[i].index, i);

  /* Clé de case NUMÉRIQUE : une `Map<number, …>` évite de fabriquer une chaîne
     à chaque sondage d'anneau — mesurable sur un grand champ. */
  const DECALAGE = 1_000_000;
  const cle = (ix: number, iy: number) => (ix + DECALAGE) * 4_000_000 + (iy + DECALAGE);
  const cases = new Map<number, number[]>(); // case → positions dans `cells`
  const cleDe = new Float64Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    const k = cle(Math.floor(cells[i].cx / CASE_RESNAP_M), Math.floor(cells[i].cy / CASE_RESNAP_M));
    cleDe[i] = k;
    const seau = cases.get(k);
    if (seau) seau.push(i);
    else cases.set(k, [i]);
  }

  // Portée maximale utile : les cases EXTRÊMES de la lattice. Elle est calculée
  // PAR CENTRE, parce qu'un centre peut tomber très loin de la lattice (un
  // dossier rechargé dans un autre repère) : une portée mesurée sur la seule
  // emprise de la lattice s'arrêterait avant de l'avoir atteinte, et rendrait
  // « aucune cellule » là où le balayage linéaire en trouvait une.
  let ixMin = Infinity; let ixMax = -Infinity; let iyMin = Infinity; let iyMax = -Infinity;
  for (const c of cells) {
    const ix = Math.floor(c.cx / CASE_RESNAP_M);
    const iy = Math.floor(c.cy / CASE_RESNAP_M);
    if (ix < ixMin) ixMin = ix;
    if (ix > ixMax) ixMax = ix;
    if (iy < iyMin) iyMin = iy;
    if (iy > iyMax) iyMax = iy;
  }

  const retenus: number[] = [];

  for (const p of centres) {
    const cx0 = Math.floor(p.cx / CASE_RESNAP_M);
    const cy0 = Math.floor(p.cy / CASE_RESNAP_M);
    let best = -1;
    let bestRang = Infinity;
    let bestD = Infinity;
    // Assez d'anneaux pour couvrir TOUTE la lattice depuis CE centre.
    const anneauMax = Math.max(
      Math.abs(cx0 - ixMin), Math.abs(cx0 - ixMax),
      Math.abs(cy0 - iyMin), Math.abs(cy0 - iyMax),
    ) + 1;

    const examiner = (ix: number, iy: number) => {
      const seau = cases.get(cle(ix, iy));
      if (!seau) return;
      // Un seau ne contient QUE des cellules encore libres (voir le retrait
      // plus bas) : plus aucun test d'occupation n'est nécessaire ici.
      for (let j = 0; j < seau.length; j++) {
        const pos = seau[j];
        const c = cells[pos];
        const dx = c.cx - p.cx;
        const dy = c.cy - p.cy;
        const d = dx * dx + dy * dy;
        // `<` strict pour la distance ; à ÉGALITÉ, le rang le plus petit gagne
        // — le même départage que le balayage linéaire d'origine.
        if (d < bestD || (d === bestD && pos < bestRang)) {
          bestD = d;
          best = c.index;
          bestRang = pos;
        }
      }
    };

    for (let r = 0; r <= anneauMax; r++) {
      if (r === 0) examiner(cx0, cy0);
      else {
        for (let ix = cx0 - r; ix <= cx0 + r; ix++) {
          examiner(ix, cy0 - r);
          examiner(ix, cy0 + r);
        }
        for (let iy = cy0 - r + 1; iy <= cy0 + r - 1; iy++) {
          examiner(cx0 - r, iy);
          examiner(cx0 + r, iy);
        }
      }
      // Distance minimale garantie de l'anneau SUIVANT : si le meilleur trouvé
      // est déjà plus proche, aucun anneau plus loin ne peut faire mieux.
      if (best >= 0) {
        const plancher = r * CASE_RESNAP_M;
        if (bestD <= plancher * plancher) break;
      }
    }

    if (best >= 0) {
      /* La cellule prise SORT de son seau : les centres suivants ne la
         reverront jamais. Sans ce retrait, les derniers centres re-balaient
         les cellules déjà occupées et le coût remonte au N² qu'on supprime —
         mesuré sur 2 000 centres / 2 000 cellules (le pire cas : la lattice
         finit saturée) : 154 ms AVEC re-balayage — donc PLUS LENT que les
         ~120 ms du balayage linéaire, l'index était devenu un ralentisseur —
         contre 20-48 ms une fois les cellules prises retirées de l'index. */
      const seau = cases.get(cleDe[bestRang]);
      if (seau) {
        const j = seau.indexOf(bestRang);
        if (j >= 0) {
          seau[j] = seau[seau.length - 1];
          seau.pop();
          if (!seau.length) cases.delete(cleDe[bestRang]);
        }
      }
      retenus.push(best);
    }
  }
  return retenus;
}

/** Lot 67 (d7) — au-delà de cet écart (m), une case reprise n'est plus « à sa place » : le millimètre, loin d'un pas. */
const ECART_REPOSE_M = 1e-3;

/**
 * Lot 67 (d7) — REJOUER UNE POSE ENREGISTRÉE NE LA DÉPLACE PAS. Le pavage refait à l'activation d'un pan peut tomber à
 * un autre pas entre rangées que celui de la pose (le pas tient l'ombre d'hiver à la latitude du calcul, qui passe du
 * lieu de repli au lieu tracé quand le site est localisé après la pose) : le re-snap au plus proche reposait alors une
 * rangée entière 12 cm plus loin (renumérotée, sortie des chaînes, production en baisse) et le document changeait sans
 * geste. Chaque case reprise loin de son centre enregistré y est ramenée, dans la lattice et dans la grille d'un plan
 * COPIÉ (jamais modifié sur place : il peut venir d'un cache). Une pose déjà sur la lattice rend le même plan.
 */
export function ramenerAuxCentres<L extends { grid: { panels: P[] } }, P extends { cx: number; cy: number }>(
  plan: L,
  cells: { cx: number; cy: number }[],
  centres: readonly CentreASnapper[],
  reposes: readonly number[],
): L {
  let panels: P[] | null = null;
  reposes.forEach((idx, k) => {
    const c = centres[k];
    const cell = cells[idx];
    if (!c || !cell || Math.hypot(cell.cx - c.cx, cell.cy - c.cy) <= ECART_REPOSE_M) return;
    panels ??= plan.grid.panels.slice();
    cells[idx] = { ...cell, cx: c.cx, cy: c.cy };
    if (panels[idx]) panels[idx] = { ...panels[idx], cx: c.cx, cy: c.cy };
  });
  return panels ? { ...plan, grid: { ...plan.grid, panels } } : plan;
}

/* ════════════════════════════════════════════════════════════════════════════
   Lot 69 (contre-vérification, R1) — RAMENER SANS CONTRÔLE POSAIT DES PANNEAUX INVALIDES.
   ----------------------------------------------------------------------------
   Un recalcul qui n'est pas un geste de pose (facture, section du Rail) ramenait chaque case à son ancien centre dès
   que l'origine du plan (`ring[0]`) n'avait pas bougé. Or la pente change la profondeur en plan d'un panneau sans
   toucher l'origine : mesuré 30° → 20°, rangées qui se chevauchent de 0,026 m et 8 panneaux dans le retrait ; 40° → 15°,
   0,327 m de chevauchement. Ces poses partaient au document (nombre de panneaux et production faux).
   Deux gardes : (1) on ne ramène que si l'EMPREINTE DU PLAN est inchangée (`empreintePlan`) ; (2) après le retour,
   chaque case est validée (`ramenerSiValide`) — une seule case invalide annule le retour pour tout le pan, qui garde
   alors le re-snap normal (le comportement d'avant).
   ══════════════════════════════════════════════════════════════════════════ */

/** Le plan tel que la garde (1) le lit (les champs de `LayoutPlan` qu'elle compare). */
export interface PlanComparable {
  pack: { origin: readonly [number, number]; ringENU?: readonly (readonly [number, number])[]; azimuthDeg: number; tiltDeg?: number; family?: string; areaM2?: number; usableAreaM2?: number };
  grid: { panels: readonly { cx: number; cy: number }[]; panelOrientation?: string; slopeLenM?: number; rowWidthM?: number; footprintPerPanelM2?: number; count?: number; kwc?: number; chassis?: unknown };
  tiltDeg: number;
  family: string;
  flush: boolean;
}

/** Axes (u le long des rangées, s l'empilement) de l'azimut du pavage — ceux de `freeLayout.geomAxes`. */
function axesDe(azimuthDeg: number): { u: [number, number]; s: [number, number] } {
  const az = (azimuthDeg * Math.PI) / 180;
  const f: [number, number] = [Math.sin(az), Math.cos(az)];
  return { u: [-f[1], f[0]], s: f };
}

/**
 * Lot 69 (R1) — l'EMPREINTE d'un plan, tout ce qui fait la place d'un panneau SAUF le pas entre rangées : origine,
 * anneau du pan, azimut, inclinaison, famille, pose affleurante, sens, cotes du module et sa puissance, châssis, aires
 * (obstacles, débord), colonnes du pavage et première rangée (retraits latéral et d'extrémité, débord). Deux plans
 * d'empreinte égale ne diffèrent que par le pas (le cas du Lot 67 d7 : la latitude du calcul a changé). null sans plan.
 */
export function empreintePlan(plan: PlanComparable | null | undefined): string | null {
  if (!plan?.pack || !plan.grid) return null;
  const { pack, grid } = plan;
  const { u, s } = axesDe(pack.azimuthDeg);
  const mm = (x: number) => Math.round(x * 1000);
  const colonnes = [...new Set(grid.panels.map((p) => mm(p.cx * u[0] + p.cy * u[1])))].sort((a, b) => a - b);
  const vs = grid.panels.map((p) => mm(p.cx * s[0] + p.cy * s[1]));
  const n = Number(grid.count);
  return JSON.stringify({
    origine: pack.origin, anneau: pack.ringENU ?? null, azimut: pack.azimuthDeg, penteDuPack: pack.tiltDeg ?? null,
    familleDuPack: pack.family ?? null, aire: pack.areaM2 ?? null, utile: pack.usableAreaM2 ?? null,
    inclinaison: plan.tiltDeg, famille: plan.family, affleurant: plan.flush,
    sens: grid.panelOrientation ?? null, long: grid.slopeLenM ?? null, large: grid.rowWidthM ?? null, empreinte: grid.footprintPerPanelM2 ?? null,
    watt: n > 0 && Number.isFinite(Number(grid.kwc)) ? Math.round((Number(grid.kwc) / n) * 1e6) : null,
    chassis: grid.chassis ?? null, colonnes, premiereRangee: vs.length ? Math.min(...vs) : null,
  });
}

/** La géométrie d'une case pour la garde (2) : axes du pavage, profondeur EN PLAN d'un panneau, pas des rangées. */
export interface GeometrieCases {
  u: readonly [number, number];
  s: readonly [number, number];
  depthM: number;
  rowPitchM?: number;
}

const EPS_CASE_M = 1e-4;

/**
 * Lot 69 (R1) — `ramenerAuxCentres`, mais SEULEMENT si chaque case ramenée reste posable. La zone posable d'une colonne
 * du pavage est la suite de ses cases valides CONSÉCUTIVES (une rangée manquante — obstacle, rive — la coupe) : les
 * cases du nouveau pavage sont, par construction, dans le pan, hors retraits et hors obstacles. Une case ramenée doit
 * tomber dans une colonne du pavage, tenir entière dans une de ses zones posables, et ne chevaucher aucune autre case
 * occupée de sa colonne. Une seule case invalide : rien n'est ramené (null), `cells` reste intact et l'appelant garde le
 * re-snap normal. Valide : `cells` est mis à jour comme par `ramenerAuxCentres`, et le plan copié est rendu.
 */
export function ramenerSiValide<L extends { grid: { panels: P[] } }, P extends { cx: number; cy: number }>(
  plan: L,
  cells: { cx: number; cy: number }[],
  centres: readonly CentreASnapper[],
  reposes: readonly number[],
  g: GeometrieCases,
): L | null {
  const d = g.depthM;
  if (!(d > 0)) return null;
  const uv = (c: { cx: number; cy: number }): [number, number] => [c.cx * g.u[0] + c.cy * g.u[1], c.cx * g.s[0] + c.cy * g.s[1]];
  // Colonnes du pavage NEUF (avant tout retour) : clé au millimètre → abscisse et ordonnées des cases.
  const colonnes = new Map<number, { u: number; vs: number[] }>();
  for (const c of cells) {
    const [cu, cv] = uv(c);
    const k = Math.round(cu * 1000);
    const col = colonnes.get(k);
    if (col) col.vs.push(cv);
    else colonnes.set(k, { u: cu, vs: [cv] });
  }
  const zones = new Map<number, [number, number][]>();
  for (const [k, col] of colonnes) {
    const vs = col.vs.sort((a, b) => a - b);
    let pas = Number(g.rowPitchM);
    if (!(pas > 0)) {
      pas = Infinity;
      for (let i = 1; i < vs.length; i++) if (vs[i] - vs[i - 1] > EPS_CASE_M) pas = Math.min(pas, vs[i] - vs[i - 1]);
    }
    const z: [number, number][] = [];
    for (let i = 0; i < vs.length; i++) {
      if (i > 0 && vs[i] - vs[i - 1] <= pas + EPS_CASE_M) z[z.length - 1][1] = vs[i] + d / 2;
      else z.push([vs[i] - d / 2, vs[i] + d / 2]);
    }
    zones.set(k, z);
  }
  const copie = cells.slice();
  const candidat = ramenerAuxCentres(plan, copie, centres, reposes);
  if (candidat === plan) return plan; // rien à ramener : la pose est déjà sur le pavage
  const parColonne = new Map<number, number[]>();
  for (const idx of reposes) {
    const c = copie[idx];
    if (!c) return null;
    const [cu, cv] = uv(c);
    const k0 = Math.round(cu * 1000);
    const k = [k0, k0 - 1, k0 + 1].find((kk) => colonnes.has(kk) && Math.abs(colonnes.get(kk)!.u - cu) <= 1e-3);
    if (k === undefined) return null; // hors des colonnes du pavage
    if (!zones.get(k)!.some(([a, b]) => cv - d / 2 >= a - EPS_CASE_M && cv + d / 2 <= b + EPS_CASE_M)) return null; // hors zone posable
    const l = parColonne.get(k);
    if (l) l.push(cv);
    else parColonne.set(k, [cv]);
  }
  for (const l of parColonne.values()) {
    l.sort((a, b) => a - b);
    for (let i = 1; i < l.length; i++) if (l[i] - l[i - 1] < d - EPS_CASE_M) return null; // chevauchement
  }
  for (let i = 0; i < copie.length; i++) cells[i] = copie[i];
  return candidat;
}

/* ════════════════════════════════════════════════════════════════════════════
   R75 — « Appliquer ce plan » (Remplir automatiquement) : le bandeau dit ce qui
   est posé, combien le plan en annonçait, et pourquoi il en manque.
   ----------------------------------------------------------------------------
   Le re-snap ne fabrique aucun emplacement : il repose au plus autant de modules
   que la disposition EN COURS du pan offre de cellules (la grille du gagnant
   vivant, pas celle du plan moteur). Un plan de 16 sur une grille de 8 cellules
   en repose donc 8 — c'était dit « 8 modules reposés », sans un mot sur les 16
   annoncés. Le compte posé reste celui du re-snap : rien n'est inventé.
   ══════════════════════════════════════════════════════════════════════════ */

/** Le nombre de modules que le plan ANNONCE — celui que « Remplir automatiquement » a
 *  affiché (`preuve.total_retenu`, sinon `total_modules`) ; sinon les positions lues. */
export function modulesAnnoncesParLePlan(resultat: unknown, positionsLues: number): number {
  const r = resultat as { preuve?: { total_retenu?: unknown }; total_modules?: unknown } | null | undefined;
  for (const v of [r?.preuve?.total_retenu, r?.total_modules]) {
    const n = Math.trunc(Number(v));
    if (v != null && Number.isFinite(n) && n > 0) return n;
  }
  return Math.max(0, positionsLues);
}

/** La phrase du bandeau après « Appliquer ce plan ». `emplacements` = cellules de la
 *  disposition en cours ; `positions` = modules que le plan rendu décrit vraiment. */
export function phrasePlanApplique(
  o: { annonces: number; reposes: number; emplacements: number; positions: number },
  fmt: (n: number) => string,
): string {
  const retour = 'Ctrl+Z revient à la disposition précédente.';
  if (o.reposes >= o.annonces) return `Plan du moteur appliqué — ${fmt(o.reposes)} ${motModules(o.reposes)} reposé${accordS(o.reposes)}. ${retour}`;
  // La grille en cours borne le re-snap dès qu'il repose moins que les positions lues ; sinon c'est le plan rendu.
  const raison = o.reposes < o.positions
    ? `la disposition en cours de ce pan n'offre que ${fmt(o.emplacements)} emplacements`
    : `le plan rendu ne décrit que ${fmt(o.positions)} positions de modules`;
  return `Plan du moteur appliqué en partie — ${fmt(o.reposes)} ${motModules(o.reposes)} reposé${accordS(o.reposes)} sur les ${fmt(o.annonces)} du plan : ${raison}. ${retour}`;
}

/** R75 — le bandeau « Plan du moteur appliqué — N modules reposés » ne dit vrai que tant que
 *  la pose garde ce compte : dès que le compte posé change (cible saisie, re-pavage, panneau
 *  ajouté ou retiré), il s'efface. Un bandeau écrit depuis par un autre geste n'est pas touché. */
export function creerBandeauDuPlan(lire: () => string, effacer: () => void) {
  let note: { texte: string; compte: number } | null = null;
  return {
    retenir(texte: string, compte: number) {
      note = { texte, compte };
    },
    suivre(compte: number) {
      if (!note) return;
      if (lire() !== note.texte) { note = null; return; }
      if (compte === note.compte) return;
      effacer();
      note = null;
    },
  };
}
