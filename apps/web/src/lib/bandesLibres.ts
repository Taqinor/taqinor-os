/**
 * O106-3 — BANDES LIBRES d'une rangée, calculées (jamais échantillonnées) : toutes les positions du
 * bord gauche d'une empreinte rectangulaire pour lesquelles elle tient dans le toit, retraits
 * compris, sans toucher un obstacle élargi de son dégagement.
 *
 * Mêmes règles que `makeCellInside` et `makeHitsObstruction` (estimatorBrainGeom), écrites en
 * intervalles : réduire une marge ne peut qu'AGRANDIR ces bandes. C'est sur cette inclusion que
 * repose « une marge plus petite ne fait jamais perdre de panneaux ».
 */
type Pt = [number, number];
/** Intervalle fermé [début, fin] le long de la rangée (m). */
export type Bande = [number, number];

/** Retrait infime des bandes : une position rendue passe aussi le test exact malgré l'arrondi. */
const ARRONDI_M = 1e-9;

/** Réunion d'intervalles, triée et sans recouvrement. */
function reunir(bandes: Bande[]): Bande[] {
  const out: Bande[] = [];
  for (const [a, b] of [...bandes].sort((x, y) => x[0] - y[0])) {
    const der = out[out.length - 1];
    if (der && a <= der[1]) der[1] = Math.max(der[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Bandes communes à deux listes triées. */
function croiser(p: Bande[], q: Bande[]): Bande[] {
  const out: Bande[] = [];
  for (const [a, b] of p) for (const [c, d] of q) if (Math.max(a, c) <= Math.min(b, d)) out.push([Math.max(a, c), Math.min(b, d)]);
  return out;
}

/** Ce qui reste de `bandes` une fois les `trous` ôtés. */
function oter(bandes: Bande[], trous: Bande[]): Bande[] {
  let reste = bandes;
  for (const [c, d] of trous) {
    reste = reste.flatMap(([a, b]): Bande[] => (d < a || c > b ? [[a, b]] : [...(c > a ? [[a, c] as Bande] : []), ...(d < b ? [[d, b] as Bande] : [])]));
  }
  return reste;
}

/** Portions de la droite d'altitude `v` situées dans le polygone (parité des croisements). */
function dedans(poly: Pt[], v: number): Bande[] {
  const x: number[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    if (a[1] > v !== b[1] > v) x.push(a[0] + ((v - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
  });
  x.sort((m, n) => m - n);
  const out: Bande[] = [];
  for (let i = 0; i + 1 < x.length; i += 2) out.push([x[i], x[i + 1]]);
  return out;
}

/** Portion de la droite d'altitude `v` à `r` mètres ou moins du segment [a, b] (forme convexe : une bande au plus). */
function presDe(a: Pt, b: Pt, r: number, v: number): Bande | null {
  let bas = Infinity;
  let haut = -Infinity;
  for (const p of [a, b]) {
    const h = r * r - (v - p[1]) ** 2;
    if (h < 0) continue;
    bas = Math.min(bas, p[0] - Math.sqrt(h));
    haut = Math.max(haut, p[0] + Math.sqrt(h));
  }
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy);
  if (l > 0) {
    // Les deux côtés parallèles au segment, à ± r : là où la droite les coupe en face du segment.
    for (const cote of [-r, r]) {
      const [px, py] = [a[0] - (dy / l) * cote, a[1] + (dx / l) * cote];
      const t = dy === 0 ? NaN : (v - py) / dy;
      if (!(t >= 0 && t <= 1)) continue;
      bas = Math.min(bas, px + t * dx);
      haut = Math.max(haut, px + t * dx);
    }
  }
  return bas <= haut ? [bas, haut] : null;
}

/** Ombre portée sur la rangée [v0, v1] d'un obstacle élargi de `r` : ce qu'une empreinte ne doit pas toucher. */
function emprise(o: Pt[], r: number, v0: number, v1: number): Bande[] {
  const out: Bande[] = [...dedans(o, v0), ...dedans(o, v1)];
  o.forEach((a, i) => {
    const b = o[(i + 1) % o.length];
    const parts = [presDe(a, b, r, v0), presDe(a, b, r, v1), ...[a, b].filter((p) => p[1] >= v0 && p[1] <= v1).map((p): Bande => [p[0] - r, p[0] + r])];
    const vus = parts.filter((p): p is Bande => p !== null);
    if (vus.length) out.push([Math.min(...vus.map((p) => p[0])), Math.max(...vus.map((p) => p[1]))]);
  });
  return reunir(out);
}

export interface ToitEnBandes {
  /** Tracé et obstacles dans le repère des rangées (u le long, v en travers). */
  ring: Pt[];
  obstacles: Pt[][];
  degagementDe: (i: number) => number;
  /** Distance minimale d'un coin à toute rive ; négative = débord autorisé. */
  margeM: number;
  /** Bornes latérales d'un panneau. */
  gauche: number;
  droite: number;
}

/** Positions sur la droite d'altitude `v` assez loin de toute rive (ou en débord toléré). */
function coinsPossibles(t: ToitEnBandes, v: number): Bande[] {
  const pres = t.ring.map((a, i) => presDe(a, t.ring[(i + 1) % t.ring.length], Math.abs(t.margeM), v)).filter((b): b is Bande => b !== null);
  return t.margeM > 0 ? oter(dedans(t.ring, v), reunir(pres)) : reunir([...dedans(t.ring, v), ...pres]);
}

/** Bords gauches possibles d'une empreinte de largeur `w` sur [v0, v1] : ses 4 coins tiennent dans le toit. */
export function bandesDansLeToit(t: ToitEnBandes, v0: number, v1: number, w: number): Bande[] {
  const coins = croiser(coinsPossibles(t, v0), coinsPossibles(t, v1));
  const tenus = croiser(coins, coins.map(([a, b]): Bande => [a - w, b - w]));
  return croiser(tenus, [[t.gauche, t.droite - w]])
    .map(([a, b]): Bande => [a + ARRONDI_M, b - ARRONDI_M])
    .filter(([a, b]) => a <= b);
}

/** Les mêmes, sans les positions où l'empreinte [va, vb] toucherait un obstacle. */
export function horsObstacles(t: ToitEnBandes, bandes: Bande[], va: number, vb: number, w: number): Bande[] {
  const trous = t.obstacles.flatMap((o, i) =>
    emprise(o, Math.max(0, t.degagementDe(i)), va, vb).map(([a, b]): Bande => [a - w - ARRONDI_M, b + ARRONDI_M]),
  );
  return oter(bandes, trous);
}

/** Nombre d'empreintes au pas `pas` qui tiennent quand la grille passe par `phase`. */
export function compterDans(bandes: Bande[], phase: number, pas: number): number {
  let n = 0;
  for (const [a, b] of bandes) n += Math.max(0, Math.floor((b - phase) / pas) - Math.ceil((a - phase) / pas) + 1);
  return n;
}
