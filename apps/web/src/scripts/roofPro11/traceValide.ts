// E110-2 · E110-3 — ce qu'un tracé EN COURS refuse, et la phrase qui nomme le côté fautif.
// Seul le NOUVEAU côté est jugé : la fermeture implicite (dernier coin → premier) n'existe pas
// encore, la juger refusait des coins légitimes selon le coin par lequel on commençait.
import type { LngLat } from '../../lib/roof';

type Pt = [number, number];

const M_PAR_DEG = 111_320;

/** Coins en mètres locaux autour du premier (projection plane, suffisante à l'échelle d'un toit). */
function enMetres(coins: readonly LngLat[]): Pt[] {
  const [lng0, lat0] = coins[0];
  const k = M_PAR_DEG * Math.cos((lat0 * Math.PI) / 180);
  return coins.map(([lng, lat]) => [(lng - lng0) * k, (lat - lat0) * M_PAR_DEG]);
}

const produit = (a: Pt, b: Pt, c: Pt): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** Croisement PROPRE : chaque côté a ses deux bouts de part et d'autre de l'autre. */
function croisent(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  return (produit(c, d, a) > 0) !== (produit(c, d, b) > 0) && (produit(a, b, c) > 0) !== (produit(a, b, d) > 0);
}

const cote = (i: number, j: number): string => `le côté du coin ${i + 1} au coin ${j + 1}`;

/** Le refus du coin `p` posé après `coins`, ou `null` s'il est posable. */
export function refusCoin(coins: readonly LngLat[], p: LngLat): string | null {
  const n = coins.length;
  if (n < 3) return null;
  const m = enMetres([...coins, p]);
  for (let i = 0; i + 2 < n; i++) {
    if (croisent(m[i], m[i + 1], m[n - 1], m[n])) {
      return `Coin ${n + 1} refusé : ${cote(n - 1, n)} croiserait ${cote(i, i + 1)} — placez-le ailleurs.`;
    }
  }
  return null;
}
