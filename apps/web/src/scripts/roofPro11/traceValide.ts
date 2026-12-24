// E110-2 · E110-3 — ce qu'un tracé EN COURS refuse, et la phrase qui nomme le côté fautif.
// Seul le NOUVEAU côté est jugé : la fermeture implicite (dernier coin → premier) n'existe pas
// encore, la juger refusait des coins légitimes selon le coin par lequel on commençait.
import type { LngLat } from '../../lib/roof';
import { DOUBLE_TAP_PX } from './constants';
import { pointsProches } from './snap';

type Pt = [number, number];

const M_PAR_DEG = 111_320;
/** Contact : moins d'un centimètre (la précision à laquelle les cotes sont tenues). */
const CONTACT_M = 0.01;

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

const ecartM = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Distance de `p` au segment `ab`. */
function auSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return ecartM(p, [a[0] + t * dx, a[1] + t * dy]);
}

const touchent = (a: Pt, b: Pt, c: Pt, d: Pt): boolean =>
  Math.min(auSegment(a, c, d), auSegment(b, c, d), auSegment(c, a, b), auSegment(d, a, b)) < CONTACT_M;

/** Deux côtés qui se suivent (`avant → commun → apres`) repliés l'un sur l'autre. */
const repli = (avant: Pt, commun: Pt, apres: Pt): boolean =>
  (avant[0] - commun[0]) * (apres[0] - commun[0]) + (avant[1] - commun[1]) * (apres[1] - commun[1]) > 0
  && Math.min(auSegment(apres, avant, commun), auSegment(avant, commun, apres)) < CONTACT_M;

/** Les indices des coins distincts (un double-clic pose deux fois le même). */
function distincts(m: readonly Pt[]): number[] {
  return m.map((_, i) => i).filter((i) => i === 0 || ecartM(m[i], m[i - 1]) >= CONTACT_M);
}

/** `p` répète-t-il EXACTEMENT le dernier coin (à 1 cm : Entrée deux fois au clavier) ? Il n'est alors jamais posé. */
export function repeteLeDernier(coins: readonly LngLat[], p: LngLat): boolean {
  return coins.length > 0 && distincts(enMetres([coins[coins.length - 1], p])).length < 2;
}

/** Les coins de l'anneau fermé : ni répétition, ni retour écrit sur le premier. */
function anneau(m: readonly Pt[]): number[] {
  const id = distincts(m);
  if (id.length > 1 && ecartM(m[id[id.length - 1]], m[0]) < CONTACT_M) id.pop();
  return id;
}

/** Contour qu'on peut fermer ou transmettre : au moins 3 coins distincts et simple (une aire nulle
 *  replie un côté sur un autre, donc n'est pas simple). */
export function contourFermable(coins: readonly LngLat[]): boolean {
  return coins.length >= 3 && anneau(enMetres(coins)).length >= 3 && refusContour(coins) === null;
}

/** Même endroit de l'ÉCRAN, par la règle de l'atelier (`pointsProches`, `DOUBLE_TAP_PX`) : la main bouge de quelques
 *  pixels entre les deux `click` d'un double-clic. `mParPx` : mètres par pixel (0 = zoom illisible, jamais proche). */
export function memeEndroit(a: LngLat | undefined, b: LngLat | undefined, mParPx: number): boolean {
  if (!a || !b || !(mParPx > 0)) return false;
  const [, [x, y]] = enMetres([a, b]);
  return pointsProches({ x: 0, y: 0 }, { x: x / mParPx, y: y / mParPx }, DOUBLE_TAP_PX);
}

/** Les coins au geste « terminer », sans celui qu'il a répété. `secondClicPose` : le 2ᵉ `click` du double-clic a posé un
 *  coin ; proche du précédent, il est retiré. Ensuite un dernier coin proche du précédent ne part que s'il empêche de
 *  FERMER : un petit côté légitime reste, quel que soit le zoom. */
export function sansCoinRepete(coins: readonly LngLat[], mParPx: number, secondClicPose: boolean): LngLat[] {
  const fin = coins.length;
  const n = secondClicPose && memeEndroit(coins[fin - 2], coins[fin - 1], mParPx) ? fin - 1 : fin;
  for (let k = n; k >= 3 && coins.slice(k, n).every((c) => memeEndroit(coins[k - 1], c, mParPx)); k--) {
    if (contourFermable(coins.slice(0, k))) return coins.slice(0, k);
  }
  return coins.slice(0, n);
}

/** Le refus du coin `p` posé après `coins`, ou `null` s'il est posable. */
export function refusCoin(coins: readonly LngLat[], p: LngLat): string | null {
  if (coins.length < 2) return null;
  const m = enMetres([...coins, p]);
  const id = distincts(m);
  const neuf = coins.length;
  if (id[id.length - 1] !== neuf || id.length < 3) return null; // `p` répète le dernier coin
  const [avant, dernier] = [id[id.length - 3], id[id.length - 2]];
  const nom = `Coin ${neuf + 1} refusé : ${cote(dernier, neuf)}`;
  const refus = (verbe: string, i: number, j: number): string => `${nom} ${verbe} ${cote(i, j)} — placez-le ailleurs.`;
  if (repli(m[avant], m[dernier], m[neuf])) return refus('reviendrait sur', avant, dernier);
  const retour = ecartM(m[neuf], m[0]) < CONTACT_M; // revenir sur le premier coin ferme le contour
  for (let k = 0; k + 2 < id.length - 1; k++) {
    const [i, j] = [id[k], id[k + 1]];
    if (croisent(m[i], m[j], m[dernier], m[neuf])) return refus('croiserait', i, j);
    if (!(retour && k === 0) && touchent(m[i], m[j], m[dernier], m[neuf])) return refus('toucherait', i, j);
  }
  return null;
}

/** À la FERMETURE : les deux côtés fautifs du contour fermé, ou `null` s'il est simple
 *  (même règle que `est_polygone_simple` côté serveur). */
export function refusContour(coins: readonly LngLat[]): string | null {
  if (coins.length < 3) return null;
  const m = enMetres(coins);
  const id = anneau(m);
  const n = id.length;
  if (n < 3) return null;
  const bout = (k: number): number => id[k % n];
  for (let a = 0; a < n; a++) {
    if (repli(m[bout(a)], m[bout(a + 1)], m[bout(a + 2)])) {
      return `${cote(bout(a + 1), bout(a + 2))} revient sur ${cote(bout(a), bout(a + 1))}`;
    }
  }
  for (let a = 0; a < n; a++) {
    for (let b = a + 2; b < n; b++) {
      if (a === 0 && b === n - 1) continue;
      const c = [m[bout(a)], m[bout(a + 1)], m[bout(b)], m[bout(b + 1)]] as const;
      if (croisent(...c) || touchent(...c)) {
        return `${cote(bout(a), bout(a + 1))} ${croisent(...c) ? 'croise' : 'touche'} ${cote(bout(b), bout(b + 1))}`;
      }
    }
  }
  return null;
}
