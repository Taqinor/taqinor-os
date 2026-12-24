// CALX96 — découpe d'un contour en L / en T en ailes convexes (sortie de `scene3d.ts`).
// PUR : mètres locaux (est, nord), aucune dépendance au rendu.

function enuSignedArea2(poly: readonly [number, number][]): number {
  let sum = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum;
}

/** Tolérance sur le produit vectoriel d'un virage — sous ce seuil, trois points quasi
 *  alignés (un sommet redondant introduit par une coupe précédente) ne comptent NI comme
 *  convexes NI comme réflexes : ni retenus pour une NOUVELLE coupe, ni un faux refus. */
const REFLEX_EPS = 1e-9;

/** L'INDICE du premier sommet RÉFLEXE (angle intérieur > 180°) de `poly`, ou -1 si le
 *  contour est CONVEXE (aucun coin à séparer). */
export function findReflexVertexIndex(poly: readonly [number, number][]): number {
  const n = poly.length;
  if (n < 4) return -1; // un triangle est toujours convexe
  const orientation = enuSignedArea2(poly) >= 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const cur = poly[i];
    const next = poly[(i + 1) % n];
    const e1x = cur[0] - prev[0];
    const e1y = cur[1] - prev[1];
    const e2x = next[0] - cur[0];
    const e2y = next[1] - cur[1];
    const cross = e1x * e2y - e1y * e2x;
    if (cross * orientation < -REFLEX_EPS) return i;
  }
  return -1;
}

/** E110-1 — précision à laquelle les cotes sont tenues : deux points plus proches sont le même, un coin à moins
 *  de cela d'une ligne de coupe est sur elle. Sans elle, les deux coins rentrants d'un T créé par ses cotes,
 *  alignés à quelques microns près, rendaient des ailes d'aire nulle. */
const TENU_M = 0.01;

/** Le contour sans points doublés, sans sommets posés sur le segment de leurs voisins ni pointes repliées. */
function epurer(poly: readonly [number, number][]): [number, number][] {
  const pts = Array.from(poly);
  for (let i = 0; pts.length >= 3 && i < pts.length; ) {
    const n = pts.length;
    const a = pts[(i - 1 + n) % n];
    const [x, y] = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const corde = Math.hypot(dx, dy);
    const ecart = corde < TENU_M ? 0 : Math.abs(dx * (y - a[1]) - dy * (x - a[0])) / corde;
    if (ecart < TENU_M || Math.hypot(x - a[0], y - a[1]) < TENU_M) {
      pts.splice(i, 1);
      i = Math.max(0, i - 1);
    } else i++;
  }
  return pts;
}

/** Le premier SOMMET que le rayon rencontre (à `TENU_M` près), pas plus loin que `jusqua` : la coupe s'y arrête. */
function sommetSurRayon(
  poly: readonly [number, number][],
  i: number,
  dir: readonly [number, number],
  jusqua: number,
): number {
  let meilleur = -1;
  let tMin = jusqua + TENU_M;
  for (let k = 0; k < poly.length; k++) {
    if (k === i) continue;
    const x = poly[k][0] - poly[i][0];
    const y = poly[k][1] - poly[i][1];
    const t = x * dir[0] + y * dir[1];
    if (t > TENU_M && t <= tMin && Math.abs(x * dir[1] - y * dir[0]) < TENU_M) {
      meilleur = k;
      tMin = t;
    }
  }
  return meilleur;
}

/** Intersection du RAYON (`origin + t·dir`, t > 0) avec le segment `[a, b]` (s ∈ [0, 1]),
 *  résolue par Cramer — `null` si parallèle ou hors segment/derrière l'origine. */
function rayEdgeIntersection(
  origin: readonly [number, number],
  dir: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
): { t: number; s: number; point: [number, number] } | null {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const det = dir[0] * -ey - -ex * dir[1]; // = ex·dir.y − ey·dir.x
  if (Math.abs(det) < 1e-12) return null; // rayon parallèle à l'arête
  const ox = a[0] - origin[0];
  const oy = a[1] - origin[1];
  const t = (ox * -ey - -ex * oy) / det;
  const s = (dir[0] * oy - dir[1] * ox) / det;
  if (t <= 1e-9 || s < -1e-9 || s > 1 + 1e-9) return null;
  return { t, s, point: [origin[0] + t * dir[0], origin[1] + t * dir[1]] };
}

/** Le point le plus proche où le rayon partant de `poly[i]` en direction `dir` recroise la
 *  frontière du polygone — les deux arêtes ADJACENTES au sommet `i` sont ignorées (le rayon en
 *  part, il ne peut pas y revenir). `{edge}` est l'indice `k` du segment `poly[k]→poly[k+1]`
 *  où tombe le point, pour reconstruire les deux morceaux ensuite. */
function castRayToBoundary(
  poly: readonly [number, number][],
  i: number,
  dir: readonly [number, number],
): { point: [number, number]; edge: number } | null {
  const n = poly.length;
  const origin = poly[i];
  let best: { t: number; point: [number, number]; edge: number } | null = null;
  for (let k = 0; k < n; k++) {
    if (k === i || k === (i - 1 + n) % n) continue;
    const hit = rayEdgeIntersection(origin, dir, poly[k], poly[(k + 1) % n]);
    if (hit && (!best || hit.t < best.t)) best = { t: hit.t, point: hit.point, edge: k };
  }
  return best;
}

/** Découpe `poly` en 2 morceaux par une DIAGONALE : du sommet réflexe `i`, en suivant `dir`
 *  (le PROLONGEMENT d'une de ses deux arêtes adjacentes), jusqu'au point où elle recroise la
 *  frontière. Chirurgie de LISTE DE SOMMETS — jamais un clip par demi-plan général
 *  (`clipHalfPlane`) : pour un contour rectiligne, la ligne de coupe est TOUJOURS colinéaire à
 *  une arête EXISTANTE (l'arête même qui définit la frontière partagée des deux ailes), ce qui
 *  dégénère Sutherland-Hodgman en sommets dupliqués (mesuré, CALX96 — un rectangle recoupé
 *  restait réflexe en boucle). `null` si le rayon ne recroise rien d'exploitable (défensif). */
function splitAtReflexVertex(
  poly: readonly [number, number][],
  i: number,
  dir: readonly [number, number],
): [[number, number][], [number, number][]] | null {
  const hit = castRayToBoundary(poly, i, dir);
  const n = poly.length;
  const loin = hit ? Math.hypot(hit.point[0] - poly[i][0], hit.point[1] - poly[i][1]) : Infinity;
  const v = sommetSurRayon(poly, i, dir, loin);
  if (v < 0 && !hit) return null;
  const k = v < 0 ? hit!.edge : v;
  const coupe: [number, number][] = v < 0 ? [hit!.point] : [];
  const a: [number, number][] = [];
  for (let idx = i; ; idx = (idx + 1) % n) {
    a.push(poly[idx]);
    if (idx === k) break;
  }
  a.push(...coupe);
  const b: [number, number][] = [...coupe];
  for (let idx = v < 0 ? (k + 1) % n : k; ; idx = (idx + 1) % n) {
    b.push(poly[idx]);
    if (idx === i) break;
  }
  if (a.length < 3 || b.length < 3) return null;
  return [a, b];
}

/** Décompose récursivement un contour CONCAVE en ailes CONVEXES — une coupe par sommet
 *  réflexe rencontré (en essayant le PROLONGEMENT de son arête entrante, puis sortante),
 *  jusqu'à ce qu'aucun morceau n'en porte plus. `depth` est un garde-fou défensif (un contour
 *  réel n'a jamais plus de quelques coins) ; au-delà, le morceau restant est rendu TEL QUEL
 *  plutôt que de boucler. */
export function splitIntoConvexWings(brut: readonly [number, number][], depth = 0): [number, number][][] {
  const poly = epurer(brut);
  if (poly.length < 3) return [];
  const reflexIndex = findReflexVertexIndex(poly);
  if (reflexIndex < 0 || depth > 6) return [Array.from(poly)];
  const n = poly.length;
  const prev = poly[(reflexIndex - 1 + n) % n];
  const cur = poly[reflexIndex];
  const next = poly[(reflexIndex + 1) % n];
  const directions: [number, number][] = [
    [cur[0] - prev[0], cur[1] - prev[1]], // prolongement de l'arête ENTRANTE
    [next[0] - cur[0], next[1] - cur[1]], // prolongement de l'arête SORTANTE
  ];
  for (const [dx, dy] of directions) {
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue; // arête dégénérée (deux sommets confondus) — l'autre tranchera
    const split = splitAtReflexVertex(poly, reflexIndex, [dx / len, dy / len]);
    if (!split) continue;
    const [a, b] = split;
    return [...splitIntoConvexWings(a, depth + 1), ...splitIntoConvexWings(b, depth + 1)];
  }
  // Ni l'une ni l'autre arête adjacente n'a pu servir de ligne de coupe (défensif) : le
  // morceau est rendu tel quel plutôt qu'un découpage inventé.
  return [Array.from(poly)];
}
