// P97-09 — la taille que le moteur calcule pour UN comportement (`profils_comparatifs`), dite face à celle du devis.
// Écrire « Installation optimale : 3,55 kWc » sous un devis de 8,52 kWc le contredisait sans rien expliquer. On dit
// donc ce que la taille calculée équilibre (prix et économies), ce qu'elle fait économiser, et ce que le devis
// prévoit. Tous les nombres sont SERVIS ; un nombre absent retire son morceau de phrase.
import { formatMAD, formatNumber, type OccupancyOptimal, type OccupancyScenarios } from '../proposition';

type Tri = { fr: string; en: string; ar: string };

const kwh = (v: number): string => (Number.isInteger(v) ? String(v) : formatNumber(v, 1));

/** « 7,1 kWc + 4,6 kWh de batterie » dans les trois langues. */
function installation(kwc: number, batterieKwh: number): Tri {
  const k = formatNumber(kwc, 2);
  const b = batterieKwh > 0 ? kwh(batterieKwh) : null;
  return {
    fr: `${k} kWc${b ? ` + ${b} kWh de batterie` : ''}`,
    en: `${k} kWp${b ? ` + ${b} kWh battery` : ''}`,
    ar: `${k} kWc${b ? ` + ${b} kWh بطارية` : ''}`,
  };
}

export function phraseTailleComportement(
  optimal: OccupancyOptimal | null,
  devis: Pick<OccupancyScenarios, 'kwcDevis' | 'batterieKwhDevis' | 'avecBatterie'>,
): Tri | null {
  if (!optimal) return null;
  if (optimal.identiqueAuDevis === true) {
    return {
      fr: 'Votre devis est déjà optimal pour ce profil.',
      en: 'Your quote is already optimal for this profile.',
      ar: 'عرضكم مثالي بالفعل لهذا النمط.',
    };
  }
  const o = installation(optimal.kwc, optimal.avecBatterie ? optimal.batterieKwh : 0);
  const eco = optimal.economieMad !== null && optimal.economieMad > 0 ? formatMAD(optimal.economieMad) : null;
  const d = devis.kwcDevis !== null && devis.kwcDevis > 0
    ? installation(devis.kwcDevis, devis.avecBatterie ? devis.batterieKwhDevis : 0) : null;
  return {
    fr: `Pour ce comportement, le meilleur équilibre entre prix et économies se situe à ${o.fr}`
      + `${eco ? ` (environ ${eco} économisés par an)` : ''}.${d ? ` Votre devis prévoit ${d.fr}.` : ''}`,
    en: `For this behaviour, the best balance between price and savings is at ${o.en}`
      + `${eco ? ` (about ${eco} saved per year)` : ''}.${d ? ` Your quote provides ${d.en}.` : ''}`,
    ar: `لهذا السلوك، أفضل توازن بين الثمن والتوفير هو ${o.ar}`
      + `${eco ? ` (توفير حوالي ${eco} في السنة)` : ''}.${d ? ` عرضكم يشمل ${d.ar}.` : ''}`,
  };
}
