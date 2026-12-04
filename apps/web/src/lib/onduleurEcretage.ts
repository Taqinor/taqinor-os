/**
 * Fondateur 04/12/2026 (D1, D3) — lecture STRICTE de la clé additive `onduleur_ecretage` de la page client
 * (contrat `src/contract_samples/onduleur_ecretage.json`) et textes du bloc « onduleur supérieur ».
 *
 * L'onduleur vendu se juge par l'écrêtage de la SIMULATION du calepinage (onduleur des lignes du devis),
 * jamais la règle des 80 %. Le bloc ne paraît que si la perte atteint 1 % (`afficher`, décidé par le
 * serveur) ; il RECOMMANDE le modèle supérieur seulement si son surcoût se rembourse plus vite que
 * l'installation (`recommande`, décidé par le serveur). Aucune recommandation sans les deux délais.
 *
 * PUR (aucun DOM). Clé absente ou malformée → `null`, jamais un throw ni un chiffre deviné.
 */
import { formatNumber } from './proposition';

export type OptionEcretage = 'avec' | 'sans';

export interface OnduleurEcretage {
  afficher: boolean;
  pertePct: number;
  perteKwhAn: number;
  vendu: { designation: string; kw: number; quantite: number };
  superieur: { designation: string; kw: number; surcoutTtc: number } | null;
  gainKwhAn: number | null;
  gainMadAn: number | null;
  paybackSurcoutAnnees: number | null;
  paybackInstallationAnnees: number | null;
  recommande: boolean;
}

type Langue = 'fr' | 'en' | 'ar';
export type Texte = Record<Langue, string>;

const fini = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const objet = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function lireEntree(brut: unknown): OnduleurEcretage | null {
  const e = objet(brut);
  const vendu = objet(e?.vendu);
  const pertePct = fini(e?.perte_pct);
  const perteKwhAn = fini(e?.perte_kwh_an);
  const kw = fini(vendu?.kw);
  if (!e || !vendu || pertePct === null || perteKwhAn === null || kw === null
    || typeof vendu.designation !== 'string' || typeof e.afficher !== 'boolean') return null;
  const sup = objet(e.superieur);
  const supKw = fini(sup?.kw);
  const surcout = fini(sup?.surcout_ttc);
  const superieur = sup && supKw !== null && surcout !== null && typeof sup.designation === 'string'
    ? { designation: sup.designation, kw: supKw, surcoutTtc: surcout } : null;
  return {
    afficher: e.afficher,
    pertePct,
    perteKwhAn,
    vendu: { designation: vendu.designation, kw, quantite: fini(vendu.quantite) ?? 1 },
    superieur,
    gainKwhAn: fini(e.gain_kwh_an),
    gainMadAn: fini(e.gain_mad_an),
    paybackSurcoutAnnees: fini(e.payback_surcout_annees),
    paybackInstallationAnnees: fini(e.payback_installation_annees),
    recommande: e.recommande === true,
  };
}

/** L'entrée d'une option, ou `null` (clé absente, option omise, forme illisible). */
export function onduleurEcretage(data: unknown, option: OptionEcretage): OnduleurEcretage | null {
  const bloc = objet(objet(data)?.onduleur_ecretage);
  return bloc ? lireEntree(bloc[option]) : null;
}

const annees = (n: number): Texte => ({
  fr: `${formatNumber(n, 1)} ans`, en: `${formatNumber(n, 1)} years`, ar: `${formatNumber(n, 1)} سنة`,
});

/** Les lignes du bloc, dans l'ordre ; `[]` quand le bloc ne doit pas paraître (perte < 1 %). */
export function textesOnduleurEcretage(e: OnduleurEcretage | null): Texte[] {
  if (!e || !e.afficher) return [];
  const pct = formatNumber(e.pertePct, 1);
  const kwh = formatNumber(e.perteKwhAn);
  const lignes: Texte[] = [{
    fr: `Aux heures de plein soleil, l’onduleur prévu (${e.vendu.designation}) plafonne la production : environ ${pct} % de l’énergie des panneaux est perdue, soit ${kwh} kWh par an.`,
    en: `At peak sun hours, the planned inverter (${e.vendu.designation}) caps production: about ${pct}% of the panels’ energy is lost, i.e. ${kwh} kWh per year.`,
    ar: `في ساعات ذروة الشمس، يحدّ العاكس المقترح (${e.vendu.designation}) من الإنتاج: يضيع حوالي ${pct}٪ من طاقة الألواح، أي ${kwh} كيلوواط ساعة سنوياً.`,
  }];
  const s = e.superieur;
  if (!s) return lignes;
  const surcout = formatNumber(s.surcoutTtc);
  const gainKwh = e.gainKwhAn !== null ? formatNumber(e.gainKwhAn) : null;
  const gainMad = e.gainMadAn !== null ? formatNumber(e.gainMadAn) : null;
  lignes.push({
    fr: `Passer au modèle au-dessus (${s.designation}) coûte ${surcout} DH TTC de plus`
      + (gainKwh ? ` et récupère environ ${gainKwh} kWh par an` : '') + (gainMad ? `, soit environ ${gainMad} DH d’économies par an` : '') + '.',
    en: `Moving up to the next model (${s.designation}) costs ${surcout} MAD more (incl. VAT)`
      + (gainKwh ? ` and recovers about ${gainKwh} kWh per year` : '') + (gainMad ? `, i.e. about ${gainMad} MAD of savings per year` : '') + '.',
    ar: `الانتقال إلى الطراز الأعلى (${s.designation}) يكلّف ${surcout} درهم إضافية شاملة الضريبة`
      + (gainKwh ? ` ويسترجع حوالي ${gainKwh} كيلوواط ساعة سنوياً` : '') + (gainMad ? `، أي حوالي ${gainMad} درهم من التوفير سنوياً` : '') + '.',
  });
  const ps = e.paybackSurcoutAnnees;
  const pi = e.paybackInstallationAnnees;
  if (ps === null || pi === null) return lignes;
  const a = annees(ps);
  const b = annees(pi);
  lignes.push({
    fr: `Ce supplément se rembourse en ${a.fr} ; votre installation, en ${b.fr}.`,
    en: `This extra cost pays back in ${a.en}; your installation, in ${b.en}.`,
    ar: `يُسترجع هذا المبلغ الإضافي في ${a.ar}؛ وتُسترجع تكلفة تركيبتكم في ${b.ar}.`,
  });
  lignes.push(e.recommande ? {
    fr: 'Notre recommandation : passer au modèle au-dessus — le supplément se rembourse plus vite que l’installation elle-même.',
    en: 'Our recommendation: move up to the next model — the extra cost pays back faster than the installation itself.',
    ar: 'توصيتنا: الانتقال إلى الطراز الأعلى — يُسترجع المبلغ الإضافي أسرع من التركيبة نفسها.',
  } : {
    fr: 'Notre recommandation : garder l’onduleur prévu — le supplément se rembourserait moins vite que l’installation.',
    en: 'Our recommendation: keep the planned inverter — the extra cost would pay back more slowly than the installation.',
    ar: 'توصيتنا: الإبقاء على العاكس المقترح — المبلغ الإضافي سيُسترجع أبطأ من التركيبة.',
  });
  return lignes;
}
