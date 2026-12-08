/**
 * L5 questionnaire (08/12/2026, lane W2-AGRI) — le PARCOURS AGRICOLE (lead de pompage) :
 * une question (ou un petit groupe de ≤ 3 saisies liées) par écran, comme le particulier.
 * Logique PURE (aucun DOM) : la page la calcule côté serveur, le script client la relit.
 *
 * Ordre : de ce que l'agriculteur sait le mieux (sa culture, comment il irrigue, comment il
 * pompe aujourd'hui, ce que ça lui coûte) vers le technique (son eau, son forage, les
 * profondeurs et les débits), puis la position du terrain, les photos, le récapitulatif.
 *
 * Toutes les colonnes de la section `pompage` restent celles du contrat (colonnes_ecrites) ;
 * chaque écran n'envoie QUE ses colonnes, plus la condition dont buildSectionReponses a besoin
 * pour les garder (`avec` : l'alimentation actuelle, le mode de pompe). Les écrans de la
 * pompe actuelle disparaissent quand l'alimentation vaut « aucune » (CQSTW9) ; la plaque
 * n'apparaît que pour « je garde ma pompe » ; les dépenses suivent l'alimentation déclarée.
 * Aucune valeur par défaut n'est jamais posée pour une colonne de pompage.
 */
import { type EcranParcours, type PartEcran, lireMontant } from './questionnaireParcours';
import { type QuestionnaireSectionId, champDemande, isPhotoSection } from './questionnaire';
import { CHAMPS_POMPAGE_CQST } from './questionnaireChamps';

/** Sections qui signent un lead agricole (le serveur ne les sert qu'à lui — AGR411). */
export const SECTIONS_AGRICOLES: readonly QuestionnaireSectionId[] = ['pompage', 'photo_pompe', 'photo_forage'];

/** `true` pour un lien agricole : au moins une section de pompage est servie. */
export function estParcoursAgricole(sections: readonly QuestionnaireSectionId[]): boolean {
  return sections.some((s) => SECTIONS_AGRICOLES.includes(s));
}

const ALIM = 'pompe_alim_actuelle';
const MODE = 'mode_pompe';
/** Colonnes dont la réponse COURANTE pilote la visibilité des écrans (jetons « colonne=valeur »). */
export const CLES_ETAT_AGRICOLE = [ALIM, MODE] as const;

/** Une pompe existe (ou on ne sait pas encore) : tout sauf « aucune ». */
const AVEC_POMPE = ['', 'diesel', 'butane', 'electrique'] as const;
type Condition = { quand: Readonly<Record<string, readonly string[]>>; avec: readonly string[] };
const ACTUELLE: Condition = { quand: { [ALIM]: AVEC_POMPE }, avec: [ALIM] };
const PLAQUE: Condition = { quand: { [ALIM]: AVEC_POMPE, [MODE]: ['existante'] }, avec: [ALIM, MODE] };
const ELECTRIQUE: Condition = { quand: { [ALIM]: ['electrique'] }, avec: [ALIM] };
// T1B-4 — tension et phases n'existent que sur la plaque d'une pompe ÉLECTRIQUE gardée (jamais un moteur diesel).
const PLAQUE_ELECTRIQUE: Condition = { quand: { [ALIM]: ['electrique'], [MODE]: ['existante'] }, avec: [ALIM, MODE] };
// Carburant : posé pour le butane et le gasoil (ou une alimentation pas encore connue, comme avant).
const BUTANE: Condition = { quand: { [ALIM]: ['', 'butane'] }, avec: [ALIM] };
const CARBURANT: Condition = { quand: { [ALIM]: ['', 'butane', 'diesel'] }, avec: [ALIM] };

/** Condition d'une colonne du registre CQST (drapeaux `plaque` / `electrique` / `actuelle`). */
function conditionRegistre(cle: string): Condition | undefined {
  const c = CHAMPS_POMPAGE_CQST.find((x) => x.cle === cle);
  if (!c) return undefined;
  if (c.plaque) return PLAQUE;
  if (c.electrique) return ELECTRIQUE;
  if (c.actuelle) return ACTUELLE;
  return undefined;
}

interface DefEcranAgricole {
  id: string;
  champs: readonly string[];
  condition?: Condition;
  /** Section photo posée sur le même écran (la plaque : « envoyer une photo » au lieu de recopier). */
  photo?: QuestionnaireSectionId;
}

const def = (id: string, champs: readonly string[], extra: Partial<DefEcranAgricole> = {}): DefEcranAgricole => ({
  id, champs, condition: extra.condition ?? conditionRegistre(champs[0]), ...(extra.photo ? { photo: extra.photo } : {}),
});

/** Écrans de la section `pompage`, dans l'ordre (chaque colonne du contrat exactement une fois). */
export const ECRANS_AGRICOLES: readonly DefEcranAgricole[] = [
  // Ce qu'il cultive et comment il irrigue.
  def('agri_culture', ['culture', 'surface_irriguee_ha']),
  def('agri_methode', ['irrigation_methode']),
  def('agri_mois', ['mois_irrigation']),
  def('agri_jours', ['jours_irrigation_semaine']),
  // Comment il pompe aujourd'hui, et ce que ça lui coûte.
  def('agri_alim', [ALIM]),
  def('agri_heures', ['pompage_heures_jour']),
  def('agri_butane', ['butane_bouteilles_jour'], { condition: BUTANE }),
  def('agri_carburant', ['carburant_prix_unitaire_mad', 'depense_carburant_mad_mois'], { condition: CARBURANT }),
  def('agri_electricite', ['depense_electricite_pompe_mad_mois']),
  // Son projet : pompe neuve ou gardée (et alors sa plaque).
  def('agri_mode', [MODE]),
  def('agri_plaque', ['pompe_actuelle_kw'], { photo: 'photo_pompe' }),
  def('agri_plaque_tension', ['pompe_actuelle_tension_v', 'pompe_actuelle_phases'], { condition: PLAQUE_ELECTRIQUE }),
  // Le technique : son eau, son forage, les profondeurs et les débits.
  def('agri_source', ['source_eau']),
  def('agri_compteur_eau', ['compteur_eau']),
  def('agri_besoin', ['besoin_eau_m3j']),
  def('agri_niveau', ['niveau_statique_m']),
  def('agri_profondeur', ['profondeur_forage_m']),
  def('agri_debit_forage', ['debit_forage_m3h']),
  def('agri_debit_pompe', ['pompe_actuelle_debit_m3h']),
  def('agri_hmt', ['pompe_hmt_m']),
];

/** Photos de la fin du parcours (un seul écran facultatif). */
export const PHOTOS_AGRICOLES: readonly QuestionnaireSectionId[] = ['photo_pompe', 'photo_forage', 'photo_compteur'];

const ACCUEIL: EcranParcours = { id: 'accueil', genre: 'accueil', parts: [] };

/**
 * Écrans du parcours agricole : l'accueil, chaque écran de pompage dont au moins une colonne
 * est SERVIE, la position du terrain (GPS + ville / adresse), les photos, le récapitulatif
 * (toujours : il porte l'e-mail si le serveur le demande).
 */
export function ecransAgricoles(
  sections: readonly QuestionnaireSectionId[],
  champs: Partial<Record<QuestionnaireSectionId, string[]>>,
): EcranParcours[] {
  const servies = new Set(sections);
  const out: EcranParcours[] = [ACCUEIL];
  const garder = (section: QuestionnaireSectionId, cols: readonly string[]) =>
    servies.has(section) ? cols.filter((c) => champDemande(champs, section, c)) : [];
  for (const d of ECRANS_AGRICOLES) {
    const garde = garder('pompage', d.champs);
    if (garde.length === 0) continue;
    const parts: PartEcran[] = [{ section: 'pompage', champs: garde, ...(d.condition ? { avec: d.condition.avec } : {}) }];
    if (d.photo && servies.has(d.photo)) parts.push({ section: d.photo, champs: [] });
    out.push({ id: d.id, genre: 'question', parts, ...(d.condition ? { quand: d.condition.quand } : {}) });
  }
  const position: PartEcran[] = [];
  const gps = garder('gps', ['gps_lat', 'gps_lng']);
  if (gps.length > 0) position.push({ section: 'gps', champs: gps });
  const lieu = garder('contact', ['ville', 'adresse']);
  if (lieu.length > 0) position.push({ section: 'contact', champs: lieu });
  if (position.length > 0) out.push({ id: 'agri_position', genre: 'question', parts: position });
  const photos = PHOTOS_AGRICOLES.filter((s) => servies.has(s) && isPhotoSection(s)).map((section) => ({ section, champs: [] }));
  if (photos.length > 0) out.push({ id: 'agri_photos', genre: 'question', parts: photos });
  const email = garder('contact', ['email']);
  out.push({ id: 'recap', genre: 'recap', parts: email.length > 0 ? [{ section: 'contact', champs: email }] : [] });
  return out;
}

/**
 * État qui pilote les écrans conditionnels : un jeton « colonne=valeur » par colonne de
 * CLES_ETAT_AGRICOLE ('' = pas encore répondu). `valeur` lit la réponse courante (cartes de la
 * page, sinon pré-remplissage) — à joindre aux équipements cochés (ecranVisible).
 */
export function etatAgricole(valeur: (cle: string) => unknown): string[] {
  return CLES_ETAT_AGRICOLE.map((cle) => {
    const v = valeur(cle);
    return `${cle}=${typeof v === 'string' ? v : ''}`;
  });
}

/** 1 CV (cheval-vapeur métrique) = 0,7355 kW : la colonne `pompe_actuelle_kw` reste en kW (T1B-4). */
export const CV_EN_KW = 0.7355;

/**
 * Puissance de la plaque tapée en kW ou en CV → ce qui part au serveur, TOUJOURS en kW (chaîne, 2 décimales
 * au plus, la colonne en a 2). Rien de lisible → '' (rien n'est envoyé). Même lecture que la page : espaces,
 * virgule décimale et chiffres arabes acceptés, jamais refusés ni corrigés à l'écran.
 */
export function puissanceEnKw(saisie: unknown, unite: 'kw' | 'cv'): string {
  const n = lireMontant(saisie);
  if (n == null) return '';
  return String(unite === 'cv' ? Math.round(n * CV_EN_KW * 100) / 100 : n);
}
