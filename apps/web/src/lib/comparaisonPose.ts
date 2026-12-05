/**
 * Fondateur 05/12/2026 — lecture STRICTE de la clé additive `comparaison_pose` de la page client
 * (contrat `src/contract_samples/comparaison_pose.json`) et textes du tableau « Pourquoi N panneaux à X° ».
 *
 * Le serveur met les rapports rangés (rendement de la pose réelle à chaque inclinaison, TTC d'un panneau
 * posé) à l'échelle des chiffres DU DEVIS : la ligne retenue reprend exactement le haut de page. Rien
 * n'est recalculé ici.
 *
 * PUR (aucun DOM). Clé absente ou malformée → `null`, jamais un throw ni un chiffre deviné.
 */
import { formatNumber } from './proposition';

export interface LignePose {
  panneaux: number;
  inclinaisonDeg: number;
  kwc: number;
  productionKwhAn: number;
  economieAn: number;
  prixTtc: number;
  retourAnnees: number;
  retenu: boolean;
}

export interface ComparaisonPose {
  lignes: LignePose[];
  valeurKwh: number;
  retenuMeilleur: boolean;
}

type Langue = 'fr' | 'en' | 'ar';
export type Texte = Record<Langue, string>;

const fini = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const objet = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function lireLigne(brut: unknown): LignePose | null {
  const l = objet(brut);
  const nombres = ['panneaux', 'inclinaison_deg', 'kwc', 'production_kwh_an', 'economie_an', 'prix_ttc', 'retour_annees']
    .map((c) => fini(l?.[c]));
  if (!l || nombres.some((n) => n === null) || typeof l.retenu !== 'boolean') return null;
  const [panneaux, inclinaisonDeg, kwc, productionKwhAn, economieAn, prixTtc, retourAnnees] = nombres as number[];
  return { panneaux, inclinaisonDeg, kwc, productionKwhAn, economieAn, prixTtc, retourAnnees, retenu: l.retenu };
}

/** Le bloc, ou `null` (clé absente, moins de deux lignes lisibles, pas exactement une ligne retenue). */
export function comparaisonPose(data: unknown): ComparaisonPose | null {
  const bloc = objet(objet(data)?.comparaison_pose);
  const brutes = Array.isArray(bloc?.lignes) ? (bloc!.lignes as unknown[]) : [];
  const lignes = brutes.map(lireLigne);
  const valeurKwh = fini(bloc?.valeur_kwh);
  if (!bloc || lignes.length < 2 || lignes.some((l) => l === null) || valeurKwh === null) return null;
  const sures = lignes as LignePose[];
  if (sures.filter((l) => l.retenu).length !== 1) return null;
  return { lignes: sures, valeurKwh, retenuMeilleur: bloc.retenu_meilleur === true };
}

/** « 17 panneaux à 15° » dans les trois langues. */
export function libellePose(l: LignePose): Texte {
  const n = formatNumber(l.panneaux);
  const i = formatNumber(l.inclinaisonDeg);
  return { fr: `${n} panneaux à ${i}°`, en: `${n} panels at ${i}°`, ar: `${n} لوحاً بزاوية ${i}°` };
}

/** Le paragraphe d'explication sous le tableau. */
export function textesComparaisonPose(c: ComparaisonPose | null): Texte[] {
  if (!c) return [];
  const retenu = c.lignes.find((l) => l.retenu)!;
  const r = libellePose(retenu);
  const kwh = formatNumber(c.valeurKwh, 2);
  const lignes: Texte[] = [{
    fr: `Une inclinaison plus faible laisse la place à plus de panneaux sur votre toit. Nous avons simulé chaque pose sur le plan réel de votre toiture ; le prix inclut les panneaux, leur structure et leur fixation en plus ou en moins.`,
    en: `A lower tilt leaves room for more panels on your roof. We simulated each layout on your actual roof plan; the price includes the extra or fewer panels, their mounting structure and fixings.`,
    ar: `تتيح زاوية ميل أقل مكاناً لعدد أكبر من الألواح على سطحكم. قمنا بمحاكاة كل تركيب على المخطط الحقيقي لسطحكم؛ ويشمل السعر الألواح الإضافية أو الناقصة مع هيكلها وتثبيتها.`,
  }, {
    fr: `L’économie de chaque pose suit sa production, au prix moyen de ${kwh} DH par kWh de votre étude.`,
    en: `Each layout’s savings follow its production, at your study’s average value of ${kwh} MAD per kWh.`,
    ar: `يتبع توفير كل تركيب إنتاجه، بمتوسط قيمة ${kwh} درهم لكل كيلوواط ساعة حسب دراستكم.`,
  }];
  if (c.retenuMeilleur) lignes.push({
    fr: `Notre choix : ${r.fr} — l’installation qui se rembourse le plus vite.`,
    en: `Our choice: ${r.en} — the installation that pays back fastest.`,
    ar: `اختيارنا: ${r.ar} — التركيبة التي تُسترجع تكلفتها بأسرع وقت.`,
  });
  return lignes;
}
