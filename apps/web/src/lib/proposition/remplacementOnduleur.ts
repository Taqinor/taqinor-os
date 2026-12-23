/**
 * P97-08 — POURQUOI LE CUMUL BAISSE UNE ANNÉE DONNÉE.
 *
 * La trésorerie servie (`quote.cashflow_*`) provisionne le remplacement de
 * l'onduleur : le cumul recule d'un coup cette année-là. La cause est LUE dans
 * `quote.cashflow_assumptions` (année et coût servis par le moteur, les mêmes
 * que sur le PDF) et n'est dite QUE si la série affichée recule vraiment cette
 * année-là. Hypothèse absente ou série sans recul ⇒ `null` : aucune phrase.
 *
 * Le montant est celui de l'onduleur de l'option DONT la série est affichée
 * (`inverter_replace_cost_sans` / `_avec`). `inverter_replace_cost` seul est celui
 * de l'option avec batterie dès qu'il y a du stockage : sur un devis à deux options
 * sans les deux clés, on ne sait pas à quelle série il va, la cause est dite sans montant.
 */
import { formatMAD } from '../proposition';

const coutServi = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null);

export function phraseRemplacementOnduleur(
  payload: unknown,
  serie: ReadonlyArray<{ annee: number; cumuleMad: number }>,
  option: 'sans' | 'avec',
  coutUniqueAmbigu: boolean,
): { fr: string; en: string; ar: string } | null {
  const hypotheses = (payload as { quote?: { cashflow_assumptions?: Record<string, unknown> | null } } | null)?.quote?.cashflow_assumptions;
  const annee = hypotheses?.inverter_replace_year;
  const coutOption = coutServi(hypotheses?.[`inverter_replace_cost_${option}`]);
  const coutUnique = coutServi(hypotheses?.inverter_replace_cost);
  if (typeof annee !== 'number' || (coutOption === null && coutUnique === null)) return null;
  const ici = serie.find((p) => p.annee === annee);
  const avant = serie.find((p) => p.annee === annee - 1);
  if (!ici || !avant || ici.cumuleMad >= avant.cumuleMad) return null;
  const cout = coutOption ?? (coutUniqueAmbigu ? null : coutUnique);
  const montant = cout === null ? '' : ` : ${formatMAD(cout)}`;
  const montantSuite = montant.trimStart();
  return {
    fr: `En année ${annee}, le cumul baisse parce que nous comptons le remplacement de l’onduleur${montant}.`,
    en: `In year ${annee}, the running total drops because we include replacing the inverter${montantSuite}.`,
    ar: `في السنة ${annee}، ينخفض المجموع لأننا نحتسب استبدال العاكس${montantSuite}.`,
  };
}
