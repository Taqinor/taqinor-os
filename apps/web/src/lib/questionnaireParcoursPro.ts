/**
 * L5 questionnaire (08/12/2026, lane W2-PRO) — parcours du lead COMMERCIAL / INDUSTRIEL :
 * une question (ou un petit groupe de ≤ 3 saisies liées) par écran, dans la même coque
 * que le particulier (lib/questionnaireParcours.ts). Logique PURE (aucun DOM) : la page
 * calcule la liste côté serveur, le script client (scripts/questionnaire/pro.ts) relit
 * les conditions dans le DOM.
 *
 * Contenu inchangé (décisions du fondateur des 03/10 et 26-27/10/2026) : mêmes questions,
 * même ordre d'importance, mêmes valeurs fermées, mêmes colonnes, même corps POST ; rien
 * de « Q21 » (budget, délai, décideur, concurrents). Seuls le découpage en écrans et
 * l'ordre des questions facultatives (CQSTW8, regroupées à la FIN) changent.
 *
 * Écran conditionnel : `si` = un jeton de condition (`tension:mt`, `cat:hotel`…), calculé
 * par `conditionsPro` à partir des réponses (pré-remplissage côté serveur, DOM côté client).
 * Écran facultatif : `facultatif` = nom du groupe ; « Passer » saute tout le groupe.
 */
import {
  type QuestionnaireSectionId,
  REPONSES_CATEGORIE_HEURES,
  REPONSES_CATEGORIE_QUESTIONS,
  RELEVE_CONSO_MAX_MOIS,
} from './questionnaire';
import { type EcranParcours, ecranRecap, ecranRepondu, ecranVisible, partsServies } from './questionnaireParcours';

interface DefPart {
  section: QuestionnaireSectionId;
  champs: readonly string[];
  /** Colonnes envoyées EN PLUS (le parent qui conditionne la réponse), jamais comptées comme réponse. */
  avec?: readonly string[];
}
export interface DefEcranPro {
  id: string;
  parts: readonly DefPart[];
  si?: string;
  facultatif?: string;
}

/** Sections qui signent un lead commercial / industriel (contrat `segment_pro.sections_pro`). */
export const SECTIONS_PRO: readonly QuestionnaireSectionId[] = ['reseau', 'activite', 'site', 'societe', 'photo_factures', 'photo_poste'];

/** `true` pour un lien pro : une section pro servie, aucune section de pompage (l'agricole prime). */
export function estParcoursPro(sections: readonly QuestionnaireSectionId[]): boolean {
  return !sections.includes('pompage') && sections.some((s) => SECTIONS_PRO.includes(s));
}

/** Préfixe des écrans « question propre à la catégorie » : `cat.<categorie>.<cle>`. */
export const ECRAN_CATEGORIE = 'cat.';
export const idEcranCategorie = (cat: string, cle: string) => `${ECRAN_CATEGORIE}${cat}.${cle}`;
export function lireIdCategorie(id: string): { cat: string; cle: string } | null {
  if (!id.startsWith(ECRAN_CATEGORIE)) return null;
  const [cat, cle] = id.slice(ECRAN_CATEGORIE.length).split('.');
  return cat && cle ? { cat, cle } : null;
}

/**
 * Condition PROPRE à une question de catégorie (en plus de la catégorie choisie) : les heures
 * de l'activité suivent `REPONSES_CATEGORIE_HEURES[cat][].si` (CQSTW6) ; les heures de la
 * piscine d'un hôtel ne se posent qu'à un hôtel qui a une piscine (choix de la lane, 08/12).
 */
export const SI_QUESTION_CATEGORIE: Readonly<Record<string, Readonly<Record<string, string | boolean>>>> = {
  'hotel.heures_piscine': { piscine: true },
};
function siQuestion(cat: string, cle: string): Readonly<Record<string, string | boolean>> | undefined {
  return SI_QUESTION_CATEGORIE[`${cat}.${cle}`] ?? (REPONSES_CATEGORIE_HEURES[cat] ?? []).find((q) => q.key === cle)?.si;
}
/** Une clé posée sur l'écran d'une autre (« du … au … » : un seul écran, deux saisies). */
export const AVEC_ECRAN_CATEGORIE: Readonly<Record<string, string>> = { 'ecole.fermeture_au': 'fermeture_du' };
/** Clés saisies sur l'écran `cat.<cat>.<cle>` : la sienne, puis celles qui la suivent. */
export function clesEcranCategorie(cat: string, cle: string): string[] {
  return [cle, ...Object.entries(AVEC_ECRAN_CATEGORIE).filter(([k, v]) => v === cle && k.startsWith(`${cat}.`)).map(([k]) => k.slice(cat.length + 1))];
}
/** Clés posées pour une catégorie, dans l'ordre : questions propres puis heures de l'activité. */
export function clesCategorie(cat: string): string[] {
  return [...(REPONSES_CATEGORIE_QUESTIONS[cat] ?? []).map((q) => q.key), ...(REPONSES_CATEGORIE_HEURES[cat] ?? []).map((q) => q.key)];
}

const RESEAU = 'reseau' as const;
const ACTIVITE = 'activite' as const;

/** Écrans de catégorie : un par question propre, conditionnés par la catégorie (et `siQuestion`). */
function ecransCategorie(): DefEcranPro[] {
  const out: DefEcranPro[] = [];
  for (const cat of Object.keys(REPONSES_CATEGORIE_QUESTIONS)) {
    for (const cle of clesCategorie(cat)) {
      if (AVEC_ECRAN_CATEGORIE[`${cat}.${cle}`]) continue;
      out.push({
        id: idEcranCategorie(cat, cle),
        si: siQuestion(cat, cle) ? `cat:${cat}:${cle}` : `cat:${cat}`,
        parts: [{ section: ACTIVITE, champs: ['reponses_categorie'], avec: ['categorie_commerciale'] }],
      });
    }
  }
  return out;
}

/**
 * Parcours PRO, dans l'ordre. Ordre d'importance gardé : la consommation mois par mois
 * d'abord (question PRINCIPALE, fondateur 26/10/2026), le mois unique en repli, puis la
 * facture ; l'activité ; le site ; la position ; les photos ; la société ; puis les questions
 * facultatives (« Pour affiner », CQSTW8) ; l'e-mail au récapitulatif.
 */
export const ECRANS_PRO: readonly DefEcranPro[] = [
  { id: 'releve', parts: [{ section: RESEAU, champs: ['releve_conso'], avec: ['tension_raccordement'] }] },
  { id: 'facture_pro', parts: [{ section: RESEAU, champs: ['facture_hiver'] }] },
  { id: 'conso_un_mois', si: 'releve:vide', parts: [{ section: RESEAU, champs: ['conso_mensuelle_kwh'] }] },
  { id: 'tension', parts: [{ section: RESEAU, champs: ['tension_raccordement'] }] },
  // Registres MT : seulement en moyenne tension ET quand des mois portent déjà des kWh.
  { id: 'releve_mt', si: 'releve:mt', parts: [{ section: RESEAU, champs: ['releve_conso'], avec: ['tension_raccordement'] }] },
  { id: 'contrat', parts: [{ section: RESEAU, champs: ['contrat_electricite'] }] },
  { id: 'option_bt', si: 'contrat:force_motrice', parts: [{ section: RESEAU, champs: ['option_tarifaire_bt'], avec: ['contrat_electricite'] }] },
  { id: 'phase', parts: [{ section: RESEAU, champs: ['raccordement'] }] },
  { id: 'kva', parts: [{ section: RESEAU, champs: ['compteur_puissance_kva'] }] },
  { id: 'categorie', parts: [{ section: ACTIVITE, champs: ['categorie_commerciale'] }] },
  ...ecransCategorie(),
  { id: 'secteur', parts: [{ section: ACTIVITE, champs: ['secteur_industriel'] }] },
  { id: 'export_ue', parts: [{ section: ACTIVITE, champs: ['export_ue_declare'] }] },
  { id: 'equipes', parts: [{ section: ACTIVITE, champs: ['regime_equipes'] }] },
  { id: 'jours', parts: [{ section: ACTIVITE, champs: ['jours_ouverture'] }] },
  { id: 'heures', parts: [{ section: ACTIVITE, champs: ['heure_debut', 'heure_fin'] }] },
  // `fermeture_aucune` n'est pas une colonne : « Nous ne fermons jamais » voyage dans le brut (liste vide).
  { id: 'fermeture', parts: [{ section: ACTIVITE, champs: ['fermeture_mois'], avec: ['fermeture_aucune'] }] },
  { id: 'hors_horaires', parts: [{ section: ACTIVITE, champs: ['equipements_hors_horaires'] }] },
  { id: 'surface', parts: [{ section: 'site', champs: ['type_surface'] }] },
  { id: 'toiture_pro', si: 'site:toit', parts: [{ section: 'site', champs: ['type_toiture'] }] },
  { id: 'surface_m2', parts: [{ section: 'site', champs: ['surface_toiture_m2'] }] },
  { id: 'pente', si: 'site:toit', parts: [{ section: 'site', champs: ['inclinaison_deg'] }] },
  { id: 'orientation', si: 'site:toit', parts: [{ section: 'site', champs: ['orientation'] }] },
  {
    id: 'position',
    parts: [
      { section: 'gps', champs: ['gps_lat', 'gps_lng'] },
      { section: 'contact', champs: ['ville', 'adresse'] },
    ],
  },
  { id: 'photos_pro', parts: [{ section: 'photo_factures', champs: [] }, { section: 'photo_poste', champs: [] }] },
  { id: 'societe', parts: [{ section: 'societe', champs: ['societe', 'adresse_siege', 'fonction_contact'] }] },
  { id: 'identifiants', parts: [{ section: 'societe', champs: ['ice', 'rc', 'if_fiscal'] }] },
  { id: 'tva', parts: [{ section: 'societe', champs: ['tva_recuperable'] }] },
  { id: 'contact2', facultatif: 'contact2', parts: [{ section: 'societe', champs: ['contact_secondaire_nom', 'contact_secondaire_fonction'] }] },
  { id: 'contact2_coord', facultatif: 'contact2', si: 'contact2:nom', parts: [{ section: 'societe', champs: ['contact_secondaire_telephone', 'contact_secondaire_email'] }] },
  // CQSTW8 — « Pour affiner (facultatif) » : groupe électrogène, PV existant, cos φ, à la fin.
  { id: 'groupe', facultatif: 'affiner', parts: [{ section: ACTIVITE, champs: ['groupe_electrogene'] }] },
  { id: 'groupe_detail', facultatif: 'affiner', si: 'groupe:oui', parts: [{ section: ACTIVITE, champs: ['groupe_kva', 'groupe_litres_mois', 'groupe_depense_mad_mois'], avec: ['groupe_electrogene'] }] },
  { id: 'pv_existant', facultatif: 'affiner', parts: [{ section: ACTIVITE, champs: ['pv_existant_kwc'] }] },
  { id: 'cos_phi', facultatif: 'affiner', parts: [{ section: RESEAU, champs: ['cos_phi'] }] },
];

const ACCUEIL: EcranParcours = { id: 'accueil', genre: 'accueil', parts: [] };

/**
 * Écrans du lien pro : l'accueil, chaque écran dont une colonne est SERVIE
 * (`champDemande`), puis le récapitulatif (l'e-mail si le serveur le demande).
 */
export function ecransPro(
  sections: readonly QuestionnaireSectionId[],
  champs: Partial<Record<QuestionnaireSectionId, string[]>>,
): EcranParcours[] {
  const servies = new Set(sections);
  const out: EcranParcours[] = [ACCUEIL];
  for (const def of ECRANS_PRO) {
    const parts = partsServies(def.parts, servies, champs);
    if (parts.length === 0) continue;
    out.push({ id: def.id, genre: 'question', parts, ...(def.si ? { si: def.si } : {}), ...(def.facultatif ? { facultatif: def.facultatif } : {}) });
  }
  out.push(ecranRecap(servies, champs));
  return out;
}

// ── Conditions (jetons) ─────────────────────────────────────────────────

/** Réponses qui décident des écrans conditionnels (lues dans le pré-remplissage ou le DOM). */
export interface ValeursPro {
  tension?: string;
  contrat?: string;
  categorie?: string;
  /** Réponses propres à la catégorie : booléens du serveur ou « oui » / « non » des cartes. */
  reponsesCategorie?: Record<string, unknown>;
  groupe?: string;
  typeSurface?: string;
  /** Au moins un mois du relevé porte des kWh. */
  releveRempli?: boolean;
  /** Un nom de second contact est donné. */
  contact2Nom?: boolean;
}

const vaut = (v: unknown, attendu: string | boolean): boolean =>
  attendu === true ? v === true || v === 'oui' : attendu === false ? v === false || v === 'non' : v === attendu;

/** Jetons de condition vrais pour ces réponses (`ecranVisible` lit `coches.has(e.si)`). */
export function conditionsPro(v: ValeursPro): Set<string> {
  const s = new Set<string>();
  if (v.tension === 'mt') s.add('tension:mt');
  if (v.contrat === 'bt_force_motrice') s.add('contrat:force_motrice');
  if (!v.releveRempli) s.add('releve:vide');
  if (v.tension === 'mt' && v.releveRempli) s.add('releve:mt');
  if (v.groupe === 'oui') s.add('groupe:oui');
  // Ombrière ou terrain : ni couverture, ni pente, ni orientation de toit. Inconnu = un toit.
  if (!['ombriere', 'terrain'].includes(v.typeSurface ?? '')) s.add('site:toit');
  if (v.contact2Nom) s.add('contact2:nom');
  const cat = v.categorie;
  if (cat && REPONSES_CATEGORIE_QUESTIONS[cat]) {
    s.add(`cat:${cat}`);
    const rc = v.reponsesCategorie ?? {};
    for (const cle of clesCategorie(cat)) {
      const si = siQuestion(cat, cle);
      if (si && Object.entries(si).every(([k, attendu]) => vaut(rc[k], attendu))) s.add(`cat:${cat}:${cle}`);
    }
  }
  return s;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/** Réponses propres à la catégorie déjà connues (objet, jamais un tableau). */
export function reponsesCategoriePrefill(prefill: Record<string, unknown>): Record<string, unknown> {
  const rc = prefill.reponses_categorie;
  return rc && typeof rc === 'object' && !Array.isArray(rc) ? (rc as Record<string, unknown>) : {};
}

/** Mois du relevé déjà connus : `[{ mois, kwh, … }]` (au plus 12). */
export function relevePrefill(prefill: Record<string, unknown>): Array<Record<string, unknown>> {
  const r = prefill.releve_conso as { mois?: unknown } | null | undefined;
  return r && typeof r === 'object' && Array.isArray(r.mois) ? (r.mois as Array<Record<string, unknown>>).slice(0, RELEVE_CONSO_MAX_MOIS) : [];
}

/** Conditions lues dans le pré-remplissage (premier rendu, « n sur N », reprise). */
export function conditionsProPrefill(prefill: Record<string, unknown>): Set<string> {
  return conditionsPro({
    tension: str(prefill.tension_raccordement),
    contrat: str(prefill.contrat_electricite),
    categorie: str(prefill.categorie_commerciale),
    reponsesCategorie: reponsesCategoriePrefill(prefill),
    groupe: str(prefill.groupe_electrogene),
    typeSurface: str(prefill.type_surface),
    releveRempli: relevePrefill(prefill).some((l) => str(l.kwh) !== ''),
    contact2Nom: str(prefill.contact_secondaire_nom) !== '',
  });
}

// ── Reprise et « Passer » ───────────────────────────────────────────────

/** Écran répondu : une question de catégorie l'est quand SA clé est connue ; sinon la règle commune. */
export function ecranReponduPro(
  e: EcranParcours,
  prefill: Record<string, unknown>,
  repondu: Partial<Record<QuestionnaireSectionId, boolean>>,
): boolean {
  const c = lireIdCategorie(e.id);
  if (c) {
    const v = reponsesCategoriePrefill(prefill)[c.cle];
    return v !== undefined && v !== null && v !== '';
  }
  return ecranRepondu(e, prefill, repondu);
}

/**
 * Écran d'ouverture du lien pro : le premier écran de question VISIBLE encore sans réponse.
 * Rien de répondu → l'accueil ; tout répondu → le récapitulatif. Un écran facultatif n'arrête
 * pas la reprise (le client l'a peut-être passé).
 */
export function indexReprisePro(
  ecrans: readonly EcranParcours[],
  prefill: Record<string, unknown>,
  repondu: Partial<Record<QuestionnaireSectionId, boolean>>,
  conditions: ReadonlySet<string>,
): number {
  const questions = ecrans.map((e, k) => ({ e, k })).filter(({ e }) => e.genre === 'question' && ecranVisible(e, conditions));
  if (questions.length === 0) return 0;
  const faits = questions.map(({ e }) => ecranReponduPro(e, prefill, repondu));
  if (!faits.some(Boolean)) return 0;
  const premier = questions.find(({ e }, i) => !faits[i] && !e.facultatif);
  if (premier) return premier.k;
  const recap = ecrans.findIndex((e) => e.genre === 'recap');
  return recap >= 0 ? recap : questions[questions.length - 1].k;
}

/** « Passer » : le premier écran visible après le groupe facultatif de l'écran `i` (-1 = fin). */
export function indexApresFacultatifs(
  ecrans: readonly EcranParcours[],
  i: number,
  conditions: ReadonlySet<string>,
  interne = false,
): number {
  const groupe = ecrans[i]?.facultatif;
  for (let k = i + 1; k < ecrans.length; k++) {
    if (groupe && ecrans[k].facultatif === groupe) continue;
    if (ecranVisible(ecrans[k], conditions, interne)) return k;
  }
  return -1;
}

// ── Relevé mois par mois ────────────────────────────────────────────────

const aaaamm = (annee: number, mois0: number) => `${annee}-${String(mois0 + 1).padStart(2, '0')}`;

/**
 * Les mois proposés au relevé (« AAAA-MM », du plus récent au plus ancien, 12 au plus) :
 * les mois déjà connus du lead, complétés par les mois écoulés en partant du mois
 * précédant `maintenant` (la dernière facture reçue).
 */
export function moisReleve(maintenant: Date, connus: readonly string[] = []): string[] {
  const valides = [...new Set(connus.filter((m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)))].slice(0, RELEVE_CONSO_MAX_MOIS);
  const set = new Set(valides);
  let annee = maintenant.getFullYear();
  let mois0 = maintenant.getMonth();
  while (set.size < RELEVE_CONSO_MAX_MOIS) {
    mois0 -= 1;
    if (mois0 < 0) { mois0 = 11; annee -= 1; }
    set.add(aaaamm(annee, mois0));
  }
  return [...set].sort().reverse();
}

/** Lignes visibles au départ : 3, ou jusqu'au dernier mois déjà renseigné. */
export function lignesReleveVisibles(mois: readonly string[], connus: readonly string[]): number {
  const dernier = mois.reduce((max, m, i) => (connus.includes(m) ? i : max), -1);
  return Math.min(RELEVE_CONSO_MAX_MOIS, Math.max(3, dernier + 1));
}
