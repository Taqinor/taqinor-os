/**
 * P97-04 — « autoconsommation » et « autosuffisance » du simulateur batterie : les taux de l'ANNÉE du cran,
 * la même grandeur que la couverture et l'autoconsommation du devis. Le jour type ne chiffre que son dessin
 * et ses trois kWh ; affiché en taux, il contredisait la page (72 % en janvier contre 79 % sur l'année).
 */
import type { BatteryCoverageStep } from '../proposition';

export interface TauxAnnuelsCran { couverturePct: number; autoconsoPct: number | null }

/** Les deux taux annuels d'un cran servi ; autoconsommation `null` sans production lisible (jamais devinée). */
export function tauxAnnuelsCran(
  cran: BatteryCoverageStep | null | undefined, productionAnnuelleKwh: number | null | undefined,
): TauxAnnuelsCran | null {
  if (!cran) return null;
  const { couverturePct } = cran;
  if (cran.source === 'calepinage') return { couverturePct, autoconsoPct: cran.autoconsommationPct };
  const garde = cran.directAnnuelKwh + cran.batterieAnnuelKwh;
  const taux = productionAnnuelleKwh && productionAnnuelleKwh > 0 ? (garde / productionAnnuelleKwh) * 100 : 0;
  return { couverturePct, autoconsoPct: taux > 0 && taux <= 100 ? taux : null };
}
