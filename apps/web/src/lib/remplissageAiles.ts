// Lot 69 — pose par ailes d'un contour en L / en T : une grille par aile convexe au lieu d'une
// grille unique pour toute la forme. PUR (mètres locaux). Les règles de pose restent celles du
// moteur appelant : chaque cellule est jugée par SON test, sur le contour ENTIER.
import { findReflexVertexIndex, splitIntoConvexWings } from '../scripts/roofPro11/ailes';
import { makeCellTests } from './estimatorBrainGeom';
import { projectRingENU } from './roofGrid';
import { pointInPolygon, type LngLat } from './roof';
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
  /** Recul du départ du balayage : bouts de rangée, puis bas/haut. */
  lateralM: number;
  extremiteM: number;
  /** Débord autorisé au bout des rangées (0 sinon). */
  debordM?: number;
  /** La règle du moteur (rive, obstacles) : les 4 coins puis le centre. */
  cellulePosable: (coins: Pt[], centre: Pt) => boolean;
}

interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  jeuV: number;
}

const EPS = 1e-6;
const MAX_CELLULES = 4000;
const CRANS_MARGE_M = [0.5, 1, 1.5];

/** Borne DURE du temps de calcul (lot 69) : au-delà de ce nombre de panneaux en pose unique, les ailes ne sont pas
 *  tentées (le balayage des départs coûte trop cher devant le moteur, et l'écran se fige). */
export const BUDGET_PANNEAUX = 300;

/** Une aile déjà posée : ses panneaux et leur enveloppe. */
interface AilePosee {
  rects: Rect[];
  env: Rect;
}

function enveloppe(rects: Rect[]): Rect {
  const e = { ...rects[0] };
  for (const r of rects) {
    e.u0 = Math.min(e.u0, r.u0);
    e.u1 = Math.max(e.u1, r.u1);
    e.v0 = Math.min(e.v0, r.v0);
    e.v1 = Math.max(e.v1, r.v1);
    e.jeuV = Math.max(e.jeuV, r.jeuV);
  }
  return e;
}

/** Les départs d'un balayage : une valeur par phase distincte (au mm), ramenée au plus bas permis. */
function departs(ancres: number[], pas: number, bas: number): number[] {
  const vus = new Map<number, number>();
  for (const a of ancres) {
    const d = a - Math.floor((a - bas) / pas + EPS) * pas;
    const cle = Math.round(d * 1000);
    if (!vus.has(cle)) vus.set(cle, d);
  }
  return [...vus.values()];
}

/** La meilleure pose par ailes (au plus 3 ailes), ou `[]` si le contour est convexe. */
export function remplirParAiles<O extends string>(e: EntreeAiles<O>): PanneauAile<O>[] {
  const az = (e.azimutDeg * Math.PI) / 180;
  const s: Pt = [Math.sin(az), Math.cos(az)];
  const u: Pt = [-s[1], s[0]];
  const enu = (x: number, y: number): Pt => [u[0] * x + s[0] * y, u[1] * x + s[1] * y];
  const uDe = (p: Pt) => p[0] * u[0] + p[1] * u[1];
  const vDe = (p: Pt) => p[0] * s[0] + p[1] * s[1];
  const borne = (a: number[]) => [Math.min(...a), Math.max(...a)] as const;
  const [uMin, uMax] = borne(e.anneau.map(uDe));
  const [vMin, vMax] = borne(e.anneau.map(vDe));
  const juges = new Map<string, boolean>(); // le verdict d'une cellule ne dépend que de sa place et de sa pose
  const posable = (u0: number, v0: number, pose: PoseAile<O>, centre: Pt) => {
    const cle = `${pose.orient} ${Math.round(u0 * 1000)} ${Math.round(v0 * 1000)}`;
    let ok = juges.get(cle);
    if (ok === undefined) {
      const u1 = u0 + pose.largeurM;
      const v1 = v0 + pose.profondeurM;
      ok = e.cellulePosable([enu(u0, v0), enu(u1, v0), enu(u1, v1), enu(u0, v1)], centre);
      juges.set(cle, ok);
    }
    return ok;
  };

  const passe = (lateralM: number, extremiteM: number) => {
    const uBas = uMin + lateralM;
    const uHaut = uMax - lateralM + (e.debordM ?? 0);
    const vBas = vMin + extremiteM;
    const vHaut = vMax - extremiteM;

    const poserAile = (aile: Pt[], pose: PoseAile<O>, deja: AilePosee[]) => {
      const [a0, a1] = borne(aile.map(uDe));
      const [b0, b1] = borne(aile.map(vDe));
      const pasU = pose.largeurM + e.jeuColonneM;
      const pasV = pose.pasRangeeM;
      const jeuV = pasV - pose.profondeurM;
      const basU = Math.max(uBas, a0 - pose.largeurM / 2);
      const basV = Math.max(vBas, b0 - pose.profondeurM / 2);
      // Ancres : les deux bords de l'aile, puis contre les panneaux des ailes déjà posées.
      const us = departs(
        [Math.max(uBas, a0 + lateralM), a1 - lateralM - pose.largeurM,
          ...deja.flatMap(({ env: r }) => [r.u1 + e.jeuColonneM, r.u0 - e.jeuColonneM - pose.largeurM])],
        pasU, basU,
      );
      const vs = departs(
        [Math.max(vBas, b0 + extremiteM), b1 - extremiteM - pose.profondeurM,
          ...deja.flatMap(({ env: r }) => [r.v1 + Math.max(jeuV, r.jeuV), r.v0 - Math.max(jeuV, r.jeuV) - pose.profondeurM])],
        pasV, basV,
      );
      let mieux: { rects: Rect[]; panneaux: PanneauAile<O>[] } = { rects: [], panneaux: [] };
      if (((a1 - basU) / pasU + 1) * ((b1 - basV) / pasV + 1) > MAX_CELLULES) return mieux;
      for (const v of vs) {
        for (const du of us) {
          const rects: Rect[] = [];
          const panneaux: PanneauAile<O>[] = [];
          for (let v0 = v; v0 <= b1 && v0 + pose.profondeurM <= vHaut + 1e-3; v0 += pasV) {
            const v1 = v0 + pose.profondeurM;
            for (let u0 = du; u0 <= a1; u0 += pasU) {
              const u1 = u0 + pose.largeurM;
              if (u1 > uHaut + 1e-3) break;
              const centre = enu(u0 + pose.largeurM / 2, v0 + pose.profondeurM / 2);
              if (!pointInPolygon(centre, aile)) continue;
              const h = e.jeuColonneM - EPS;
              const touche = (r: Rect) => {
                const g = Math.max(jeuV, r.jeuV) - EPS;
                return u0 < r.u1 + h && r.u0 < u1 + h && v0 < r.v1 + g && r.v0 < v1 + g;
              };
              if (deja.some((a) => touche(a.env) && a.rects.some(touche))) continue;
              if (!posable(u0, v0, pose, centre)) continue;
              rects.push({ u0, u1, v0, v1, jeuV });
              panneaux.push({ cx: centre[0], cy: centre[1], orient: pose.orient });
            }
          }
          if (panneaux.length > mieux.panneaux.length) mieux = { rects, panneaux };
        }
      }
      return mieux;
    };

    let meilleur: PanneauAile<O>[] = [];
    // Les deux découpes possibles d'un coin rentrant : le contour lu dans un sens, puis dans l'autre.
    for (const sens of [e.anneau, [...e.anneau].reverse()]) {
      const ailes = splitIntoConvexWings(sens);
      if (ailes.length < 2 || ailes.length > 3) continue;
      for (const ordre of permutations(ailes)) {
        const deja: AilePosee[] = [];
        const panneaux: PanneauAile<O>[] = [];
        for (const aile of ordre) {
          let mieux = poserAile(aile, e.poses[0], deja);
          for (const pose of e.poses.slice(1)) {
            const essai = poserAile(aile, pose, deja);
            if (essai.panneaux.length > mieux.panneaux.length) mieux = essai;
          }
          if (mieux.rects.length) deja.push({ rects: mieux.rects, env: enveloppe(mieux.rects) });
          panneaux.push(...mieux.panneaux);
        }
        if (panneaux.length > meilleur.length) meilleur = panneaux;
      }
    }
    return meilleur;
  };

  // Une pose tenable avec une marge plus grande le reste avec une plus petite : on essaie aussi les marges
  // supérieures (crans de 0,5 m), pour qu'en réduire une ne fasse pas perdre de panneaux (O106-3). Les verdicts de cellule
  // sont mémorisés ci-dessus, seuls les nouveaux départs coûtent.
  const auDessus = (m: number) => CRANS_MARGE_M.filter((x) => x > m + EPS);
  let choix = passe(e.lateralM, e.extremiteM);
  for (const [l, x] of [...auDessus(e.lateralM).map((l) => [l, e.extremiteM]), ...auDessus(e.extremiteM).map((x) => [e.lateralM, x])]) {
    const essai = passe(l, x);
    if (essai.length > choix.length) choix = essai;
  }
  return choix;
}

function permutations<T>(a: T[]): T[][] {
  if (a.length < 2) return [a];
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r]));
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

/** La pose par ailes si elle loge STRICTEMENT plus que `deja`, sinon `deja` tel quel. */
export function auMieuxDesAiles<T extends { cx: number; cy: number }, O extends string>(
  deja: T[],
  pan: PanAPaver,
  poses: PoseAile<O>[],
): T[] | PanneauAile<O>[] {
  if (deja.length > BUDGET_PANNEAUX || pan.anneau.length < 4 || findReflexVertexIndex(pan.anneau) < 0) return deja;
  const t = makeCellTests(pan.anneau, pan.obstructions, pan.degagementsM, pan.degagementM, pan.retraits.parapetM, pan.debordM, pan.tolM);
  const ailes = remplirParAiles({
    anneau: pan.anneau,
    azimutDeg: pan.azimutDeg,
    poses,
    jeuColonneM: pan.jeuColonneM,
    lateralM: pan.retraits.lateralM,
    extremiteM: extremityTotalM(pan.retraits),
    debordM: pan.debordM,
    // Un débord autorisé fait dépasser le panneau du contour : le contrôle des sommets ne s'applique qu'à un toit sans débord.
    cellulePosable: (coins, centre) => t.cellInside(coins) && !t.hitsObstruction([...coins, centre])
      && (pan.debordM > 0 || degageDuContour(pan.anneau, coins, pan.retraits.parapetM - pan.tolM)),
  });
  return ailes.length > deja.length ? ailes : deja;
}

/** La pose « Mixte » : les ailes si elles logent plus que la meilleure pose unique (`parAiles`), sinon l'ancien mélange
 *  rangée par rangée — que le remplissage AUTOMATIQUE ne retient jamais (ses rangées peuvent être trop serrées). */
export function panneauxMixtes<T extends { cx: number; cy: number }, O extends string>(
  unique: T[],
  pan: PanAPaver,
  poses: PoseAile<O>[],
  ancien: () => T[],
): { panels: T[]; parAiles?: true } {
  const ailes = auMieuxDesAiles(unique, pan, poses);
  return ailes === unique ? { panels: ancien() } : { panels: ailes as T[], parAiles: true };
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
