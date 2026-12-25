// Lot 69 — l'autre pose par ailes d'un contour en L / en T / en U : une grille par aile CONVEXE (jusqu'à 3), posées
// l'une contre l'autre. `remplissageAiles.ts` coupe le toit d'un seul trait (deux grilles) : sur une partie des U, des T
// et des grands L il loge moins. `auMieuxDesAiles` calcule les deux et garde la plus fournie. PUR (mètres locaux) ; chaque
// cellule est jugée par le test du moteur appelant (`cellulePosable`), sur le contour ENTIER.
import { splitIntoConvexWings } from '../scripts/roofPro11/ailes';
import { pointInPolygon } from './roof';
import type { EntreeAiles, PanneauAile, PoseAile } from './remplissageAiles';

type Pt = [number, number];

interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  jeuV: number;
}

const EPS = 1e-6;
const MAX_CELLULES = 4000;
const CRANS_MARGE_M = [0.3, 0.5, 1, 1.5]; // 0,3 m : la rive par défaut (sinon la ramener à 0 perdait des panneaux)

/** Une aile déjà posée : ses panneaux et leur enveloppe. */
interface AilePosee {
  rects: Rect[];
  env: Rect;
}

/** Le repère des rangées (u le long, v en travers), l'emprise du toit et le verdict mémorisé d'une cellule. */
interface Repere<O extends string> {
  enu: (x: number, y: number) => Pt;
  uDe: (p: Pt) => number;
  vDe: (p: Pt) => number;
  emprise: { uMin: number; uMax: number; vMin: number; vMax: number };
  posable: (u0: number, v0: number, pose: PoseAile<O>, centre: Pt) => boolean;
}

const borne = (a: number[]) => [Math.min(...a), Math.max(...a)] as const;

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

function repereDe<O extends string>(e: EntreeAiles<O>): Repere<O> {
  const az = (e.azimutDeg * Math.PI) / 180;
  const s: Pt = [Math.sin(az), Math.cos(az)];
  const u: Pt = [-s[1], s[0]];
  const enu = (x: number, y: number): Pt => [u[0] * x + s[0] * y, u[1] * x + s[1] * y];
  const uDe = (p: Pt) => p[0] * u[0] + p[1] * u[1];
  const vDe = (p: Pt) => p[0] * s[0] + p[1] * s[1];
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
  return { enu, uDe, vDe, emprise: { uMin, uMax, vMin, vMax }, posable };
}

/** La meilleure grille d'UNE aile dans une pose, à distance des ailes déjà posées. */
function poserAile<O extends string>(e: EntreeAiles<O>, r: Repere<O>, marges: [number, number], aile: Pt[], pose: PoseAile<O>, deja: AilePosee[]) {
  const [lateralM, extremiteM] = marges;
  const uBas = r.emprise.uMin + lateralM;
  const uHaut = r.emprise.uMax - lateralM + (e.debordM ?? 0);
  const vHaut = r.emprise.vMax - extremiteM;
  const [a0, a1] = borne(aile.map(r.uDe));
  const [b0, b1] = borne(aile.map(r.vDe));
  const pasU = pose.largeurM + e.jeuColonneM;
  const pasV = pose.pasRangeeM;
  const jeuV = pasV - pose.profondeurM;
  const basU = Math.max(uBas, a0 - pose.largeurM / 2);
  const basV = Math.max(r.emprise.vMin + extremiteM, b0 - pose.profondeurM / 2);
  // Ancres : les deux bords de l'aile, puis contre les panneaux des ailes déjà posées.
  const us = departs(
    [Math.max(uBas, a0 + lateralM), a1 - lateralM - pose.largeurM,
      ...deja.flatMap(({ env }) => [env.u1 + e.jeuColonneM, env.u0 - e.jeuColonneM - pose.largeurM])],
    pasU, basU,
  );
  const vs = departs(
    [Math.max(r.emprise.vMin + extremiteM, b0 + extremiteM), b1 - extremiteM - pose.profondeurM,
      ...deja.flatMap(({ env }) => [env.v1 + Math.max(jeuV, env.jeuV), env.v0 - Math.max(jeuV, env.jeuV) - pose.profondeurM])],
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
          const centre = r.enu(u0 + pose.largeurM / 2, v0 + pose.profondeurM / 2);
          if (!pointInPolygon(centre, aile)) continue;
          const h = e.jeuColonneM - EPS;
          const touche = (q: Rect) => {
            const g = Math.max(jeuV, q.jeuV) - EPS;
            return u0 < q.u1 + h && q.u0 < u1 + h && v0 < q.v1 + g && q.v0 < v1 + g;
          };
          if (deja.some((a) => touche(a.env) && a.rects.some(touche))) continue;
          if (!r.posable(u0, v0, pose, centre)) continue;
          rects.push({ u0, u1, v0, v1, jeuV });
          panneaux.push({ cx: centre[0], cy: centre[1], orient: pose.orient });
        }
      }
      if (panneaux.length > mieux.panneaux.length) mieux = { rects, panneaux };
    }
  }
  return mieux;
}

/** Toutes les découpes et tous les ordres de pose, pour un jeu de marges. */
function passe<O extends string>(e: EntreeAiles<O>, r: Repere<O>, marges: [number, number]): PanneauAile<O>[] {
  let meilleur: PanneauAile<O>[] = [];
  // Les deux découpes possibles d'un coin rentrant : le contour lu dans un sens, puis dans l'autre.
  for (const sens of [e.anneau, [...e.anneau].reverse()]) {
    const ailes = splitIntoConvexWings(sens);
    if (ailes.length < 2 || ailes.length > 3) continue;
    for (const ordre of permutations(ailes)) {
      const deja: AilePosee[] = [];
      const panneaux: PanneauAile<O>[] = [];
      for (const aile of ordre) {
        let mieux = poserAile(e, r, marges, aile, e.poses[0], deja);
        for (const pose of e.poses.slice(1)) {
          const essai = poserAile(e, r, marges, aile, pose, deja);
          if (essai.panneaux.length > mieux.panneaux.length) mieux = essai;
        }
        if (mieux.rects.length) deja.push({ rects: mieux.rects, env: enveloppe(mieux.rects) });
        panneaux.push(...mieux.panneaux);
      }
      if (panneaux.length > meilleur.length) meilleur = panneaux;
    }
  }
  return meilleur;
}

/** La meilleure pose par ailes convexes (au plus 3), ou `[]` si le contour ne se coupe pas ainsi. */
export function remplirAilesConvexes<O extends string>(e: EntreeAiles<O>): PanneauAile<O>[] {
  const r = repereDe(e);
  // Une pose tenable avec une marge plus grande le reste avec une plus petite : on essaie aussi les marges
  // supérieures (les crans ci-dessus). Les verdicts de cellule sont mémorisés, seuls les nouveaux départs coûtent.
  const auDessus = (m: number) => CRANS_MARGE_M.filter((x) => x > m + EPS);
  let choix = passe(e, r, [e.lateralM, e.extremiteM]);
  for (const marges of [...auDessus(e.lateralM).map((l): [number, number] => [l, e.extremiteM]), ...auDessus(e.extremiteM).map((x): [number, number] => [e.lateralM, x])]) {
    const essai = passe(e, r, marges);
    if (essai.length > choix.length) choix = essai;
  }
  return choix;
}

function permutations<T>(a: T[]): T[][] {
  if (a.length < 2) return [a];
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r]));
}
