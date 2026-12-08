/**
 * L5 questionnaire (08/12/2026, lane W2-PRO ; raccourci au tour 1, relecteur C) — parcours du
 * lead COMMERCIAL / INDUSTRIEL dans la même coque que le particulier
 * (lib/questionnaireParcours.ts). Logique PURE (aucun DOM) : la page calcule la liste côté
 * serveur, le script client (scripts/questionnaire/pro.ts) relit les conditions dans le DOM.
 *
 * Tour 1 (relecteur C : 33 écrans pour un hôtel) — environ 13 écrans : le montant de la facture
 * d'abord (comme le particulier, jamais en moyenne tension), les kWh (un mois suffit, l'année
 * derrière un bouton), le contrat qui porte la tension, les kVA avec les phases, l'activité et
 * ses questions sur deux écrans au plus, les questions d'usine pour une usine seulement, des
 * écrans qui regroupent deux questions liées, puis UN dernier écran facultatif « pour gagner du
 * temps à la visite » qui ne compte pas dans « n sur N ». RIEN n'est retiré du contrat : chaque
 * colonne servie reste posée par un écran (`ECRANS_PRO`, épinglé par un test de parité) ; seuls
 * l'ordre, le regroupement et les conditions changent. Rien de « Q21 ».
 *
 * Raccourci du 08/12 soir (fondateur) — au plus 10 écrans pour un commerce ou un hôtel (un de plus
 * si le toit est incliné) : la consommation (montant, kWh, relevé) sur un écran, l'usine sur un écran, les
 * horaires (jours, heures, fermeture, hors horaires) sur un écran, la pose et la surface sur un
 * écran ; les heures d'un restaurant ne sont plus redemandées (`HEURES_PROPRES_CATEGORIE`).
 *
 * Écran conditionnel : `si` = un jeton de condition (`tension:pas_mt`, `cat:hotel`…), calculé par
 * `conditionsPro` (pré-remplissage côté serveur, DOM côté client). Dans un écran qui regroupe
 * plusieurs questions, une question conditionnelle porte le même jeton (`data-pro-si`, pro.ts).
 */
import {
  type QuestionnaireSectionId,
  REPONSES_CATEGORIE_HEURES,
  REPONSES_CATEGORIE_QUESTIONS,
  RELEVE_CONSO_MAX_MOIS,
  champDemande,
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
  /** Question d'usine : posée à un lead industriel (activité commerciale non servie), sinon
   *  seulement pour « Autre activité » — jamais à un hôtel ni à un commerce. */
  industrie?: boolean;
}

/** Sections qui signent un lead commercial / industriel (contrat `segment_pro.sections_pro`). */
export const SECTIONS_PRO: readonly QuestionnaireSectionId[] = ['reseau', 'activite', 'site', 'societe', 'photo_factures', 'photo_poste'];

/** `true` pour un lien pro : une section pro servie, aucune section de pompage (l'agricole prime). */
export function estParcoursPro(sections: readonly QuestionnaireSectionId[]): boolean {
  return !sections.includes('pompage') && sections.some((s) => SECTIONS_PRO.includes(s));
}

/** Préfixe des écrans « questions propres à la catégorie » : `cat.<categorie>.<première clé>`. */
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
export function siQuestion(cat: string, cle: string): Readonly<Record<string, string | boolean>> | undefined {
  return SI_QUESTION_CATEGORIE[`${cat}.${cle}`] ?? (REPONSES_CATEGORIE_HEURES[cat] ?? []).find((q) => q.key === cle)?.si;
}
/** Une clé saisie avec une autre (« du … au … » : deux saisies, une question). */
export const AVEC_ECRAN_CATEGORIE: Readonly<Record<string, string>> = { 'ecole.fermeture_au': 'fermeture_du' };
/** Clés posées pour une catégorie, dans l'ordre : questions propres puis heures de l'activité
 *  (le restaurant pose ses heures juste après son service, qui les décide). */
export function clesCategorie(cat: string): string[] {
  const cles = [...(REPONSES_CATEGORIE_QUESTIONS[cat] ?? []).map((q) => q.key), ...(REPONSES_CATEGORIE_HEURES[cat] ?? []).map((q) => q.key)];
  const ordre = ORDRE_CATEGORIE[cat];
  return ordre ? [...ordre.filter((c) => cles.includes(c)), ...cles.filter((c) => !ordre.includes(c))] : cles;
}
const ORDRE_CATEGORIE: Readonly<Record<string, readonly string[]>> = {
  restaurant: ['chambres_froides', 'horaires', 'heures', 'cuisson', 'ouvert_journee_ramadan'],
};
/** Au plus trois questions de l'activité par écran (relecteur C : les six de l'hôtel en 3 + 3). */
export const QUESTIONS_CATEGORIE_PAR_ECRAN = 3;

/** Écrans de catégorie : la liste des clés de chaque écran (au plus 3 questions, « du … au … » ensemble). */
export function groupesCategorie(cat: string): string[][] {
  const questions = clesCategorie(cat).filter((c) => !AVEC_ECRAN_CATEGORIE[`${cat}.${c}`]);
  const groupes: string[][] = [];
  for (let i = 0; i < questions.length; i += QUESTIONS_CATEGORIE_PAR_ECRAN) groupes.push(questions.slice(i, i + QUESTIONS_CATEGORIE_PAR_ECRAN));
  return groupes;
}
/** Clés saisies sur l'écran `cat.<cat>.<cle>` : celles de son groupe, avec les saisies jumelles. */
export function clesEcranCategorie(cat: string, cle: string): string[] {
  const groupe = groupesCategorie(cat).find((g) => g[0] === cle) ?? [cle];
  return groupe.flatMap((k) => [k, ...Object.entries(AVEC_ECRAN_CATEGORIE).filter(([j, v]) => v === k && j.startsWith(`${cat}.`)).map(([j]) => j.slice(cat.length + 1))]);
}

const RESEAU = 'reseau' as const;
const ACTIVITE = 'activite' as const;

/** Un écran par groupe de questions ; il n'apparaît que pour sa catégorie (et, si TOUTES ses
 *  questions ont la même condition propre, seulement quand elle est vraie). */
function ecransCategorie(): DefEcranPro[] {
  const out: DefEcranPro[] = [];
  for (const cat of Object.keys(REPONSES_CATEGORIE_QUESTIONS)) {
    for (const groupe of groupesCategorie(cat)) {
      const conditionnel = groupe.every((cle) => siQuestion(cat, cle));
      out.push({
        id: idEcranCategorie(cat, groupe[0]),
        si: conditionnel ? `cat:${cat}:${groupe[0]}` : `cat:${cat}`,
        parts: [{ section: ACTIVITE, champs: ['reponses_categorie'], avec: ['categorie_commerciale'] }],
      });
    }
  }
  return out;
}

/** Colonnes du DERNIER écran, facultatif (« pour gagner du temps à la visite ») — ni le devis
 *  ni le calcul n'en ont besoin (`identite_entreprise.requis_pour.devis = []`, champs
 *  informatifs, registres et cos φ par la photo de facture ou la visite). */
export const COLONNES_VISITE = {
  societe: ['ice', 'rc', 'if_fiscal', 'adresse_siege', 'contact_secondaire_nom', 'contact_secondaire_fonction', 'contact_secondaire_telephone', 'contact_secondaire_email'],
  activite: ['groupe_electrogene', 'groupe_kva', 'groupe_litres_mois', 'groupe_depense_mad_mois', 'pv_existant_kwc'],
  reseau: ['cos_phi', 'releve_conso'],
} as const;

/**
 * Parcours PRO, dans l'ordre (tour 1, puis raccourci du 08/12 soir). La consommation d'abord (le
 * montant comme le particulier, jamais en moyenne tension : le calcul ne lit `facture_hiver`
 * qu'hors MT ; les kWh d'un mois sur le même écran), le contrat (qui donne la tension), les kVA,
 * l'activité, l'usine, les horaires, la pose, la position, la société ; puis l'écran facultatif ;
 * l'e-mail au récapitulatif.
 */
export const ECRANS_PRO: readonly DefEcranPro[] = [
  // Raccourci du 08/12 soir (fondateur : « plus c'est court, plus le client est content ») — UN écran
  // « Votre consommation » : le montant et « 1 mois / 2 mois » (jamais en moyenne tension CONNUE à
  // l'ouverture : la page ne le rend pas, `montantPose`), dessous les kWh d'un mois « si vous
  // l'avez », l'année derrière « J'ai mes factures de l'année ». La tension voyage avec le relevé :
  // les registres MT n'en sont gardés qu'en moyenne tension. La photo de la facture sous le montant.
  {
    id: 'conso',
    parts: [
      { section: RESEAU, champs: ['facture_hiver', 'conso_mensuelle_kwh', 'releve_conso'], avec: ['tension_raccordement'] },
      { section: 'photo_factures', champs: [] },
    ],
  },
  // Le contrat porte la tension (déduite, envoyée) ; l'option tarifaire apparaît sous la force motrice.
  { id: 'contrat', parts: [{ section: RESEAU, champs: ['contrat_electricite', 'tension_raccordement', 'option_tarifaire_bt'] }] },
  // kVA + phases (basse tension seulement) ; la photo de la facture, puisque la phrase la promet.
  { id: 'kva', parts: [{ section: RESEAU, champs: ['compteur_puissance_kva', 'raccordement'] }, { section: 'photo_factures', champs: [] }] },
  { id: 'categorie', parts: [{ section: ACTIVITE, champs: ['categorie_commerciale'] }] },
  ...ecransCategorie(),
  // Une usine : production, export et équipes sur UN écran (trois blocs).
  { id: 'usine', industrie: true, parts: [{ section: ACTIVITE, champs: ['secteur_industriel', 'export_ue_declare', 'regime_equipes'] }] },
  // Vos horaires : jours, heures (sauf si l'activité vient de les poser : jeton `heures:horaires`),
  // fermeture annuelle, ce qui tourne hors horaires. `fermeture_aucune` n'est pas une colonne :
  // « Nous ne fermons jamais » voyage dans le brut (liste vide).
  {
    // Id `ouverture`, jamais « horaires » : c'est une clé du restaurant (son service) au récapitulatif.
    id: 'ouverture',
    parts: [{ section: ACTIVITE, champs: ['jours_ouverture', 'heure_debut', 'heure_fin', 'fermeture_mois', 'equipements_hors_horaires'], avec: ['fermeture_aucune'] }],
  },
  // Où poser les panneaux : toiture / ombrière / terrain, la couverture d'un toit, la surface.
  { id: 'pose', parts: [{ section: 'site', champs: ['type_surface', 'type_toiture', 'surface_toiture_m2'] }] },
  // Pente et orientation : seulement si les panneaux suivent le toit (lead_pro.json, entrees_ci).
  { id: 'pente', si: 'site:incline', parts: [{ section: 'site', champs: ['inclinaison_deg', 'orientation'] }] },
  {
    id: 'position',
    parts: [
      { section: 'gps', champs: ['gps_lat', 'gps_lng'] },
      { section: 'contact', champs: ['ville', 'adresse'] },
    ],
  },
  { id: 'societe', parts: [{ section: 'societe', champs: ['societe', 'fonction_contact', 'tva_recuperable'] }] },
  {
    id: 'visite',
    facultatif: 'visite',
    parts: [
      { section: 'societe', champs: COLONNES_VISITE.societe },
      { section: ACTIVITE, champs: COLONNES_VISITE.activite },
      { section: RESEAU, champs: COLONNES_VISITE.reseau, avec: ['tension_raccordement'] },
      { section: 'photo_poste', champs: [] },
    ],
  },
];

/** Écrans qui posent plusieurs questions : aucune avance seule tant que l'écran n'est pas
 *  complet, « Continuer » toujours là (aucune question n'est imposée). */
export function ecranMultiPro(id: string): boolean {
  if (['conso', 'contrat', 'kva', 'usine', 'ouverture', 'pose', 'pente', 'societe', 'visite'].includes(id)) return true;
  const c = lireIdCategorie(id);
  return !!c && clesEcranCategorie(c.cat, c.cle).length > 1;
}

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
  // Un lead commercial a l'activité commerciale : les questions d'usine ne s'y posent que
  // pour « Autre activité ». Un lead industriel n'a pas d'activité commerciale (serveur, CIQ412).
  const commercial = servies.has(ACTIVITE) && champDemande(champs, ACTIVITE, 'categorie_commerciale');
  const out: EcranParcours[] = [ACCUEIL];
  for (const def of ECRANS_PRO) {
    const parts = partsServies(def.parts, servies, champs);
    // Un écran fait de la seule photo (la facture en MT, les kVA non servis) n'est pas une question.
    if (parts.length === 0 || (parts.every((p) => (p.champs ?? []).length === 0) && def.id !== 'visite')) continue;
    const si = def.industrie ? (commercial ? 'categorie:autre' : undefined) : def.si;
    out.push({ id: def.id, genre: 'question', parts, ...(si ? { si } : {}), ...(def.facultatif ? { facultatif: def.facultatif } : {}) });
  }
  out.push(ecranRecap(servies, champs));
  return out;
}

// ── Conditions (jetons) ─────────────────────────────────────────────────

/** Réponses qui décident des écrans conditionnels (lues dans le pré-remplissage ou le DOM). */
export interface ValeursPro {
  /** Tension du site : déduite du contrat choisi, sinon celle déjà connue du lead. */
  tension?: string;
  contrat?: string;
  categorie?: string;
  /** Réponses propres à la catégorie : booléens du serveur ou « oui » / « non » des cartes. */
  reponsesCategorie?: Record<string, unknown>;
  groupe?: string;
  typeSurface?: string;
  typeToiture?: string;
  /** Au moins un mois du relevé porte des kWh. */
  releveRempli?: boolean;
  /** Tension connue à l'OUVERTURE du lien (avant toute réponse) : seule elle retire l'écran du
   *  montant (C-10, total stable). Absente : la tension courante. */
  tensionInitiale?: string;
}

/** Tension déduite d'un contrat d'électricité (la moyenne tension n'a qu'un Tarif Général). */
export function tensionDuContrat(contrat: string | undefined): string | undefined {
  if (!contrat) return undefined;
  if (contrat === 'mt_general') return 'mt';
  return contrat.startsWith('bt_') ? 'bt' : undefined;
}

/** Couvertures où les panneaux suivent le toit (ventes/domain/etude_ci.py `POSE_DU_TOIT_LEAD` :
 *  bac acier, tôle, fibrociment → pose bac acier ; tuiles → toiture inclinée) ; « autre » : la
 *  pente déclarée décide (CORC5). Jamais sur une terrasse béton (pose lestée). */
export const TOITURES_PENTE: readonly string[] = ['bac_acier', 'tole_metal', 'fibrociment', 'tuiles', 'autre'];

/**
 * Raccourci du 08/12 soir, point 5 — activité dont un écran pose déjà les heures d'OUVERTURE :
 * `catégorie → clé de sa plage`. L'écran des horaires ne les redemande pas ; la page envoie la plage
 * de l'activité dans `heure_debut` / `heure_fin` (pro.ts `heureDebut` / `heureFin`). Lu dans
 * `crm/devis_auto.py::_rythme_ci` et `moteur_ci/charge.py::_fusionner_categorie` : le moteur
 * AJOUTE la plage de l'activité aux heures saisies (deux plages identiques = une). Le restaurant
 * seulement : la cuisson de nuit d'une boulangerie et la garde d'une clinique s'ajoutent aux heures
 * d'ouverture (`CATEGORIES_PLAGES_ADDITIVES`), qui restent donc demandées.
 */
export const HEURES_PROPRES_CATEGORIE: Readonly<Record<string, string>> = { restaurant: 'heures' };

/** Le montant en DH est-il posé sur l'écran de la consommation ? Non quand la tension connue à
 *  l'ouverture du lien est la moyenne tension (le calcul ne lit `facture_hiver` qu'hors MT) :
 *  les kWh passent alors en premier. Décidé au rendu, stable pendant toute la visite (C-10). */
export function montantPose(prefill: Record<string, unknown>): boolean {
  return conditionsProPrefill(prefill).has('facture:posee');
}

const vaut = (v: unknown, attendu: string | boolean): boolean =>
  attendu === true ? v === true || v === 'oui' : attendu === false ? v === false || v === 'non' : v === attendu;

/** Jetons de condition vrais pour ces réponses (`ecranVisible` lit `coches.has(e.si)`). */
export function conditionsPro(v: ValeursPro): Set<string> {
  const s = new Set<string>();
  s.add(v.tension === 'mt' ? 'tension:mt' : 'tension:pas_mt');
  if ((v.tensionInitiale ?? v.tension) !== 'mt') s.add('facture:posee');
  if (v.contrat === 'bt_force_motrice') s.add('contrat:force_motrice');
  if (v.tension === 'mt' && v.releveRempli) s.add('releve:mt');
  if (v.groupe === 'oui') s.add('groupe:oui');
  // Ombrière ou terrain : ni couverture, ni pente, ni orientation de toit. Inconnu = un toit.
  const toit = !['ombriere', 'terrain'].includes(v.typeSurface ?? '');
  if (toit) s.add('site:toit');
  if (toit && TOITURES_PENTE.includes(v.typeToiture ?? '')) s.add('site:incline');
  const cat = v.categorie;
  // Les heures de l'écran des horaires, sauf si l'activité vient de poser SES heures d'ouverture.
  if (!HEURES_PROPRES_CATEGORIE[cat ?? '']) s.add('heures:horaires');
  if (cat) s.add(`categorie:${cat}`);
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
  const contrat = str(prefill.contrat_electricite);
  return conditionsPro({
    tension: tensionDuContrat(contrat) ?? str(prefill.tension_raccordement),
    contrat,
    categorie: str(prefill.categorie_commerciale),
    reponsesCategorie: reponsesCategoriePrefill(prefill),
    groupe: str(prefill.groupe_electrogene),
    typeSurface: str(prefill.type_surface),
    typeToiture: str(prefill.type_toiture),
    releveRempli: relevePrefill(prefill).some((l) => str(l.kwh) !== ''),
  });
}

// ── Reprise ─────────────────────────────────────────────────────────────

const connu = (v: unknown) => v !== undefined && v !== null && v !== '';

/**
 * Écran répondu (reprise). Questions de catégorie : une de SES clés est connue. Contrat : le
 * contrat est connu (la tension seule, souvent connue de l'appel, ne le répond pas). kVA : la
 * photo de la facture, aussi offerte sur l'écran du montant, ne répond pas aux kVA.
 */
export function ecranReponduPro(
  e: EcranParcours,
  prefill: Record<string, unknown>,
  repondu: Partial<Record<QuestionnaireSectionId, boolean>>,
): boolean {
  const c = lireIdCategorie(e.id);
  if (c) {
    const rc = reponsesCategoriePrefill(prefill);
    return clesEcranCategorie(c.cat, c.cle).some((cle) => connu(rc[cle]));
  }
  if (e.id === 'contrat') return connu(prefill.contrat_electricite) || connu(prefill.option_tarifaire_bt);
  if (e.id === 'kva') return ecranRepondu({ ...e, parts: e.parts.filter((p) => p.section !== 'photo_factures') }, prefill, repondu);
  return ecranRepondu(e, prefill, repondu);
}

/**
 * Écran d'ouverture du lien pro : l'accueil tant que le client n'a rien répondu par ce lien
 * (C-1) ; sinon le premier écran de question VISIBLE encore sans réponse ; tout répondu → le
 * récapitulatif. L'écran facultatif n'arrête pas la reprise.
 */
export function indexReprisePro(
  ecrans: readonly EcranParcours[],
  prefill: Record<string, unknown>,
  repondu: Partial<Record<QuestionnaireSectionId, boolean>>,
  conditions: ReadonlySet<string>,
): number {
  const questions = ecrans.map((e, k) => ({ e, k })).filter(({ e }) => e.genre === 'question' && ecranVisible(e, conditions));
  if (questions.length === 0) return 0;
  // C-1 — l'accueil à la première visite : ce que le conseiller sait déjà (pré-remplissage) ne
  // saute pas l'accueil ; seule une réponse déjà donnée PAR CE LIEN (`repondu`) le fait.
  if (!Object.values(repondu).some(Boolean)) return 0;
  const premier = questions.find(({ e }) => !e.facultatif && !ecranReponduPro(e, prefill, repondu));
  if (premier) return premier.k;
  const recap = ecrans.findIndex((e) => e.genre === 'recap');
  return recap >= 0 ? recap : questions[questions.length - 1].k;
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

/**
 * C-13 — registres de la facture moyenne tension (pointe + pleines + creuses) qui ne font pas le
 * total du mois : `{ somme, total }` pour une note douce (rien n'est bloqué ni corrigé). Rien tant
 * que les trois registres et le total ne sont pas tapés ; un écart d'1 % au plus est un arrondi.
 */
export function ecartRegistres(kwh: number | null | undefined, registres: ReadonlyArray<number | null | undefined>): { somme: number; total: number } | null {
  if (kwh == null || !Number.isFinite(kwh) || kwh <= 0) return null;
  const nombres = registres.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  if (nombres.length < 3) return null;
  const somme = nombres.reduce((t, x) => t + x, 0);
  return Math.abs(somme - kwh) > Math.max(1, kwh * 0.01) ? { somme, total: kwh } : null;
}

/** Lignes visibles au départ : 3, ou jusqu'au dernier mois déjà renseigné. */
export function lignesReleveVisibles(mois: readonly string[], connus: readonly string[]): number {
  const dernier = mois.reduce((max, m, i) => (connus.includes(m) ? i : max), -1);
  return Math.min(RELEVE_CONSO_MAX_MOIS, Math.max(3, dernier + 1));
}
