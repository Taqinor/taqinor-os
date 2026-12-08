/**
 * L5 questionnaire (08/12/2026) — le PARCOURS : la suite d'écrans que traverse le
 * client. Logique PURE (aucun DOM) : la page la calcule côté serveur, le script
 * client la relit.
 *
 * Un écran porte des « parts » = (section, colonnes). La SECTION reste l'unité
 * d'enregistrement du contrat (un POST par section) ; un écran n'envoie QUE ses
 * propres colonnes (le serveur n'écrase jamais par du vide). Plusieurs écrans
 * peuvent donc partager une section (énergie : facture + été, compteur + batterie).
 *
 * Particulier : six écrans, deux questions courtes au plus par écran (décisions de Reda
 * du 08/12/2026) ; le pro (questionnaireParcoursPro.ts) et l'agriculteur
 * (questionnaireParcoursAgricole.ts) suivent le même modèle.
 */
import {
  type EquipementKey,
  type QuestionnaireLang,
  type QuestionnaireSectionId,
  EQUIPEMENT_KEYS,
  TYPE_TOITURE_VALUES,
  champDemande,
  eteDifferentePrefill,
  isPhotoSection,
} from './questionnaire';

export interface PartEcran {
  section: QuestionnaireSectionId;
  /** Colonnes que l'écran dessine et envoie ; absent = toute la section (écran regroupé). */
  champs?: readonly string[];
  /** Colonnes ENVOYÉES en plus, jamais lues pour la reprise : la condition dont
   *  buildSectionReponses a besoin pour garder `champs` (mode de pompe — agricole ; tension, contrat — pro). */
  avec?: readonly string[];
}

export type GenreEcran = 'accueil' | 'question' | 'recap';

export interface EcranParcours {
  id: string;
  genre: GenreEcran;
  parts: PartEcran[];
  /** Écran conditionnel : un jeton de condition (pro, `conditionsPro`) ; un équipement coché ouvrait une
   *  « précision » au particulier jusqu'au 08/12/2026 (mécanique gardée, plus utilisée par son parcours). */
  si?: EquipementKey | string;
  /** Écran facultatif (pro) : nom de son groupe ; « Passer » saute tout le groupe. */
  facultatif?: string;
  /** Écran conditionnel (agricole) : visible seulement si, pour chaque colonne, la réponse courante (jeton
   *  « colonne=valeur » de l'état, '' = pas encore répondu) est l'une des valeurs listées. */
  quand?: Readonly<Record<string, readonly string[]>>;
}

interface DefEcran {
  id: string;
  parts: Array<{ section: QuestionnaireSectionId; champs: readonly string[] }>;
}

/**
 * Parcours du PARTICULIER, dans l'ordre : 6 écrans de questions, AUCUN écran conditionnel.
 * Décisions de Reda du 08/12/2026 :
 * - surface et âge du toit retirés (aucun calcul ne les lit, le toit est dessiné au calepinage) ;
 * - « la facture donne la quantité » : les équipements ne disent plus que À QUELLE HEURE la
 *   maison consomme (le moteur horaire lit les cases comme des couches) — plus aucune précision
 *   par équipement (pièces climatisées, créneau du chauffe-eau, pompe de piscine, km par semaine) ;
 *   seule la voiture électrique garde « déjà là / prévue », sur le même écran (une voiture prévue
 *   n'est pas encore dans la facture) ; propriétaire / locataire retiré ;
 * - « plus c'est court, plus le client est content » : deux questions courtes par écran —
 *   facture + été, présence + équipements, compteur + batterie (écrans `data-multi`).
 * Un écran peut porter deux sections (présence + équipements) : un POST par section.
 */
export const ECRANS_RESIDENTIELS: readonly DefEcran[] = [
  {
    id: 'facture',
    parts: [
      { section: 'energie', champs: ['facture_hiver', 'conso_mensuelle_kwh', 'ete_differente', 'facture_ete'] },
      { section: 'photo_facture', champs: [] },
    ],
  },
  {
    id: 'presence',
    parts: [
      { section: 'occupation', champs: ['occupation_jour'] },
      { section: 'equipements', champs: [...EQUIPEMENT_KEYS, 'equip_ve_statut'] },
    ],
  },
  { id: 'compteur', parts: [{ section: 'energie', champs: ['raccordement', 'batterie_souhaitee'] }] },
  { id: 'toit', parts: [{ section: 'toiture', champs: ['type_toiture'] }] },
  {
    id: 'position',
    parts: [
      { section: 'gps', champs: ['gps_lat', 'gps_lng'] },
      { section: 'contact', champs: ['ville', 'adresse'] },
    ],
  },
  {
    id: 'photos',
    parts: [
      { section: 'photo_compteur', champs: [] },
      { section: 'photo_tableau', champs: [] },
    ],
  },
];

/** Colonnes que le serveur sait écrire mais que le particulier ne pose plus (décisions de Reda du
 *  08/12/2026) : jamais dessinées ni envoyées ; une valeur déjà connue du lead n'est pas effacée. */
export const COLONNES_NON_POSEES_PARTICULIER = [
  'surface_toiture_m2', 'roof_age', 'ownership',
  'equip_clim_pieces', 'equip_chauffe_eau_creneau', 'equip_piscine_pompe_kw', 'equip_ve_km_semaine',
] as const;

/** Écrans du particulier qui posent DEUX questions courtes (`data-multi`) : la carte n'avance
 *  seule que l'écran complet, « Continuer » reste toujours là (controles.ts). */
export const ECRANS_MULTI_PARTICULIER = ['facture', 'presence', 'compteur'] as const;

const ACCUEIL: EcranParcours = { id: 'accueil', genre: 'accueil', parts: [] };

/**
 * Écrans du particulier : l'accueil, puis chaque écran dont au moins une colonne est
 * SERVIE (`demande(section, champ)`), puis le récapitulatif (toujours : il porte
 * l'e-mail si le serveur le demande). Une part ne garde que ses colonnes servies.
 */
export function ecransResidentiels(
  sections: readonly QuestionnaireSectionId[],
  champs: Partial<Record<QuestionnaireSectionId, string[]>>,
): EcranParcours[] {
  const servies = new Set(sections);
  const out: EcranParcours[] = [ACCUEIL];
  for (const def of ECRANS_RESIDENTIELS) {
    const parts = partsServies(def.parts, servies, champs);
    if (parts.length > 0) out.push({ id: def.id, genre: 'question', parts });
  }
  out.push(ecranRecap(servies, champs));
  return out;
}

/**
 * Parts d'un écran gardées pour ce lien (particulier et pro) : seulement les sections
 * servies et, dans chacune, les colonnes demandées ; une photo garde sa part (vide).
 */
export function partsServies(
  defParts: ReadonlyArray<{ section: QuestionnaireSectionId; champs: readonly string[]; avec?: readonly string[] }>,
  servies: ReadonlySet<QuestionnaireSectionId>,
  champs: Partial<Record<QuestionnaireSectionId, string[]>>,
): PartEcran[] {
  const parts: PartEcran[] = [];
  for (const p of defParts) {
    if (!servies.has(p.section)) continue;
    if (isPhotoSection(p.section)) {
      parts.push({ section: p.section, champs: [] });
      continue;
    }
    const garde = p.champs.filter((c) => champDemande(champs, p.section, c));
    if (garde.length > 0) parts.push({ section: p.section, champs: garde, ...(p.avec ? { avec: p.avec } : {}) });
  }
  return parts;
}

/** Le récapitulatif, toujours dernier : il porte l'e-mail si le serveur le demande. */
export function ecranRecap(
  servies: ReadonlySet<QuestionnaireSectionId>,
  champs: Partial<Record<QuestionnaireSectionId, string[]>>,
): EcranParcours {
  const parts: PartEcran[] = servies.has('contact') && champDemande(champs, 'contact', 'email')
    ? [{ section: 'contact', champs: ['email'] }]
    : [];
  return { id: 'recap', genre: 'recap', parts };
}

/** Une colonne dite servie à un écran du parcours (`sert(e, 'gps')`, `sert(e, 'activite', 'groupe_kva')`). */
export const ecranSert = (e: EcranParcours, section: QuestionnaireSectionId, champ?: string): boolean =>
  e.parts.some((p) => p.section === section && (champ === undefined || (p.champs ?? []).includes(champ)));

/** Props communes aux deux parcours dessinés écran par écran (particulier, pro). */
export interface PropsParcours {
  ecrans: EcranParcours[];
  prefill: Record<string, unknown>;
  prefillStr: (cle: string) => string;
  demande: (section: QuestionnaireSectionId, cle: string) => boolean;
  gpsDejaConnu: boolean;
}

/** Un écran de précision n'apparaît que si son équipement est coché (l'aperçu interne montre tout). */
export function ecranVisible(e: EcranParcours, coches: ReadonlySet<string>, interne = false): boolean {
  if (interne) return true;
  if (e.si && !coches.has(e.si)) return false;
  return !e.quand || Object.entries(e.quand).every(([cle, valeurs]) => valeurs.includes(valeurEtat(coches, cle)));
}

/** Valeur d'une colonne dans l'état (jeton « colonne=valeur ») ; '' si absente. */
export function valeurEtat(etat: ReadonlySet<string>, cle: string): string {
  for (const jeton of etat) if (jeton.startsWith(`${cle}=`)) return jeton.slice(cle.length + 1);
  return '';
}

/** Index de l'écran visible suivant (ou -1), du précédent (ou -1). */
export function indexSuivant(ecrans: readonly EcranParcours[], i: number, coches: ReadonlySet<string>, interne = false): number {
  for (let k = i + 1; k < ecrans.length; k++) if (ecranVisible(ecrans[k], coches, interne)) return k;
  return -1;
}
export function indexPrecedent(ecrans: readonly EcranParcours[], i: number, coches: ReadonlySet<string>, interne = false): number {
  for (let k = i - 1; k >= 0; k--) if (ecranVisible(ecrans[k], coches, interne)) return k;
  return -1;
}

/** Index des écrans visibles pour l'état donné (photo prise quand le client quitte le récapitulatif). */
export function ecransVisibles(ecrans: readonly EcranParcours[], coches: ReadonlySet<string>, interne = false): Set<number> {
  const out = new Set<number>();
  ecrans.forEach((e, k) => {
    if (ecranVisible(e, coches, interne)) out.add(k);
  });
  return out;
}

/**
 * T1A-1 / T1B-8 — écran ouvert DEPUIS le récapitulatif : après la réponse, on revient au
 * récapitulatif. Seuls les écrans NEUFS que la réponse fait apparaître (absents de `vus`, la
 * photo prise en quittant le récapitulatif) et encore vides (`repondu` faux) passent avant.
 * Sans récapitulatif, l'écran suivant ordinaire.
 */
export function indexApresModification(
  ecrans: readonly EcranParcours[],
  i: number,
  coches: ReadonlySet<string>,
  vus: ReadonlySet<number>,
  repondu: (e: EcranParcours) => boolean,
  interne = false,
): number {
  for (let k = i + 1; k < ecrans.length; k++) {
    const e = ecrans[k];
    if (e.genre !== 'question' || vus.has(k) || !ecranVisible(e, coches, interne)) continue;
    if (!repondu(e)) return k;
  }
  const recap = ecrans.findIndex((e) => e.genre === 'recap');
  return recap >= 0 ? recap : indexSuivant(ecrans, i, coches, interne);
}

/**
 * « n sur N » : rang de l'écran parmi les questions PRINCIPALES (0 sur l'accueil et le récapitulatif).
 * Un écran de précision (`si` d'un équipement — le particulier n'en a plus depuis le 08/12/2026) porte
 * le numéro de la question principale qui le précède, et la barre ne compte jamais les précisions : elle ne grandit pas quand le client coche des
 * équipements, et l'accueil annonce le même nombre (R0-7). Un embranchement (`quand` : alimentation
 * de la pompe, pompe gardée…) n'est compté que s'il sera réellement traversé pour l'état donné ;
 * de même au pro, un écran ouvert par un jeton (`si` hors équipement : registres MT, questions de
 * l'activité, pente du toit…) est une vraie question, comptée quand elle est visible. L'écran FACULTATIF
 * du pro (« pour gagner du temps à la visite », `facultatif`) n'est jamais compté (tour 1, lane PRO).
 */
export function compteEtape(
  ecrans: readonly EcranParcours[],
  i: number,
  coches: ReadonlySet<string> = new Set(),
  interne = false,
): { n: number; total: number } {
  const principales = ecrans
    .map((e, k) => ({ e, k }))
    .filter(({ e }) => e.genre === 'question' && !estPrecision(e) && !e.facultatif && ecranVisible(e, coches, interne));
  const courant = ecrans[i];
  if (!courant || courant.genre !== 'question') return { n: 0, total: principales.length };
  const rang = principales.filter(({ k }) => k <= i).length;
  return { n: rang, total: principales.length };
}

/**
 * T1A-6 — écran de précision (`si` d'un équipement) : son rang parmi les précisions VISIBLES de
 * la même question principale (« précision 2 sur 5 »). `null` hors écran de précision. Le total
 * des questions principales (compteEtape) ne bouge pas.
 */
export function comptePrecision(
  ecrans: readonly EcranParcours[],
  i: number,
  coches: ReadonlySet<string> = new Set(),
  interne = false,
): { n: number; total: number } | null {
  const e = ecrans[i];
  if (!e || !estPrecision(e) || !ecranVisible(e, coches, interne)) return null;
  let debut = i;
  while (debut > 0 && estPrecision(ecrans[debut - 1])) debut--;
  let fin = i;
  while (fin + 1 < ecrans.length && estPrecision(ecrans[fin + 1])) fin++;
  const visibles: number[] = [];
  for (let k = debut; k <= fin; k++) if (ecranVisible(ecrans[k], coches, interne)) visibles.push(k);
  return { n: visibles.indexOf(i) + 1, total: visibles.length };
}

/** « précision 1 sur 4 » dans la langue du client (T1A-6) ; '' hors écran de précision. */
export function libellePrecision(precision: { n: number; total: number } | null | undefined, lang: QuestionnaireLang): string {
  if (!precision) return '';
  return lang === 'en' ? `detail ${precision.n} of ${precision.total}`
    : lang === 'ar' ? `تفصيل ${precision.n} من ${precision.total}`
    : `précision ${precision.n} sur ${precision.total}`;
}

/** « 3 sur 8 » dans la langue du client ; avec `precision`, « 2 sur 10 · précision 1 sur 4 » (T1A-6). L'en-tête
 *  affiche la précision SOUS la barre (`libellePrecision`) : à côté, elle réduisait la barre à 138 px. */
export function libelleCompte(n: number, total: number, lang: QuestionnaireLang, precision?: { n: number; total: number } | null): string {
  if (n <= 0) return '';
  const base = lang === 'en' ? `${n} of ${total}` : lang === 'ar' ? `${n} من ${total}` : `${n} sur ${total}`;
  return precision ? `${base} · ${libellePrecision(precision, lang)}` : base;
}

/** Libellé du bouton principal selon l'écran. */
export function libelleBouton(genre: GenreEcran, dernier: boolean, lang: QuestionnaireLang): string {
  const t =
    genre === 'accueil' ? { fr: 'Commencer', en: 'Start', ar: 'ابدأ' }
    : genre === 'recap' ? { fr: 'Envoyer mes réponses', en: 'Send my answers', ar: 'إرسال أجوبتي' }
    : dernier ? { fr: 'Terminer', en: 'Finish', ar: 'إنهاء' }
    : { fr: 'Continuer', en: 'Continue', ar: 'متابعة' };
  return t[lang];
}

/**
 * Carte « toit » à montrer pour la valeur que le lead porte déjà (R0-1) : le client n'a que
 * quatre cartes, le lead en connaît six — bac acier se lit « tôle / bac acier », fibrociment
 * « autre » ; rien de reconnu → aucune carte (jamais une valeur inventée).
 */
export function carteToitPourPrefill(valeur: string): string {
  const v = valeur === 'bac_acier' ? 'tole_metal' : valeur === 'fibrociment' ? 'autre' : valeur;
  return (TYPE_TOITURE_VALUES as readonly string[]).includes(v) ? v : '';
}

/** Colonnes ENVOYÉES par une part : les siennes, plus l'équipement parent d'un écran de précision
 *  (la précision n'est écrite que si l'équipement est « oui » — buildSectionReponses). */
export function champsEnvoyes(ecran: EcranParcours, part: PartEcran): readonly string[] | undefined {
  if (!part.champs) return undefined;
  const propres = part.avec ? [...part.avec, ...part.champs] : part.champs;
  return estPrecision(ecran) ? [ecran.si as string, ...propres] : propres;
}

/** T1B-12 — écran facultatif : groupe « Passer » du pro, ou écran fait de photos seulement. */
export function ecranFacultatif(e: EcranParcours): boolean {
  return !!e.facultatif || (e.genre === 'question' && e.parts.length > 0 && e.parts.every((p) => isPhotoSection(p.section)));
}

/** Écran de précision d'un équipement (particulier) — pas un jeton de condition du pro. */
function estPrecision(e: EcranParcours): boolean {
  return !!e.si && (EQUIPEMENT_KEYS as readonly string[]).includes(e.si);
}

/** Ne garde de `raw` que les colonnes de l'écran (`champs` absent = tout). */
export function restreindre(raw: Record<string, unknown>, champs?: readonly string[]): Record<string, unknown> {
  if (!champs) return raw;
  const out: Record<string, unknown> = {};
  for (const c of champs) if (Object.prototype.hasOwnProperty.call(raw, c)) out[c] = raw[c];
  return out;
}

/** Le « vu » (prefill_vu) d'un POST d'écran ne porte que les colonnes de cet écran. */
export function limiterVu<T extends { prefill_vu?: Record<string, unknown> }>(body: T, champs?: readonly string[]): T {
  if (!champs || !body.prefill_vu) return body;
  const vu = restreindre(body.prefill_vu, champs);
  const out = { ...body };
  if (Object.keys(vu).length > 0) out.prefill_vu = vu;
  else delete out.prefill_vu;
  return out;
}

/**
 * Montant tapé → nombre, sans jamais refuser ni corriger ce que le client voit :
 * espaces de milliers retirés, virgule décimale acceptée, chiffres arabes (٠-٩, ۰-۹)
 * lus. Rien de lisible → `null`.
 */
export function lireMontant(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s']/g, '')
    .replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Décision de Reda (08/12/2026) : une facture qui couvre 2 mois est envoyée ramenée au mois. */
export function factureMensuelle(montant: number | null, mois: number): number | null {
  if (montant == null || !Number.isFinite(montant)) return null;
  const m = mois === 2 ? 2 : 1;
  return Math.round((montant / m) * 100) / 100;
}

/**
 * Écran « facture » : le montant ET les kWh tapés pour la MÊME facture. Une facture de 2 mois
 * part ramenée au mois pour les deux (R0-5 : seul le montant l'était). Un champ illisible ou
 * vide est absent du résultat (le serveur n'écrase jamais par du vide).
 */
export function montantsFacture(montant: unknown, kwh: unknown, mois: number): { facture_hiver?: number; conso_mensuelle_kwh?: number } {
  const out: { facture_hiver?: number; conso_mensuelle_kwh?: number } = {};
  const dh = factureMensuelle(lireMontant(montant), mois);
  const kw = factureMensuelle(lireMontant(kwh), mois);
  if (dh != null) out.facture_hiver = dh;
  if (kw != null) out.conso_mensuelle_kwh = kw;
  return out;
}

const vide = (v: unknown): boolean =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** Un écran est « répondu » quand une de ses colonnes (hors équipement parent) est connue
 *  dans le pré-remplissage, ou quand une de ses sections photo a déjà été envoyée. */
export function ecranRepondu(
  e: EcranParcours,
  prefill: Record<string, unknown>,
  repondu: Partial<Record<QuestionnaireSectionId, boolean>>,
): boolean {
  return e.parts.some((p) => {
    if (isPhotoSection(p.section)) return repondu[p.section] === true;
    const cols = p.champs ?? [];
    return cols.some((c) => {
      // `ete_differente: false` est le défaut serveur : seul, il ne prouve aucune réponse.
      if (c === 'ete_differente') return eteDifferentePrefill(prefill, repondu) !== '';
      return !vide(prefill[c]);
    });
  });
}

/**
 * Écran d'ouverture (reprise) : le premier écran de question VISIBLE encore vide dans le
 * pré-remplissage. Rien de répondu → l'accueil ; tout répondu → le récapitulatif (ou le
 * dernier écran d'un parcours sans récapitulatif).
 */
export function indexReprise(
  ecrans: readonly EcranParcours[],
  prefill: Record<string, unknown>,
  repondu: Partial<Record<QuestionnaireSectionId, boolean>>,
  coches: ReadonlySet<string>,
): number {
  const questions = ecrans
    .map((e, k) => ({ e, k }))
    .filter(({ e }) => e.genre === 'question' && ecranVisible(e, coches));
  if (questions.length === 0) return 0;
  const faits = questions.map(({ e }) => ecranRepondu(e, prefill, repondu));
  if (!faits.some(Boolean)) return 0;
  const premier = questions.find((_, i) => !faits[i]);
  if (premier) return premier.k;
  const recap = ecrans.findIndex((e) => e.genre === 'recap');
  return recap >= 0 ? recap : questions[questions.length - 1].k;
}

/** Équipements cochés dans le pré-remplissage (pour la reprise et le premier rendu). */
export function equipementsCoches(prefill: Record<string, unknown>): Set<string> {
  return new Set(EQUIPEMENT_KEYS.filter((k) => prefill[k] === true));
}
