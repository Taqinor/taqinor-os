/**
 * P97-08 — POURQUOI LE CUMUL BAISSE UNE ANNÉE DONNÉE.
 *
 * La trésorerie servie (`quote.cashflow_*`) provisionne le remplacement de
 * l'onduleur : le cumul recule d'un coup cette année-là. La cause est LUE dans
 * `quote.cashflow_assumptions` (année et coût servis par le moteur, les mêmes
 * que sur le PDF) et n'est dite QUE si la série affichée recule vraiment cette
 * année-là. Hypothèse absente ou série sans recul ⇒ `null` : aucune phrase.
 */
import { formatMAD } from '../proposition';

export function phraseRemplacementOnduleur(
  payload: unknown,
  serie: ReadonlyArray<{ annee: number; cumuleMad: number }>,
): { fr: string; en: string; ar: string } | null {
  const quote = (payload as { quote?: { cashflow_assumptions?: Record<string, unknown> | null } } | null)?.quote;
  const annee = quote?.cashflow_assumptions?.inverter_replace_year;
  const cout = quote?.cashflow_assumptions?.inverter_replace_cost;
  if (typeof annee !== 'number' || typeof cout !== 'number' || !(cout > 0)) return null;
  const ici = serie.find((p) => p.annee === annee);
  const avant = serie.find((p) => p.annee === annee - 1);
  if (!ici || !avant || ici.cumuleMad >= avant.cumuleMad) return null;
  const montant = formatMAD(cout);
  return {
    fr: `En année ${annee}, le cumul baisse parce que nous comptons le remplacement de l’onduleur : ${montant}.`,
    en: `In year ${annee}, the running total drops because we include replacing the inverter: ${montant}.`,
    ar: `في السنة ${annee}، ينخفض المجموع لأننا نحتسب استبدال العاكس: ${montant}.`,
  };
}
