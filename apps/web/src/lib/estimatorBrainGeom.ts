/**
 * ENF19 — fabriques géométriques PARTAGÉES des « cerveaux » d'estimation V2/V3 :
 * dégagement par obstruction, test d'obstruction d'un jeu de points sondés et test
 * « la cellule tient dans le toit ». Comportement strictement identique aux
 * fermetures qui étaient recopiées dans chaque moteur de pose.
 */
import { distToBoundary, pointInPolygon } from './roof';

type Pt = [number, number];

/** Dégagement de l'obstruction `i` : tableau parallèle `clearancesM`, toute entrée
 *  absente/aberrante retombe sur le dégagement uniforme `clearanceM`. */
export function makeClearanceAt(clearancesM: number[] | undefined | null, clearanceM: number): (i: number) => number {
  return (i: number): number => {
    const v = clearancesM?.[i];
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : clearanceM;
  };
}

/** Marge d'arrondi RELATIVE ajoutée à la boîte de portée : des milliers de fois l'erreur d'arrondi de
 *  `distToSegment` / `pointInPolygon` à cette échelle, des millionièmes de millimètre sur un toit. */
const MARGE_ARRONDI_REL = 1e-9;

/** Lot 65 — boîte de portée d'un obstacle : sa boîte englobante élargie de son dégagement `cl` et d'une
 *  marge d'arrondi. Un point HORS de cette boîte est à plus de `max(cl, 0)` de chaque arête et hors du polygone,
 *  donc le test exact l'aurait écarté aussi. `Math.min`/`Math.max` propagent un NaN : coordonnée ou
 *  dégagement non fini → boîte NaN ou infinie → aucun point écarté, le test exact décide seul. */
function boiteDePortee(o: Pt[], cl: number): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of o) {
    minX = Math.min(minX, p[0]);
    minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]);
    maxY = Math.max(maxY, p[1]);
  }
  const degagement = Math.max(cl, 0); // un dégagement négatif ne rétrécit jamais la boîte (le « dedans » reste testé)
  const echelle = Math.max(Math.abs(minX), Math.abs(minY), Math.abs(maxX), Math.abs(maxY), degagement);
  const portee = degagement + MARGE_ARRONDI_REL * (1 + echelle);
  return [minX - portee, minY - portee, maxX + portee, maxY + portee];
}

/** Un jeu de points sondés touche-t-il une obstruction (dedans ou à moins de son dégagement) ?
 *  Lot 65 — pré-test conservatif par boîte de portée AVANT le test exact (dedans, puis distance aux
 *  arêtes) : à 30 obstacles, la plupart des couples sonde × obstacle sont loin l'un de l'autre. Les
 *  comparaisons sont écrites pour qu'un NaN ne les rende jamais vraies (aucun point écarté). */
export function makeHitsObstruction(
  obstructionsENU: Pt[][],
  clearanceAt: (i: number) => number,
): (probe: Pt[]) => boolean {
  const boites = obstructionsENU.map((o, i) => boiteDePortee(o, clearanceAt(i)));
  return (probe: Pt[]): boolean =>
    obstructionsENU.some((o, i) => {
      const cl = clearanceAt(i);
      const [x0, y0, x1, y1] = boites[i];
      return probe.some(
        (c) => !(c[0] < x0 || c[0] > x1 || c[1] < y0 || c[1] > y1) && (pointInPolygon(c, o) || distToBoundary(c, o) <= cl),
      );
    });
}

/** Dimensions du lattice de balayage : débord = nombre ENTIER de pas de chaque côté
 *  (phase du lattice inchangée) ; `null` si vide ou au-delà de `maxCells`. */
export function latticeDims(
  b: { uMin: number; uMax: number; vMin: number; vMax: number },
  rowPitchM: number,
  colPitch: number,
  overhangM: number,
  maxCells: number,
): { ohRows: number; ohCols: number; rows: number; cols: number } | null {
  const ohRows = overhangM > 0 ? Math.ceil(overhangM / rowPitchM) : 0;
  const ohCols = overhangM > 0 ? Math.ceil(overhangM / colPitch) : 0;
  const rows = Math.floor((b.vMax - b.vMin) / rowPitchM) + 2 * ohRows;
  const cols = Math.floor((b.uMax - b.uMin) / colPitch) + 2 * ohCols;
  if (rows <= 0 || cols <= 0 || (rows + 1) * (cols + 1) > maxCells) return null;
  return { ohRows, ohCols, rows, cols };
}

/** Une cellule tient si chaque coin est à au moins `parapetM − overhangM − epsM` à l'intérieur
 *  (distance SIGNÉE au bord : + dedans, − dehors). */
export function makeCellInside(
  ringENU: Pt[],
  parapetM: number,
  overhangM: number,
  epsM: number,
): (corners: Pt[]) => boolean {
  return (corners: Pt[]): boolean =>
    corners.every((c) => {
      const d = distToBoundary(c, ringENU);
      const sd = pointInPolygon(c, ringENU) ? d : -d;
      return sd >= parapetM - overhangM - epsM;
    });
}

/** Tests de pose d'un balayage : obstruction (avec dégagement par obstruction) + cellule dans le toit. */
export function makeCellTests(
  ringENU: Pt[],
  obstructionsENU: Pt[][],
  clearancesM: number[] | undefined | null,
  clearanceM: number,
  parapetM: number,
  overhangM: number,
  epsM: number,
): { hitsObstruction: (probe: Pt[]) => boolean; cellInside: (corners: Pt[]) => boolean } {
  const hitsObstruction = makeHitsObstruction(obstructionsENU, makeClearanceAt(clearancesM, clearanceM));
  const cellInside = makeCellInside(ringENU, parapetM, overhangM, epsM);
  return { hitsObstruction, cellInside };
}

