// ACAL1919 — les phrases des cartes de recommandation, hors d'`optimizer.ts` (plus de 2 000 lignes : il ne grossit pas).
// Une carte dit UN nombre de panneaux : celui de la pose annoncée dans son en-tête. Quand ce que le toit TIENT diffère
// de ce qui est posé (le nombre de panneaux à poser), la phrase nomme les deux nombres au lieu d'en citer un second sans le dire.

export interface LignePhrase {
  fitCount: number;
  placedCount: number;
  tiltDeg: number;
  layoutLabel: string;
}

/** ACAL2164 — accord au singulier : « 1 panneau », « 4 panneaux ». */
export const motPanneaux = (n: number): string => (n === 1 ? 'panneau' : 'panneaux');

/** Carte « Densité maximale (plein sud) » : le nombre qui TIENT est dit comme tel, le nombre posé aussi s'il diffère. */
export function phraseDensiteMax(r: LignePhrase): string {
  const lieu = `à ${r.tiltDeg}°, ${r.layoutLabel}`;
  if (r.placedCount === r.fitCount) return `La plus dense en plein sud : ${r.fitCount} panneaux tiennent ${lieu}.`;
  // R74-O4 — « cible » est la cible servie (factures du lead, note sous le champ) : le nombre posé ici est celui des
  // panneaux À POSER (D-ACAL-155), nommé comme tel ; un mot, un nombre.
  return `La plus dense en plein sud : ${r.fitCount} tiennent au total ${lieu}, ${r.placedCount} posés, le nombre de panneaux à poser.`;
}
