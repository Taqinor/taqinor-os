// Lot 64 — recouvrement obstacles ∩ toit, sorti d'`estimatorBrainV2.ts` (fichier de plus de 2 000 lignes qui ne grossit pas).
import { pointInPolygon, ringBBox, type LngLat } from './roof';

/** Côté de l'échantillonnage du recouvrement obstacle∩toit (surface utile). */
const OVERLAP_SAMPLES = 110;

/**
 * Surface (m²) du recouvrement obstacles ∩ toit, par échantillonnage régulier de
 * la boîte englobante du toit : la fraction de points DANS le toit ET dans au
 * moins un obstacle, multipliée par l'aire géodésique exacte du toit. Gère
 * naturellement l'UNION d'obstacles superposés (« dans au moins un ») et la part
 * d'un obstacle qui DÉBORDE du toit (« ET dans le toit ») — donc jamais de
 * double-comptage ni de retrait de surface hors toit. Sans dégagement ici : un
 * minorant honnête de la zone réellement perdue au calepinage.
 *
 * Lot 64 — fonction PURE de (contour, obstacles, aire) appelée par CHAQUE candidat du
 * balayage, du solveur vivant et de la recommandation (489 grilles pour UN changement
 * de pan à 30 obstacles, 17 à 20 s de gel) : le résultat est mémorisé sous une clé
 * EXACTE (chaque coordonnée écrite au bit près), donc jamais un chiffre différent de
 * celui calculé de zéro. Les anneaux arrivent neufs à chaque appel : la clé lit le
 * contenu, jamais l'identité.
 */
const RECOUVREMENT_MEMO = new Map<string, number>();
const RECOUVREMENT_MEMO_MAX = 64;
/** `String` d'un double est sa plus courte écriture qui le relit à l'identique ; seul −0 s'y confond avec 0. */
const ecritExacte = (v: number): string => (Object.is(v, -0) ? '-0' : String(v));
const cleAnneau = (anneau: LngLat[]): string => anneau.map((p) => `${ecritExacte(p[0])},${ecritExacte(p[1])}`).join(';');

/** Lot 64 — vide la mémoire du recouvrement (le prochain appel recalcule de zéro). */
export function viderCacheRecouvrement(): void {
  RECOUVREMENT_MEMO.clear();
}

export function obstructionOverlapM2(ring: LngLat[], obstructions: LngLat[][], roofAreaM2: number): number {
  if (!obstructions.length || !Array.isArray(ring) || ring.length < 3 || roofAreaM2 <= 0) return 0;
  const cle = `${ecritExacte(roofAreaM2)}|${cleAnneau(ring)}|${obstructions.map(cleAnneau).join('/')}`;
  const connu = RECOUVREMENT_MEMO.get(cle);
  if (connu !== undefined) return connu;
  const calcule = recouvrementSurGrille(ring, obstructions, roofAreaM2);
  if (RECOUVREMENT_MEMO.size >= RECOUVREMENT_MEMO_MAX) RECOUVREMENT_MEMO.delete(RECOUVREMENT_MEMO.keys().next().value as string);
  RECOUVREMENT_MEMO.set(cle, calcule);
  return calcule;
}

/** La grille 110 × 110 elle-même (calcul d'avant le lot 64, inchangé). */
function recouvrementSurGrille(ring: LngLat[], obstructions: LngLat[][], roofAreaM2: number): number {
  const [minLng, minLat, maxLng, maxLat] = ringBBox(ring);
  const n = OVERLAP_SAMPLES;
  let inRoof = 0;
  let blocked = 0;
  for (let i = 0; i < n; i++) {
    const lng = minLng + ((i + 0.5) / n) * (maxLng - minLng);
    for (let j = 0; j < n; j++) {
      const lat = minLat + ((j + 0.5) / n) * (maxLat - minLat);
      const pt: [number, number] = [lng, lat];
      if (!pointInPolygon(pt, ring)) continue;
      inRoof++;
      if (obstructions.some((o) => pointInPolygon(pt, o))) blocked++;
    }
  }
  if (inRoof === 0) return 0;
  return roofAreaM2 * (blocked / inRoof);
}
