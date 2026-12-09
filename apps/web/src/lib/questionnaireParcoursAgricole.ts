/**
 * L5 questionnaire (08/12/2026, lane W2-AGRI ; raccourci le 08/12 au soir, décision de Reda : « plus c'est
 * court, plus le client est content, tant qu'on recueille ce qu'il faut ») — le PARCOURS AGRICOLE (lead de
 * pompage) : HUIT écrans de pompage au plus, les questions voisines regroupées sur un même écran.
 * Logique PURE (aucun DOM) : la page la calcule côté serveur, le script client la relit.
 *
 * Ordre : comment il pompe aujourd'hui (l'embranchement, en premier), sa pompe et ce qu'elle coûte, son projet
 * (pompe neuve ou gardée, et alors sa plaque), son eau (source, compteur, besoin), les profondeurs (et le débit
 * du forage, facultatif), sa culture, ses mois d'irrigation ; puis la position du terrain, les photos, le
 * récapitulatif.
 *
 * Toutes les colonnes de la section `pompage` restent celles du contrat (colonnes_ecrites), chacune posée sur
 * UN écran ; chaque écran n'envoie QUE ses colonnes, plus la condition dont buildSectionReponses a besoin pour
 * les garder (`avec` : l'alimentation actuelle). Dans un écran regroupé, une question qui n'a de sens que pour
 * certaines réponses vit dans un BLOC (`blocs` : la plaque pour une pompe gardée, tension et phases pour une
 * pompe électrique gardée, compteur / profondeur totale / débit « du forage » pour un forage ou un puits) :
 * la page le replie (`data-si`) et `champsPosesAgricoles` retire sa colonne de l'envoi tant qu'il est replié.
 * Les écrans de la pompe actuelle disparaissent quand l'alimentation vaut « aucune » (CQSTW9) ; les dépenses
 * suivent l'alimentation déclarée. Aucune valeur par défaut n'est jamais posée pour une colonne de pompage.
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
const SOURCE = 'source_eau';
/** Colonnes dont la réponse COURANTE pilote la visibilité des écrans (jetons « colonne=valeur »). */
export const CLES_ETAT_AGRICOLE = [ALIM, MODE, SOURCE] as const;

/** Réponses qui gardent une question : `{ colonne: [valeurs] }` ('' = pas encore répondu). */
export type Quand = Readonly<Record<string, readonly string[]>>;
/** Une pompe existe (ou on ne sait pas encore) : tout sauf « aucune ». */
const AVEC_POMPE = ['', 'diesel', 'butane', 'electrique'] as const;
type Condition = { quand: Quand; avec: readonly string[] };
const ACTUELLE: Condition = { quand: { [ALIM]: AVEC_POMPE }, avec: [ALIM] };
const ELECTRIQUE: Condition = { quand: { [ALIM]: ['electrique'] }, avec: [ALIM] };
// Carburant : posé pour le butane et le gasoil (ou une alimentation pas encore connue, comme avant).
const CARBURANT: Condition = { quand: { [ALIM]: ['', 'butane', 'diesel'] }, avec: [ALIM] };

/** Blocs DANS un écran (attribut `data-si` de la page, une colonne par bloc ; deux conditions = deux blocs emboîtés). */
export const BLOC_BUTANE: Quand = { [ALIM]: ['', 'butane'] };
/** Fondateur 09/12/2026 — le prix du litre et la dépense par mois ne se demandent qu'au GASOIL : la bouteille de
 *  butane a un prix réglementé, le même partout (le serveur le pose), ses bouteilles par jour suffisent. */
export const BLOC_GASOIL: Quand = { [ALIM]: ['', 'diesel'] };
/** La plaque n'a de sens que pour « je garde ma pompe » (jamais neuve ni « je ne sais pas »). */
export const BLOC_PLAQUE: Quand = { [MODE]: ['existante'] };
/** T1B-4 — tension et phases n'existent que sur la plaque d'une pompe ÉLECTRIQUE (jamais un moteur diesel). */
export const BLOC_ELECTRIQUE: Quand = { [ALIM]: ['electrique'] };
/** T1B-3 — compteur, profondeur totale et débit « du forage » : un forage ou un puits seulement (jamais un
 *  bassin ni une rivière) ; source pas encore connue = proposés, comme les écrans de la pompe. */
export const BLOC_POINT_EAU: Quand = { [SOURCE]: ['', 'forage', 'puits'] };
const PLAQUE_ELECTRIQUE: Quand = { ...BLOC_PLAQUE, ...BLOC_ELECTRIQUE };

/** Attribut `data-si` d'un bloc d'UNE colonne : « colonne:valeur1,valeur2 » (relu par ParcoursAgricole.astro). */
export function attrSi(q: Quand): string {
  const entrees = Object.entries(q);
  if (entrees.length !== 1) throw new Error('data-si : une colonne par bloc (emboîter deux blocs pour deux conditions)');
  const [[colonne, valeurs]] = entrees;
  return `${colonne}:${valeurs.join(',')}`;
}

/** Condition d'une colonne du registre CQST (drapeaux `electrique` / `actuelle`). */
function conditionRegistre(cle: string): Condition | undefined {
  const c = CHAMPS_POMPAGE_CQST.find((x) => x.cle === cle);
  if (!c) return undefined;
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
  /** Colonnes posées dans un bloc replié selon les réponses (toutes les conditions doivent tenir). */
  blocs?: Readonly<Record<string, Quand>>;
}

const def = (id: string, champs: readonly string[], extra: Partial<DefEcranAgricole> = {}): DefEcranAgricole => ({
  id, champs, condition: extra.condition ?? conditionRegistre(champs[0]),
  ...(extra.photo ? { photo: extra.photo } : {}), ...(extra.blocs ? { blocs: extra.blocs } : {}),
});

/** Écrans de la section `pompage`, dans l'ordre (chaque colonne du contrat exactement une fois). */
export const ECRANS_AGRICOLES: readonly DefEcranAgricole[] = [
  // L'embranchement d'abord : comment il pompe aujourd'hui décide de la suite.
  def('agri_alim', [ALIM]),
  // Sa pompe : heures par jour et ce qu'elle sort par heure (UNE question de débit ici, jamais celle du forage).
  def('agri_heures', ['pompage_heures_jour', 'pompe_actuelle_debit_m3h']),
  // T1B-6 — UN seul écran de coût du carburant : le butane y ajoute ses bouteilles par jour.
  def('agri_carburant', ['butane_bouteilles_jour', 'carburant_prix_unitaire_mad', 'depense_carburant_mad_mois'], {
    condition: CARBURANT,
    blocs: { butane_bouteilles_jour: BLOC_BUTANE, carburant_prix_unitaire_mad: BLOC_GASOIL, depense_carburant_mad_mois: BLOC_GASOIL },
  }),
  def('agri_electricite', ['depense_electricite_pompe_mad_mois']),
  // Son projet : pompe neuve ou gardée — et dessous, pour une pompe gardée, sa plaque.
  def('agri_mode', [MODE, 'pompe_actuelle_kw', 'pompe_actuelle_tension_v', 'pompe_actuelle_phases'], {
    photo: 'photo_pompe',
    blocs: { pompe_actuelle_kw: BLOC_PLAQUE, pompe_actuelle_tension_v: PLAQUE_ELECTRIQUE, pompe_actuelle_phases: PLAQUE_ELECTRIQUE },
  }),
  // Son eau : d'où elle vient (et son compteur, pour un forage ou un puits), combien il en faut.
  def('agri_source', [SOURCE, 'compteur_eau', 'besoin_eau_m3j'], { blocs: { compteur_eau: BLOC_POINT_EAU } }),
  // Les profondeurs sur un écran ; le débit du forage en petite ligne facultative (posé ICI, pour tous les états).
  def('agri_niveau', ['niveau_statique_m', 'profondeur_forage_m', 'pompe_hmt_m', 'debit_forage_m3h'], {
    blocs: { profondeur_forage_m: BLOC_POINT_EAU, debit_forage_m3h: BLOC_POINT_EAU },
  }),
  // Ce qu'il cultive et comment il irrigue.
  def('agri_culture', ['culture', 'surface_irriguee_ha', 'irrigation_methode']),
  def('agri_mois', ['mois_irrigation', 'jours_irrigation_semaine']),
];

/** Bloc qui garde la colonne `cle` sur l'écran `ecranId` (`undefined` = toujours posée sur cet écran). */
export function blocAgricole(ecranId: string, cle: string): Quand | undefined {
  return ECRANS_AGRICOLES.find((d) => d.id === ecranId)?.blocs?.[cle];
}

/** Écrans qui regroupent plusieurs questions : `data-multi` dès que deux de leurs colonnes sont servies. */
export const ECRANS_REGROUPES: ReadonlySet<string> = new Set(['agri_heures', 'agri_mode', 'agri_source', 'agri_niveau', 'agri_culture', 'agri_mois']);

/** `true` si l'écran pose plusieurs questions (page : `data-multi`, une ligne par question au récapitulatif). */
export function ecranAgricoleRegroupe(e: EcranParcours): boolean {
  return ECRANS_REGROUPES.has(e.id) && (e.parts.find((p) => p.section === 'pompage')?.champs?.length ?? 0) >= 2;
}

/**
 * Colonnes réellement ENVOYÉES par un écran agricole pour les réponses courantes : celles d'un bloc replié
 * (`blocs`) ne partent pas — une valeur laissée dans un bloc caché ne s'écrit jamais. Un écran sans bloc,
 * ou un écran d'un autre parcours, garde sa liste telle quelle.
 */
export function champsPosesAgricoles(
  ecranId: string,
  champs: readonly string[] | undefined,
  valeur: (cle: string) => unknown,
): readonly string[] | undefined {
  const blocs = ECRANS_AGRICOLES.find((d) => d.id === ecranId)?.blocs;
  if (!champs || !blocs) return champs;
  const lire = (cle: string) => { const v = valeur(cle); return typeof v === 'string' ? v : ''; };
  return champs.filter((c) => {
    const q = blocs[c];
    return !q || Object.entries(q).every(([colonne, valeurs]) => valeurs.includes(lire(colonne)));
  });
}

/** Jeton d'état : les photos qui ont un sens (voir `photosAgricoles`). */
const CLE_PHOTOS = 'photos_utiles';

/** Photos de la fin du parcours (un seul écran facultatif). */
export const PHOTOS_AGRICOLES: readonly QuestionnaireSectionId[] = ['photo_pompe', 'photo_forage', 'photo_compteur'];

/**
 * Photos qui ont un sens pour les réponses courantes (`valeur` = réponse courante d'une colonne).
 * T1B-3 : la photo du forage seulement pour un forage ou un puits (source pas encore connue = proposée).
 * T1B-11 : la plaque seulement pour une pompe GARDÉE (jamais « aucune pompe » ni une pompe neuve), le compteur
 * électrique seulement pour une alimentation électrique (jamais diesel, butane ni sans pompe).
 */
export function photosAgricoles(valeur: (cle: string) => unknown): QuestionnaireSectionId[] {
  const lire = (cle: string) => { const v = valeur(cle); return typeof v === 'string' ? v : ''; };
  const pompeGardee = lire(ALIM) !== 'aucune' && lire(MODE) === 'existante';
  return PHOTOS_AGRICOLES.filter((s) => {
    if (s === 'photo_pompe') return pompeGardee;
    if (s === 'photo_forage') return ['', 'forage', 'puits'].includes(lire(SOURCE));
    return lire(ALIM) === 'electrique'; // photo_compteur
  });
}
/** Clé d'une liste de photos dans le jeton d'état (« pompe+forage ») ; « aucune » quand la liste est vide. */
const clePhotos = (l: readonly QuestionnaireSectionId[]) => (l.length > 0 ? l.map((s) => s.replace('photo_', '')).join('+') : 'aucune');
/** Toutes les listes non vides de photos qui contiennent au moins une photo SERVIE à ce lien (valeurs de `quand`). */
const clesPhotosUtiles = (servies: ReadonlySet<QuestionnaireSectionId>): string[] => {
  const out: string[] = [];
  for (let masque = 1; masque < 1 << PHOTOS_AGRICOLES.length; masque++) {
    const liste = PHOTOS_AGRICOLES.filter((_, i) => masque & (1 << i));
    if (liste.some((s) => servies.has(s))) out.push(clePhotos(liste));
  }
  return out;
};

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
  // L'écran photos n'est traversé que si au moins une de SES cartes a un sens pour les réponses (état `photos_utiles`).
  if (photos.length > 0) out.push({ id: 'agri_photos', genre: 'question', parts: photos, quand: { [CLE_PHOTOS]: clesPhotosUtiles(servies) } });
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
  return [
    ...CLES_ETAT_AGRICOLE.map((cle) => {
      const v = valeur(cle);
      return `${cle}=${typeof v === 'string' ? v : ''}`;
    }),
    `${CLE_PHOTOS}=${clePhotos(photosAgricoles(valeur))}`,
  ];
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
