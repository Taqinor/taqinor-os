/**
 * ENF19 — fabriques géométriques PARTAGÉES des « cerveaux » d'estimation V2/V3 :
 * dégagement par obstruction, test d'obstruction d'un jeu de points sondés et test
 * « la cellule tient dans le toit ». Comportement strictement identique aux
 * fermetures qui étaient recopiées dans chaque moteur de pose.
 */
import { distToBoundary, distToSegment, pointInPolygon } from './roof';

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

/** Orientation du triangle (a, b, c) : > 0 à gauche, < 0 à droite, 0 alignés. */
const orient = (a: Pt, b: Pt, c: Pt): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** Lot 67 (d8) — distance exacte entre les segments [a, b] et [c, d] : 0 s'ils se coupent (ou se touchent). */
function distSegments(a: Pt, b: Pt, c: Pt, d: Pt): number {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return 0;
  return Math.min(distToSegment(a, c, d), distToSegment(b, c, d), distToSegment(c, a, b), distToSegment(d, a, b));
}

/** Lot 67 (d8) — l'empreinte `rect` (4 coins dans l'ordre du contour) coupe-t-elle l'obstacle `o` élargi de `cl` ?
 *  Exact : un sommet de l'obstacle dans l'empreinte (obstacle contenu), ou deux arêtes qui se coupent ou passent à
 *  moins de `cl` l'une de l'autre. L'empreinte contenue dans l'obstacle est prise par le test des coins. */
function empreinteTouche(rect: Pt[], o: Pt[], cl: number): boolean {
  if (o.some((v) => pointInPolygon(v, rect))) return true;
  for (let i = 0; i < rect.length; i++) {
    const a = rect[i];
    const b = rect[(i + 1) % rect.length];
    for (let j = 0; j < o.length; j++) if (distSegments(a, b, o[j], o[(j + 1) % o.length]) <= Math.max(cl, 0)) return true;
  }
  return false;
}

/** Lot 67 (d8) — le test EXACT d'une sonde contre UN obstacle, sans pré-test : l'étalon du pré-test par boîte. */
export function sondeTouche(probe: Pt[], o: Pt[], cl: number): boolean {
  return probe.some((c) => pointInPolygon(c, o) || distToBoundary(c, o) <= cl) || (probe.length >= 4 && empreinteTouche(probe.slice(0, 4), o, cl));
}

/** Un jeu de points sondés touche-t-il une obstruction (dedans ou à moins de son dégagement) ?
 *  Lot 65 — pré-test conservatif par boîte de portée AVANT le test exact (dedans, puis distance aux
 *  arêtes) : à 30 obstacles, la plupart des couples sonde × obstacle sont loin l'un de l'autre. Les
 *  comparaisons sont écrites pour qu'un NaN ne les rende jamais vraies (aucun point écarté).
 *  Lot 67 (d8) — une sonde d'au moins 4 points porte en tête les 4 COINS de l'empreinte du module : elle touche aussi
 *  quand ce RECTANGLE coupe l'obstacle élargi (obstacle contenu dans le module ou à cheval sur deux, loin des coins
 *  et du centre), après le même pré-test sur la boîte de l'empreinte. */
export function makeHitsObstruction(
  obstructionsENU: Pt[][],
  clearanceAt: (i: number) => number,
): (probe: Pt[]) => boolean {
  const boites = obstructionsENU.map((o, i) => boiteDePortee(o, clearanceAt(i)));
  return (probe: Pt[]): boolean =>
    obstructionsENU.some((o, i) => {
      const cl = clearanceAt(i);
      const [x0, y0, x1, y1] = boites[i];
      if (probe.some((c) => !(c[0] < x0 || c[0] > x1 || c[1] < y0 || c[1] > y1) && (pointInPolygon(c, o) || distToBoundary(c, o) <= cl))) return true;
      if (probe.length < 4) return false;
      const rect = probe.slice(0, 4);
      const xs = rect.map((c) => c[0]);
      const ys = rect.map((c) => c[1]);
      return !(Math.max(...xs) < x0 || Math.min(...xs) > x1 || Math.max(...ys) < y0 || Math.min(...ys) > y1) && empreinteTouche(rect, o, cl);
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
  // O106-3 — la dernière rangée n'a pas besoin de l'écart qui suivrait : `+ 1`, le balayage écarte ce qui dépasse.
  const rows = Math.floor((b.vMax - b.vMin) / rowPitchM) + 1 + 2 * ohRows;
  const cols = Math.floor((b.uMax - b.uMin) / colPitch) + 1 + 2 * ohCols;
  if (!(rows > 0 && cols > 0) || rows * cols > maxCells) return null;
  return { ohRows, ohCols, rows, cols };
}

/** L94 (Q6) — un coin est-il à au moins `seuil` mètres à l'intérieur du toit (distance signée : + dedans, − dehors) ? Même réponse que
 *  `distToBoundary` + `pointInPolygon` : le carré des distances suffit, et la distance exacte ne tranche qu'au ras du seuil. */
export function makeCoinDansLeToit(ringENU: Pt[], seuil: number): (c: Pt) => boolean {
  const exact = (c: Pt): boolean => {
    const d = distToBoundary(c, ringENU);
    return (pointInPolygon(c, ringENU) ? d : -d) >= seuil;
  };
  const [bas, haut] = [Math.max(0, Math.abs(seuil) - 1e-6) ** 2, (Math.abs(seuil) + 1e-6) ** 2];
  const n = ringENU.length;
  return (c) => {
    const [px, py] = c;
    let min = Infinity;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = ringENU[j];
      const dx = ringENU[i][0] - ax;
      const dy = ringENU[i][1] - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
      const [ex, ey] = [px - ax - t * dx, py - ay - t * dy];
      min = Math.min(min, ex * ex + ey * ey);
    }
    if (!(min < bas || min > haut)) return exact(c); // au ras du seuil (ou NaN)
    if (seuil > 0) return min > haut && pointInPolygon(c, ringENU);
    return min < bas || pointInPolygon(c, ringENU);
  };
}

/** Une cellule tient si chaque coin est à au moins `parapetM − overhangM − epsM` à l'intérieur
 *  (distance SIGNÉE au bord : + dedans, − dehors). */
export function makeCellInside(
  ringENU: Pt[],
  parapetM: number,
  overhangM: number,
  epsM: number,
): (corners: Pt[]) => boolean {
  const tient = makeCoinDansLeToit(ringENU, parapetM - overhangM - epsM);
  return (corners: Pt[]): boolean => corners.every(tient);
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

