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
  if (bandes.length < 2) return bandes;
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
    const suite: Bande[] = [];
    for (const bande of reste) {
      if (d < bande[0] || c > bande[1]) { suite.push(bande); continue; }
      if (c > bande[0]) suite.push([bande[0], c]);
      if (d < bande[1]) suite.push([d, bande[1]]);
    }
    reste = suite;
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

/** Étend `acc` à la portion de la droite d'altitude `v` située à `r` mètres ou moins du segment [a, b]. */
function etendre(acc: Bande, a: Pt, b: Pt, r: number, v: number): void {
  const [da, db] = [v - a[1], v - b[1]];
  if ((da < -r && db < -r) || (da > r && db > r)) return;
  const autour = (x: number, demi: number) => {
    if (x - demi < acc[0]) acc[0] = x - demi;
    if (x + demi > acc[1]) acc[1] = x + demi;
  };
  if (Math.abs(da) <= r) autour(a[0], Math.sqrt(r * r - da * da));
  if (Math.abs(db) <= r) autour(b[0], Math.sqrt(r * r - db * db));
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dy === 0) return;
  const l = Math.sqrt(dx * dx + dy * dy);
  // Les deux côtés parallèles au segment, à ± r : là où la droite les coupe en face du segment.
  for (const cote of [-r, r]) {
    const t = (da - (dx / l) * cote) / dy;
    if (t >= 0 && t <= 1) autour(a[0] - (dy / l) * cote + t * dx, 0);
  }
}

/** La même portion, seule (forme convexe : une bande au plus). */
function presDe(a: Pt, b: Pt, r: number, v: number): Bande | null {
  const acc: Bande = [Infinity, -Infinity];
  etendre(acc, a, b, r, v);
  return acc[0] <= acc[1] ? acc : null;
}

/** Un obstacle sans angle rentrant porte une ombre d'un seul tenant : une bande suffit. */
const estConvexe = (o: Pt[]): boolean => {
  const virages = o.map((a, i) => {
    const [b, c] = [o[(i + 1) % o.length], o[(i + 2) % o.length]];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  });
  return o.length <= 4 && (virages.every((x) => x > 0) || virages.every((x) => x < 0));
};

/** Étend `acc` à ce que l'arête [a, b], élargie de `r`, couvre aux altitudes v0 et v1 et entre les deux. */
function etendreRangee(acc: Bande, a: Pt, b: Pt, r: number, v0: number, v1: number): void {
  etendre(acc, a, b, r, v0);
  etendre(acc, a, b, r, v1);
  if (a[1] < v0 || a[1] > v1) return; // l'autre bout est le début de l'arête suivante
  if (a[0] - r < acc[0]) acc[0] = a[0] - r;
  if (a[0] + r > acc[1]) acc[1] = a[0] + r;
}

/** Ombre portée sur la rangée [v0, v1] d'un obstacle élargi de `r` : ce qu'une empreinte ne doit pas toucher. */
function emprise(o: Pt[], convexe: boolean, r: number, v0: number, v1: number): Bande[] {
  const seule: Bande = [Infinity, -Infinity];
  if (convexe) {
    for (let i = 0; i < o.length; i++) etendreRangee(seule, o[i], o[(i + 1) % o.length], r, v0, v1);
    return seule[0] <= seule[1] ? [seule] : [];
  }
  const parArete = o.map((a, i): Bande => {
    const b = o[(i + 1) % o.length];
    const acc: Bande = [Infinity, -Infinity];
    etendreRangee(acc, a, b, r, v0, v1);
    etendreRangee(acc, b, a, r, v0, v1);
    return acc;
  });
  return reunir([...dedans(o, v0), ...dedans(o, v1), ...parArete.filter((x) => x[0] <= x[1])]);
}

export interface ObstacleEnBandes {
  contour: Pt[];
  /** Altitudes extrêmes, pour écarter d'emblée un obstacle d'une autre rangée. */
  bas: number;
  haut: number;
  convexe: boolean;
}
export const obstacleEnBandes = (contour: Pt[]): ObstacleEnBandes => ({
  contour,
  bas: Math.min(...contour.map((p) => p[1])),
  haut: Math.max(...contour.map((p) => p[1])),
  convexe: estConvexe(contour),
});

export interface ToitEnBandes {
  /** Tracé et obstacles dans le repère des rangées (u le long, v en travers). */
  ring: Pt[];
  obstacles: ObstacleEnBandes[];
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
  let reste = bandes;
  t.obstacles.forEach((o, i) => {
    const r = Math.max(0, t.degagementDe(i));
    if (o.haut + r < va || o.bas - r > vb) return; // trop loin de la rangée
    reste = oter(reste, emprise(o.contour, o.convexe, r, va, vb).map(([a, b]): Bande => [a - w - ARRONDI_M, b + ARRONDI_M]));
  });
  return reste;
}

/** Nombre d'empreintes au pas `pas` qui tiennent quand la grille passe par `phase`. `plafond` est la somme
 *  de `auPlus` : le compte s'arrête (et rend -1) dès qu'il ne peut plus atteindre `minimum`. */
export function compterDans(bandes: Bande[], phase: number, pas: number, plafond: number, minimum: number): number {
  let n = 0;
  let reste = plafond;
  for (const [a, b] of bandes) {
    n += Math.max(0, Math.floor((b - phase) / pas) - Math.ceil((a - phase) / pas) + 1);
    reste -= Math.floor((b - a) / pas + 1e-9) + 1;
    if (n + reste < minimum) return -1;
  }
  return n;
}

/** Nombre d'empreintes que chaque bande peut loger au plus, avec sa propre grille au pas `pas`. */
export const auPlus = (bandes: Bande[], pas: number): number[] => bandes.map(([a, b]) => Math.floor((b - a) / pas + 1e-9) + 1);

/** L94 (Q6) — `compterDans` pour BEAUCOUP de phases sur les mêmes bandes : mêmes opérations, dans le même ordre, sans refaire à chaque
 *  phase ce qui ne dépend que des bandes (sur un pan de 200 × 200 m, la moitié du temps du pavage). */
export function compteurDe(bandes: Bande[], pas: number): (phase: number, minimum: number) => number {
  const debuts = Float64Array.from(bandes, (b) => b[0]);
  const fins = Float64Array.from(bandes, (b) => b[1]);
  const plus = Float64Array.from(auPlus(bandes, pas));
  const plafond = plus.reduce((s, x) => s + x, 0);
  return (phase, minimum) => {
    let n = 0;
    let reste = plafond;
    for (let i = 0; i < plus.length; i++) {
      const k = Math.floor((fins[i] - phase) / pas) - Math.ceil((debuts[i] - phase) / pas) + 1;
      if (k > 0) n += k;
      reste -= plus[i];
      if (n + reste < minimum) return -1;
    }
    return n;
  };
}
