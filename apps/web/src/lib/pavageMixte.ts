/**
 * O106-3 — LA MEILLEURE SUITE DE RANGÉES d'une pose mixte (portrait ou paysage, rangée par rangée).
 *
 * Le pavage mixte historique (`packMixedCells`) choisit la pose la plus dense rangée après rangée, sur
 * des bandes échantillonnées tous les 20 cm depuis la marge latérale : une marge plus petite pouvait
 * donc lui faire perdre un panneau ou deux. Ici chaque suite possible de rangées est comptée, sur les
 * bandes libres exactes : réduire la marge n'enlève aucune suite et ne rétrécit aucune bande. La première
 * rangée essaie les mêmes départs que les poses uniformes, fixes par rapport au toit (`departRangees.ts`).
 */
import { makeCellTests, makeClearanceAt } from './estimatorBrainGeom';
import { bandesDansLeToit, horsObstacles, obstacleEnBandes, type Bande, type ToitEnBandes } from './bandesLibres';
import type { CelluleDePavage, DemandeDePavage } from './phasePavage';
import { departsDeRangee, plafondDeRangee } from './departRangees';
import { ringUVBounds, uvToENU } from './roofGrid';
import { extremityTotalM } from './roofPro2';

type Pt = [number, number];
/** Plus de rangées que n'en tient aucun toit : (i, j) en une seule clé. */
const RANGS = 1e6;
type Pose = 'portrait' | 'landscape';
export interface PanneauMixte {
  cx: number;
  cy: number;
  orient?: Pose;
}
type Demande = Omit<DemandeDePavage, 'cell' | 'centreSeul' | 'maxCells'> & { portrait: CelluleDePavage; landscape: CelluleDePavage };
interface Etape {
  n: number;
  orient: Pose;
  v0: number;
  bandes: Bande[];
  suite: Etape | null;
}

/** Bords gauches des panneaux d'une rangée : chaque bande libre est remplie depuis son propre bord. */
const remplir = (bandes: Bande[], pas: number): number[] => {
  const out: number[] = [];
  let libre = -Infinity;
  for (const [a, b] of bandes) for (let u0 = Math.max(a, libre); u0 <= b; u0 += pas) { out.push(u0); libre = u0 + pas; }
  return out;
};

/** La suite de rangées qui loge le plus de panneaux à partir de l'extrémité haute du pan. */
function meilleureSuite(d: Demande, toit: ToitEnBandes, vDebut: number, vFin: number): Etape | null {
  const memo = new Map<number, Etape | null>();
  const depuis = (i: number, j: number): Etape | null => {
    const cle = i * RANGS + j;
    const vu = memo.get(cle);
    if (vu !== undefined) return vu;
    const v0 = vDebut + i * d.portrait.pitchM + j * d.landscape.pitchM;
    let mieux: Etape | null = null;
    for (const orient of ['portrait', 'landscape'] as const) {
      const c = d[orient];
      const v1 = v0 + c.cellDepthM;
      if (v1 > vFin || !(c.pitchM > 0)) continue;
      const bandes = horsObstacles(toit, bandesDansLeToit(toit, v0, v1, c.rowWidthM), v0, v1, c.rowWidthM);
      const suite = orient === 'portrait' ? depuis(i + 1, j) : depuis(i, j + 1);
      const n = remplir(bandes, c.rowWidthM + c.colGapM).length + (suite?.n ?? 0);
      if (!mieux || n > mieux.n) mieux = { n, orient, v0, bandes, suite };
    }
    memo.set(cle, mieux);
    return mieux;
  };
  return depuis(0, 0);
}

/** Panneaux au plus dans une suite partant de `vDebut` : le toit seul, sans les obstacles. */
function plafondDeSuite(d: Demande, toit: ToitEnBandes, vDebut: number, vFin: number): number {
  const memo = new Map<number, number>();
  const depuis = (i: number, j: number): number => {
    const cle = i * RANGS + j;
    const vu = memo.get(cle);
    if (vu !== undefined) return vu;
    const v0 = vDebut + i * d.portrait.pitchM + j * d.landscape.pitchM;
    let n = 0;
    for (const orient of ['portrait', 'landscape'] as const) {
      const c = d[orient];
      const v1 = v0 + c.cellDepthM;
      if (v1 > vFin || !(c.pitchM > 0)) continue;
      const suite = orient === 'portrait' ? depuis(i + 1, j) : depuis(i, j + 1);
      n = Math.max(n, plafondDeRangee(toit, v0, v1, c.rowWidthM, c.rowWidthM + c.colGapM) + suite);
    }
    memo.set(cle, n);
    return n;
  };
  return depuis(0, 0);
}

/** La meilleure suite, départ historique d'abord : un autre départ ne l'emporte qu'avec STRICTEMENT plus que `aBattre` et qu'elle. */
function meilleurDepartMixte(d: Demande, toit: ToitEnBandes, vMin: number, vDebut: number, vFin: number, aBattre: number): Etape | null {
  let suite = meilleureSuite(d, toit, vDebut, vFin);
  let n = Math.max(aBattre, suite?.n ?? 0);
  // Un départ plus tardif d'un entraxe paysage laisserait la place d'une rangée de plus : inutile de l'essayer.
  const departs = departsDeRangee(vMin, vDebut - d.epsM, d.landscape.pitchM).map((v) => ({ v, plafond: plafondDeSuite(d, toit, v, vFin) }));
  for (const x of departs.sort((p, q) => q.plafond - p.plafond || p.v - q.v)) {
    if (x.plafond <= n) break;
    const autre = meilleureSuite(d, toit, x.v, vFin);
    if (autre && autre.n > n) [suite, n] = [autre, autre.n];
  }
  return suite;
}

/** Rend `historique`, sauf si une autre suite de rangées loge STRICTEMENT plus de panneaux que `aBattre` (la meilleure pose connue). */
export function mieuxQueLeMixte(historique: PanneauMixte[], d: Demande, aBattre = historique.length): PanneauMixte[] {
  if (d.ringENU.length < 3) return historique;
  const az = (d.azimuthDeg * Math.PI) / 180;
  const s: Pt = [Math.sin(az), Math.cos(az)];
  const u: Pt = [-s[1], s[0]];
  const b = ringUVBounds(d.ringENU, u, s);
  const enUV = ([x, y]: Pt): Pt => [x * u[0] + y * u[1], x * s[0] + y * s[1]];
  const extremite = extremityTotalM(d.setbacks);
  const jeu = d.overhangM + d.epsM;
  const toit: ToitEnBandes = {
    ring: d.ringENU.map(enUV),
    obstacles: d.obstructionsENU.map((o) => obstacleEnBandes(o.map(enUV))),
    degagementDe: makeClearanceAt(d.clearancesM, d.clearanceM),
    margeM: d.setbacks.parapetM - jeu,
    gauche: b.uMin + d.setbacks.lateralM - jeu,
    droite: b.uMax - d.setbacks.lateralM + jeu,
  };
  const suite = meilleurDepartMixte(d, toit, b.vMin, b.vMin + extremite - d.overhangM, b.vMax - extremite + jeu, Math.max(aBattre, historique.length));
  if (!suite || suite.n <= historique.length) return historique;
  const toENU = uvToENU(u, s);
  const { hitsObstruction, cellInside } = makeCellTests(d.ringENU, d.obstructionsENU, d.clearancesM, d.clearanceM, d.setbacks.parapetM, d.overhangM, d.epsM);
  const out: PanneauMixte[] = [];
  for (let e: Etape | null = suite; e; e = e.suite) {
    const c = d[e.orient];
    const v1 = e.v0 + c.cellDepthM;
    for (const u0 of remplir(e.bandes, c.rowWidthM + c.colGapM)) {
      const u1 = u0 + c.rowWidthM;
      const coins: Pt[] = [toENU(u0, e.v0), toENU(u1, e.v0), toENU(u1, v1), toENU(u0, v1)];
      const centre = toENU((u0 + u1) / 2, (e.v0 + v1) / 2);
      // Le rectangle exact a le dernier mot, comme dans les autres pavages.
      if (cellInside(coins) && !hitsObstruction([...coins, centre])) out.push({ cx: centre[0], cy: centre[1], orient: e.orient });
    }
  }
  return out.length > historique.length ? out : historique;
}
