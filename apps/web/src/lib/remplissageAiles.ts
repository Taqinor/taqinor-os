// Lot 69 — pose par ailes d'un contour en L / en T : deux grilles au lieu d'une seule pour toute la
// forme (l'autre découpe, en ailes convexes, est dans `remplissageAilesConvexes.ts`). PUR (mètres locaux). Les règles de pose restent celles du moteur appelant : chaque panneau
// est jugé par SON test, sur le contour ENTIER.
//
// Le toit est COUPÉ d'un trait droit, le long des rangées ou en travers ; chaque côté reçoit sa propre
// grille (portrait ou paysage), et l'écart réglementaire sépare les deux. Une marge plus petite ne fait
// jamais perdre de panneaux À CETTE COUPE, par construction : les rangées essayées sont fixes par rapport au TOIT
// (jamais par rapport aux marges), les colonnes sont comptées sur les bandes libres exactes
// (`bandesLibres.ts`), et toutes les coupes sont comparées. Réduire une marge n'enlève donc aucune pose.
import { findReflexVertexIndex } from '../scripts/roofPro11/ailes';
import { remplirAilesConvexes } from './remplissageAilesConvexes';
import { bandesDansLeToit, horsObstacles, obstacleEnBandes, type Bande, type ToitEnBandes } from './bandesLibres';
import { PAS_DEPART_M } from './departRangees';
import { makeCellTests, makeClearanceAt } from './estimatorBrainGeom';
import { projectRingENU, ringUVBounds, uvToENU } from './roofGrid';
import { type LngLat } from './roof';
import { extremityTotalM, type PerimeterSetbacks } from './roofPro2';

type Pt = [number, number];

/** Une pose possible du module : largeur le long de la rangée, profondeur en plan, pas de rangée. */
export interface PoseAile<O extends string> {
  orient: O;
  largeurM: number;
  profondeurM: number;
  pasRangeeM: number;
}

export interface PanneauAile<O extends string> {
  cx: number;
  cy: number;
  orient: O;
}

export interface EntreeAiles<O extends string> {
  anneau: Pt[];
  azimutDeg: number;
  poses: PoseAile<O>[];
  jeuColonneM: number;
  /** Marge aux bords EXTRÊMES du toit : bouts de rangée (les deux), puis bas et haut. */
  lateralM: number;
  extremiteM: number;
  /** Marge à TOUTE rive, coin rentrant compris. Absente : la plus petite des deux marges ci-dessus. */
  acrotereM?: number;
  debordM?: number;
  tolM?: number;
  obstructions?: Pt[][];
  degagementDe?: (i: number) => number;
  /** La règle du moteur (rive, obstacles) : les 4 coins puis le centre. Elle a le dernier mot. */
  cellulePosable: (coins: Pt[], centre: Pt) => boolean;
}

const EPS = 1e-6;
/** Arrondi des calculs de colonnes : bien plus fin que le micron laissé à la règle exacte. */
const ARRONDI = 1e-9;
/** Coins rentrants dont l'altitude sert de repère aux rangées (borne du calcul sur un contour très découpé). */
const MAX_REPERES = 4;

/** Borne DURE du temps de calcul (lot 69), le balayage des départs coûtant cher devant le moteur : au-delà de ce nombre
 *  de panneaux en pose unique, aucune aile n'est tentée ; la coupe en deux grilles ne l'est pas non plus sur un toit dont
 *  la SURFACE en logerait davantage. */
export const BUDGET_PANNEAUX = 300;

/** Une rangée : son bord bas et les positions possibles du bord gauche d'un panneau. */
interface Rangee {
  v0: number;
  bandes: Bande[];
}

/** Un côté de la coupe : une grille (pose, rangées, colonne de référence) limitée à [de, a] le long des rangées. */
interface Cote<O extends string> {
  pose: PoseAile<O>;
  rangees: Rangee[];
  phase: number;
  de: number;
  a: number;
}

/** Pour chaque nombre de panneaux `n`, le côté qui le loge en laissant le plus de place à l'autre.
 *  `bord` est compté depuis le côté lui-même : plus petit = moins de place prise. */
type Frontiere<O extends string> = { bord: number; cote: Cote<O> }[];

function noter<O extends string>(f: Frontiere<O>, n: number, bord: number, cote: () => Cote<O>): void {
  if (n > 0 && (!f[n] || bord < f[n].bord - EPS)) f[n] = { bord, cote: cote() };
}

/** Les départs de rangée essayés : tous les 5 cm depuis chaque repère du TOIT, vers le haut (bord bas du panneau) et
 *  vers le bas (bord haut). Une marge multiple de 5 cm est ainsi serrée au plus juste contre chaque rive. */
function departsFixes(reperes: number[], profondeur: number, pas: number): number[] {
  const vus = new Map<number, number>();
  for (let k = 0; k * PAS_DEPART_M < pas; k++) {
    for (const r of reperes) {
      for (const v of [r + k * PAS_DEPART_M, r - k * PAS_DEPART_M - profondeur]) {
        const d = v - reperes[0] - Math.floor((v - reperes[0]) / pas + EPS) * pas;
        const cle = Math.round(d * 1000);
        if (!vus.has(cle)) vus.set(cle, reperes[0] + d);
      }
    }
  }
  return [...vus.values()];
}

/** Les colonnes de référence qui comptent, une par position dans l'entraxe `pas`. */
function phases(bords: number[], pas: number): number[] {
  const vus = new Map<number, number>();
  for (const b of bords) {
    const cle = Math.round((b - Math.floor(b / pas + ARRONDI) * pas) / ARRONDI);
    if (!vus.has(cle)) vus.set(cle, b);
  }
  return [...vus.values()];
}

/** Rangs des colonnes de la grille passant par `phase` qui tombent dans la bande. */
const rangs = ([a, b]: Bande, phase: number, pas: number): [number, number] => [Math.ceil((a - phase) / pas - ARRONDI), Math.floor((b - phase) / pas + ARRONDI)];

/** Coupe le long des rangées : ce que logent les k premières, et les k dernières, avec une seule grille. */
function couperEnTravers<O extends string>(pose: PoseAile<O>, rangees: Rangee[], pas: number, bas: Frontiere<O>, haut: Frontiere<O>): void {
  const partout = { de: -Infinity, a: Infinity };
  for (const phase of phases(rangees.flatMap((r) => r.bandes.map((b) => b[0])), pas)) {
    const comptes = rangees.map((r) => r.bandes.reduce((n, b) => { const [i, j] = rangs(b, phase, pas); return n + Math.max(0, j - i + 1); }, 0));
    let n = 0;
    comptes.forEach((c, i) => {
      n += c;
      if (c) noter(bas, n, rangees[i].v0 + pose.profondeurM, () => ({ pose, rangees: rangees.slice(0, i + 1), phase, ...partout }));
    });
    n = 0;
    for (let i = comptes.length - 1; i >= 0; i--) {
      n += comptes[i];
      if (comptes[i]) noter(haut, n, -rangees[i].v0, () => ({ pose, rangees: rangees.slice(i), phase, ...partout }));
    }
  }
}

/** Coupe en travers des rangées : ce que logent les colonnes de gauche (`sens` 1) ou de droite (-1), cumulées depuis la rive. */
function couperEnLong<O extends string>(pose: PoseAile<O>, rangees: Rangee[], pas: number, sens: 1 | -1, f: Frontiere<O>): void {
  const bandes = rangees.flatMap((r) => r.bandes);
  for (const phase of phases(bandes.map((b) => b[sens > 0 ? 0 : 1]), pas)) {
    const parColonne = new Map<number, number>();
    for (const b of bandes) {
      const [i, j] = rangs(b, phase, pas);
      for (let k = i; k <= j; k++) parColonne.set(k, (parColonne.get(k) ?? 0) + 1);
    }
    let n = 0;
    for (const k of [...parColonne.keys()].sort((x, y) => sens * (x - y))) {
      n += parColonne.get(k)!;
      const u0 = phase + k * pas;
      noter(f, n, sens > 0 ? u0 + pose.largeurM : -u0, () => ({ pose, rangees, phase, ...(sens > 0 ? { de: -Infinity, a: u0 + EPS } : { de: u0 - EPS, a: Infinity }) }));
    }
  }
}

/** La paire de côtés qui loge le plus en laissant `jeu` entre eux (un côté peut rester seul). */
function assembler<O extends string>(p: Frontiere<O>, q: Frontiere<O>, jeu: number, mieux: { n: number; cotes: Cote<O>[] }): void {
  for (let i = p.length - 1; i >= 0; i--) {
    if (i && !p[i]) continue;
    for (let j = q.length - 1; i + j > mieux.n && j >= 0; j--) {
      if (j && !q[j]) continue;
      if (i && j && p[i].bord + jeu > -q[j].bord + EPS) continue;
      mieux.n = i + j;
      mieux.cotes = [...(i ? [p[i].cote] : []), ...(j ? [q[j].cote] : [])];
      break;
    }
  }
}

/** Le toit dans le repère des rangées, avec ses bornes ; un micron en deçà de la règle exacte, qui a le dernier mot. */
function enRepere<O extends string>(e: EntreeAiles<O>) {
  const az = (e.azimutDeg * Math.PI) / 180;
  const s: Pt = [Math.sin(az), Math.cos(az)];
  const u: Pt = [-s[1], s[0]];
  const enUV = ([x, y]: Pt): Pt => [x * u[0] + y * u[1], x * s[0] + y * s[1]];
  const b = ringUVBounds(e.anneau, u, s);
  const jeu = (e.debordM ?? 0) + (e.tolM ?? 1e-3) - EPS;
  const ring = e.anneau.map(enUV);
  const toit: ToitEnBandes = {
    ring,
    obstacles: (e.obstructions ?? []).map((o) => obstacleEnBandes(o.map(enUV))),
    degagementDe: (i) => (e.degagementDe?.(i) ?? 0) + EPS,
    margeM: (e.acrotereM ?? Math.min(e.lateralM, e.extremiteM)) - jeu,
    gauche: b.uMin + e.lateralM - jeu,
    droite: b.uMax - e.lateralM + jeu,
  };
  // Un coin rentrant ou une fente passe ENTRE les coins d'un panneau : chaque arête compte aussi comme un obstacle.
  // Un débord autorisé fait dépasser le panneau du contour : ce contrôle ne s'applique qu'à un toit sans débord.
  const rives: ToitEnBandes = { ...toit, obstacles: (e.debordM ?? 0) > 0 ? [] : ring.map((a, i) => obstacleEnBandes([a, ring[(i + 1) % ring.length]])), degagementDe: () => Math.max(0, toit.margeM) };
  const [vDebut, vFin] = [b.vMin + e.extremiteM - jeu, b.vMax - e.extremiteM + jeu];
  const rentrants = ring.filter((_, i) => estRentrant(ring, i)).map((p) => p[1]).slice(0, MAX_REPERES);
  return { toENU: uvToENU(u, s), toit, rives, vDebut, vFin, reperes: [b.vMin, b.vMax, ...rentrants] };
}

function estRentrant(ring: Pt[], i: number): boolean {
  const virage = (k: number) => {
    const [a, b, c] = [ring[(k + ring.length - 1) % ring.length], ring[k], ring[(k + 1) % ring.length]];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  };
  return virage(i) * aireSignee(ring) < 0;
}

function aireSignee(ring: Pt[]): number {
  return ring.reduce((t, a, k) => { const b = ring[(k + 1) % ring.length]; return t + (a[0] * b[1] - b[0] * a[1]) / 2; }, 0);
}

/** Les positions libres de la rangée posée en `v0`. */
function rangeeEn<O extends string>(r: ReturnType<typeof enRepere>, pose: PoseAile<O>, v0: number): Rangee {
  const { largeurM: w, profondeurM: d } = pose;
  const dedans = bandesDansLeToit(r.toit, v0, v0 + d, w);
  // Marge nulle : le contour peut toucher le panneau, pas y entrer de plus d'un millimètre.
  const m = r.toit.margeM > 0 ? 0 : 1e-3;
  const auxRives = dedans.length ? horsObstacles(r.rives, dedans.map(([a, b]): Bande => [a + m, b + m]), v0 + m, v0 + d - m, w - 2 * m).map(([a, b]): Bande => [a - m, b - m]) : [];
  return { v0, bandes: auxRives.length ? horsObstacles(r.toit, auxRives, v0, v0 + d, w) : [] };
}

/** La meilleure pose en deux grilles, ou `[]` si le contour est convexe. */
export function remplirParAiles<O extends string>(e: EntreeAiles<O>): PanneauAile<O>[] {
  if (findReflexVertexIndex(e.anneau) < 0) return [];
  const r = enRepere(e);
  const enTravers = e.poses.map((): [Frontiere<O>, Frontiere<O>] => [[], []]);
  const [gauche, droite]: [Frontiere<O>, Frontiere<O>] = [[], []];
  e.poses.forEach((pose, i) => {
    const pas = pose.largeurM + e.jeuColonneM;
    for (const depart of departsFixes(r.reperes, pose.profondeurM, pose.pasRangeeM)) {
      const rangees: Rangee[] = [];
      for (let v0 = depart + Math.ceil((r.vDebut - depart) / pose.pasRangeeM) * pose.pasRangeeM; v0 + pose.profondeurM <= r.vFin; v0 += pose.pasRangeeM) rangees.push(rangeeEn(r, pose, v0));
      couperEnTravers(pose, rangees, pas, ...enTravers[i]);
      couperEnLong(pose, rangees, pas, 1, gauche);
      couperEnLong(pose, rangees, pas, -1, droite);
    }
  });
  const mieux: { n: number; cotes: Cote<O>[] } = { n: 0, cotes: [] };
  const jeuV = (p: PoseAile<O>) => p.pasRangeeM - p.profondeurM;
  enTravers.forEach(([bas], i) => enTravers.forEach(([, haut], j) => assembler(bas, haut, Math.max(jeuV(e.poses[i]), jeuV(e.poses[j])), mieux)));
  assembler(gauche, droite, e.jeuColonneM, mieux);
  return mieux.cotes.flatMap((c) => panneauxDuCote(e, r.toENU, c));
}

function panneauxDuCote<O extends string>(e: EntreeAiles<O>, toENU: (u: number, v: number) => Pt, c: Cote<O>): PanneauAile<O>[] {
  const { largeurM: w, profondeurM: d, orient } = c.pose;
  const pas = w + e.jeuColonneM;
  return c.rangees.flatMap(({ v0, bandes }) => bandes.flatMap((b) => {
    const [i, j] = rangs(b, c.phase, pas);
    const out: PanneauAile<O>[] = [];
    for (let k = i; k <= j; k++) {
      const u0 = c.phase + k * pas;
      if (u0 < c.de || u0 > c.a) continue;
      const centre = toENU(u0 + w / 2, v0 + d / 2);
      const coins = [toENU(u0, v0), toENU(u0 + w, v0), toENU(u0 + w, v0 + d), toENU(u0, v0 + d)];
      if (e.cellulePosable(coins, centre)) out.push({ cx: centre[0], cy: centre[1], orient });
    }
    return out;
  }));
}

/** Le contour a-t-il un coin rentrant ? (jugé en mètres : le seuil de `ailes.ts` est métrique). */
export function contourRentrant(ring: LngLat[]): boolean {
  return ring.length > 3 && findReflexVertexIndex(projectRingENU(ring).ringENU) >= 0;
}

/** La géométrie de pose d'un pan, telle que les moteurs la tiennent. */
export interface PanAPaver {
  anneau: Pt[];
  azimutDeg: number;
  obstructions: Pt[][];
  degagementsM?: number[];
  degagementM: number;
  retraits: PerimeterSetbacks;
  debordM: number;
  tolM: number;
  jeuColonneM: number;
}

/** Le rectangle (quatre coins dans l'ordre) reste-t-il à `marge` des SOMMETS du contour, sans qu'aucune arête ne le
 *  traverse ? Les quatre coins seuls ne le voient pas : coin rentrant ou fente passent entre eux. */
function degageDuContour(anneau: Pt[], coins: Pt[], marge: number): boolean {
  const [o, a, , b] = coins;
  const L = Math.hypot(a[0] - o[0], a[1] - o[1]), H = Math.hypot(b[0] - o[0], b[1] - o[1]);
  const local = anneau.map(([x, y]): Pt => [
    ((x - o[0]) * (a[0] - o[0]) + (y - o[1]) * (a[1] - o[1])) / L,
    ((x - o[0]) * (b[0] - o[0]) + (y - o[1]) * (b[1] - o[1])) / H,
  ]);
  return local.every((p, i) => {
    if (Math.hypot(Math.max(-p[0], 0, p[0] - L), Math.max(-p[1], 0, p[1] - H)) < marge) return false;
    // l'arête [p, q] entre-t-elle dans le rectangle rentré d'un millimètre ?
    const q = local[(i + 1) % local.length];
    let t0 = 0, t1 = 1;
    for (const [k, taille] of [[0, L], [1, H]]) {
      const d = q[k] - p[k];
      if (Math.abs(d) < EPS) {
        if (p[k] <= 1e-3 || p[k] >= taille - 1e-3) return true;
      } else {
        const x = (1e-3 - p[k]) / d, y = (taille - 1e-3 - p[k]) / d;
        t0 = Math.max(t0, Math.min(x, y));
        t1 = Math.min(t1, Math.max(x, y));
      }
    }
    return t0 >= t1;
  });
}

/** La pose par ailes si elle loge STRICTEMENT plus que `deja`, sinon `deja` tel quel : la plus fournie de la coupe en
 *  deux grilles et des ailes convexes (à égalité, la coupe). */
export function auMieuxDesAiles<T extends { cx: number; cy: number }, O extends string>(
  deja: T[],
  pan: PanAPaver,
  poses: PoseAile<O>[],
): T[] | PanneauAile<O>[] {
  if (deja.length > BUDGET_PANNEAUX || pan.anneau.length < 4 || findReflexVertexIndex(pan.anneau) < 0) return deja;
  const t = makeCellTests(pan.anneau, pan.obstructions, pan.degagementsM, pan.degagementM, pan.retraits.parapetM, pan.debordM, pan.tolM);
  const entree: EntreeAiles<O> = {
    anneau: pan.anneau,
    azimutDeg: pan.azimutDeg,
    poses,
    jeuColonneM: pan.jeuColonneM,
    lateralM: pan.retraits.lateralM,
    extremiteM: extremityTotalM(pan.retraits),
    acrotereM: pan.retraits.parapetM,
    debordM: pan.debordM,
    tolM: pan.tolM,
    obstructions: pan.obstructions,
    degagementDe: makeClearanceAt(pan.degagementsM, pan.degagementM),
    // Un débord autorisé fait dépasser le panneau du contour : le contrôle des sommets ne s'applique qu'à un toit sans débord.
    cellulePosable: (coins, centre) => t.cellInside(coins) && !t.hitsObstruction([...coins, centre])
      && (pan.debordM > 0 || degageDuContour(pan.anneau, coins, pan.retraits.parapetM - pan.tolM)),
  };
  const capacite = Math.abs(aireSignee(pan.anneau)) / Math.min(...poses.map((p) => (p.largeurM + pan.jeuColonneM) * p.pasRangeeM));
  const coupe = capacite > BUDGET_PANNEAUX ? [] : remplirParAiles(entree);
  const convexes = remplirAilesConvexes(entree);
  const ailes = convexes.length > coupe.length ? convexes : coupe;
  return ailes.length > deja.length ? ailes : deja;
}

/** Les deux grilles « mixtes » d'un toit plat, calculées seulement si elles sont lues. `ailes` : la pose par ailes si elle
 *  loge plus que la meilleure pose unique — la seule que le remplissage AUTOMATIQUE retient. `mixte` : la plus fournie des
 *  trois, avec l'ancien mélange rangée par rangée (que l'automatique ne retient jamais : ses rangées peuvent être trop serrées). */
export function grillesMixtes<P extends { cx: number; cy: number }, G extends { count: number; panels: P[] }, O extends string>(
  unique: G,
  pan: PanAPaver,
  poses: PoseAile<O>[],
  enGrille: (panels: P[], parAiles?: true) => G,
  ancien: () => P[],
): { readonly ailes: G | undefined; readonly mixte: G } {
  let parAiles: { grille?: G } | undefined;
  let mixte: G | undefined;
  const lireAiles = () => {
    if (!parAiles) {
      const panels = auMieuxDesAiles(unique.panels, pan, poses);
      parAiles = { grille: panels === unique.panels ? undefined : enGrille(panels as P[], true) };
    }
    return parAiles.grille;
  };
  const lireMixte = () => {
    const deja = lireAiles() ?? unique;
    const panels = ancien();
    return panels.length > deja.count ? enGrille(panels) : deja;
  };
  return { get ailes() { return lireAiles(); }, get mixte() { return (mixte ??= lireMixte()); } };
}

/** La pose par ailes mise en grille (cotes de la pose dominante) si elle loge plus que `meilleure`, sinon rien. */
export function grilleDesAiles<G extends { panels: { cx: number; cy: number }[] }>(
  meilleure: G,
  grilles: { portrait: G; landscape: G },
  wattParPanneau: number,
  pan: PanAPaver,
  poses: PoseAile<'portrait' | 'landscape'>[],
): (G & { count: number; kwc: number }) | undefined {
  const ailes = auMieuxDesAiles(meilleure.panels, pan, poses);
  if (ailes === meilleure.panels) return undefined;
  const portraits = (ailes as PanneauAile<'portrait' | 'landscape'>[]).filter((p) => p.orient === 'portrait').length;
  const dominante = portraits * 2 >= ailes.length ? grilles.portrait : grilles.landscape;
  return { ...dominante, count: ailes.length, kwc: (ailes.length * wattParPanneau) / 1000, panels: ailes };
}
