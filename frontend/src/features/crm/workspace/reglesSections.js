// L5F-204 — Les règles PAR SECTION de la fiche du lead, sorties de `draftCore.js` (qui garde les clés suivies, les
// sélecteurs, la charge envoyée et le réducteur). Module PUR (zéro React, zéro navigateur), testable en `node --test`.
import { getField, isEmpty, isNumericLike } from './draftCore.js'

const has = (obj, k) => obj != null && Object.prototype.hasOwnProperty.call(obj, k)

/* ── Modèle de SECTION (round 5) ──────────────────────────────────────────────
   L'ORDRE DES SECTIONS NE BOUGE JAMAIS. C'est le verdict de la recherche
   design (Salesforce Path, HubSpot required-per-stage, et la littérature
   anti-réordonnancement : les menus adaptatifs d'Office 2000, Findlater &
   McGrenere, la mémoire spatiale chez NN/g) : un formulaire qui se réorganise
   selon le contexte détruit l'apprentissage moteur — on ne sait plus « où
   est » un champ, chaque ouverture est une relecture. L'intuition fondateur
   (« voir d'abord ce qui manque selon l'étape ») se livre donc autrement :
   un bandeau épinglé qui POINTE, et un repli automatique qui met de côté ce
   qui est fini. Jamais un déplacement.

   Ces trois tables sont PURES, regroupement de `TRACKED_KEYS` (`draftCore.js`) :
   le module reste testable en `node --test`. */

// Les champs éditables de chaque section du centre (regroupement de
// TRACKED_KEYS). `origine` en est absente : elle n'affiche que des données
// serveur, jamais un champ — et elle est déjà repliée par défaut.
// Segments professionnels : leur fiche porte la section « Professionnel »
// (donc l'ICE dans cette section) ; les autres types l'ont sous « Société ».
export const SEGMENTS_PRO = ['commercial', 'industriel']

export const SECTION_FIELDS = {
  contact: ['nom', 'prenom', 'societe', 'email', 'telephone', 'whatsapp',
    'adresse', 'ville', 'gps_lat', 'gps_lng'],
  // CAD149/CAD174 — `objectif_projet`/`decideur`/`devis_concurrents`
  // rejoignent le pipeline (questions de qualification commerciale, comme
  // priorité/tags), jamais l'énergie (elles ne chiffrent rien).
  pipeline: ['owner', 'canal', 'contact_preference', 'priorite',
    'langue_preferee', 'civilite', 'tags', 'motif_perte', 'relance_date',
    'type_installation', 'montant_estime', 'date_cloture_prevue',
    'objectif_projet', 'devis_concurrents',
    // CAD144 — le second interlocuteur (saisie libre, aucune automatisation).
    'contact_secondaire_nom', 'contact_secondaire_telephone',
    // CADV26 — vide = « pas encore posée ».
    'frein_principal', 'declencheur'],
  energie: ['facture_hiver', 'facture_ete', 'ete_differente',
    'conso_mensuelle_kwh', 'tranche_onee', 'raccordement', 'regularisation_8221',
    // CAD150 — captés par le site, désormais éditables (CHAMPS_SITE).
    'distributeur', 'bill_kwh'],
  // L4 — questionnaire d'appel (occupation + équipements piscine/VE/clim/
  // chauffe-eau). Les questions déjà couvertes par d'autres sections
  // (raccordement, factures) ne sont PAS dupliquées ici — voir la référence
  // d'ancrage dans SectionEquipements.
  equipements: ['occupation_jour', 'equip_piscine', 'equip_piscine_pompe_kw',
    'equip_voiture_electrique', 'equip_ve_km_semaine',
    'equip_clim', 'equip_clim_pieces', 'equip_chauffe_eau_electrique',
    'equip_chauffe_eau_kw', 'equip_chauffe_eau_creneau',
    'equip_ve_chargeur_kw', 'equip_ve_creneau',
    'equip_clim_kw',
    'equip_piscine_heures_jour',
    'equip_clim_creneau', 'equip_piscine_creneau',
    // CAD149/CAD174 — précise le « avez-vous OU prévoyez-vous » du véhicule
    // électrique juste au-dessus, jamais une question à part.
    'equip_ve_statut'],
  // CAD149/CAD174 — `pompage_heures_jour`/`pompe_alim_actuelle`/
  // `carburant_litres_mois` : promotions du sac `web_questionnaire` en
  // colonnes dédiées (vocabulaire déjà émis par le site, jamais inventé ici).
  // AGR415 — `decideur` est saisi dans le bloc « Règles & aides » du pompage
  // (le contrat `lead_pompage.json` le liste) : UNE section par champ.
  pompage: ['pompe_actuelle_cv', 'pompe_hmt_m', 'pompe_debit_m3h',
    'pompage_heures_jour', 'pompe_alim_actuelle', 'carburant_litres_mois',
    'source_eau', 'niveau_statique_m', 'niveau_statique_source',
    'profondeur_forage_m', 'debit_forage_m3h', 'debit_forage_source',
    'besoin_eau_m3j', 'besoin_eau_source', 'culture', 'surface_irriguee_ha',
    'irrigation_methode', 'region_agricole', 'pompe_actuelle_type',
    'pompe_actuelle_debit_m3h', 'butane_bouteilles_jour',
    'carburant_prix_unitaire_mad', 'depense_carburant_mad_mois', 'depense_electricite_pompe_mad_mois', 'depense_electricite_pompe_part_fixe_mad_mois',
    'mois_irrigation', 'jours_irrigation_semaine', 'mode_pompe', 'pompe_actuelle_kw',
    'pompe_actuelle_tension_v', 'pompe_actuelle_phases', 'distance_forage_champ_m', 'electricite_sur_place',
    'autorisation_prelevement', 'autorisation_numero', 'autorisation_debit_l_s',
    'autorisation_volume_m3_an', 'compteur_eau', 'projet_pompage',
    'deja_beneficiaire_fda', 'pompe_hmt_source', 'decideur'],
  // CAD149/CAD174 — `type_bien` REMPLACE l'idée d'un type de toit posable (`roof_type` n'existe plus côté fiche, QJR657)
  // posable (chemin fermé par la décision du 18/08/2026, voir
  // WEB_QUESTIONNAIRE_STRUCTURED_FIELDS plus bas) : le type de BIEN (villa/
  // appartement/immeuble/riad/ferme), pas le type de TOIT.
  toiture: ['type_toiture', 'surface_toiture_m2', 'orientation',
    'inclinaison_deg', 'ombrage', 'ombrage_notes', 'nb_etages',
    'structure_pref', 'structure_produit', 'taille_souhaitee_kwc',
    'batterie_souhaitee', 'type_bien'],
  visite: ['visite_prevue_le', 'visite_effectuee', 'visite_notes'],
  // CAD150 — la qualification captée par le site (CHAMPS_SITE hors énergie)
  // est éditable ici, avec sa provenance.
  // CIQ418 — `facility_type` (« Type de site (pro) ») est MASQUÉ de la fiche
  // (colonne morte) : la colonne reste, aucun champ ne la porte plus.
  divers: ['note', 'custom_data', 'ownership', 'financing_intent',
    'project_timeline', 'roof_age',
    'dossier_subvention', 'dossier_subvention_le'],
  // CIQ418 — « Professionnel » (lead commercial / industriel), contrat
  // `lead_pro.json`.
  pro: ['tension_raccordement', 'tension_source', 'compteur_puissance_kva',
    'puissance_max_appelee_kva', 'charge_moyenne_pct',
    'contrat_electricite', 'option_tarifaire_bt', 'puissance_souscrite_source', 'categorie_commerciale', 'reponses_categorie',
    'secteur_industriel', 'export_ue_declare', 'regime_equipes', 'jours_ouverture',
    'heure_debut', 'heure_fin', 'fermeture_mois', 'equipements_hors_horaires',
    'type_surface', 'surface_source',
    'groupe_electrogene', 'groupe_kva', 'groupe_litres_mois', 'groupe_depense_mad_mois',
    'pv_existant_kwc', 'cos_phi', 'cos_phi_source', 'releve_conso', 'tva_recuperable',
    'ice', 'rc', 'if_fiscal', 'adresse_siege', 'fonction_contact',
    'contact_secondaire_fonction', 'contact_secondaire_email', 'facture_tranche_declaree'],
}

// La section de TRAVAIL : on n'y touche jamais automatiquement. C'est là qu'on
// pilote l'affaire (étape, relance, montant) — la replier « parce qu'elle est
// remplie » reviendrait à ranger l'outil qu'on a en main.
export const SECTION_TRAVAIL = 'pipeline'

// Le « cœur » d'une section : le peu sans quoi elle n'est pas faite. Ce n'est
// PAS la liste de ses champs — remplir `ombrage_notes` ne rend pas une toiture
// renseignée. Une section sans cœur déclaré (visite, divers) se juge sur le
// VIDE : rien dedans = rien à voir pour l'instant.
const SECTION_COEUR = {
  contact: ['telephone', 'ville'],
  toiture: ['surface_toiture_m2', 'orientation', 'type_toiture'],
  // AGR403/AGR415 — repli quand aucune règle n'est servie (création) ; la
  // règle servie (`devis_auto.requis`) prime, voir sectionCoeurGroupes.
  pompage: ['pompe_hmt_m', 'pompe_debit_m3h'],
  visite: [],
  divers: [],
  // L4 — aucun champ n'est requis à lui seul (tous optionnels) : jugée sur le
  // vide, comme visite/divers.
  equipements: [],
}

// QJR601 — le cœur « énergie » n'est plus recopié d'apps/crm/devis_auto.py :
// il est LU dans la règle servie (`devis_auto.requis`, contrat
// devis_auto_pret.json) — des groupes « l'un des » (C&I : conso OU kWh du
// site, CAD166). Seuls les groupes dont un champ vit dans la section énergie
// comptent (en agricole, les champs requis sont dans « Pompage »).
export function sectionCoeurGroupes(state, id) {
  const requis = state?.server?.devis_auto?.requis
  if (id === 'pompage' && Array.isArray(requis)) {
    // AGR415 — en agricole, la règle servie (AGR403) vit dans « Pompage ».
    const champsPompage = SECTION_FIELDS.pompage
    const groupes = requis.filter((g) => Array.isArray(g) && g.some((k) => champsPompage.includes(k)))
    if (groupes.length) return groupes
  }
  if (id !== 'energie') return (SECTION_COEUR[id] ?? []).map((k) => [k])
  const champs = SECTION_FIELDS.energie
  if (!Array.isArray(requis)) return []
  return requis.filter((g) => Array.isArray(g) && g.some((k) => champs.includes(k)))
}

export function sectionCoeurKeys(state, id) {
  return sectionCoeurGroupes(state, id).flat()
}

// Même sémantique du vide que le serveur (`not lead.facture_hiver`) : un
// montant à 0 n'est PAS renseigné.
function rempliCommeServeur(v) {
  if (isEmpty(v)) return false
  if (typeof v === 'boolean') return v
  return !(isNumericLike(v) && Number(v) === 0)
}

export function sectionEstVide(state, id) {
  return (SECTION_FIELDS[id] ?? []).every((k) => isEmpty(getField(state, k)))
}

/**
 * sectionAutoRepliee — cette section doit-elle s'ouvrir REPLIÉE ?
 *
 * Uniquement consultée AU MONTAGE (SectionsPane) : replier une section pendant
 * que l'utilisatrice travaille dedans serait le pire des deux mondes — la
 * stabilité est la règle d'or, l'automatisme n'a droit qu'à l'instant zéro.
 *
 * @param {object} state        état du moteur (draft ∪ serveur)
 * @param {string} id           id de section du registre
 * @param {{porteUnManquant?: boolean}} ctx  la section est pointée par le bandeau
 * @returns {boolean}
 */
export function sectionAutoRepliee(state, id, { porteUnManquant = false } = {}) {
  // (0) la zone de travail ne se replie jamais toute seule.
  if (id === SECTION_TRAVAIL) return false
  // (0 bis) une section que le bandeau montre du doigt reste OUVERTE : la
  // replier serait se contredire dans le même écran.
  if (porteUnManquant) return false
  const coeur = sectionCoeurGroupes(state, id)
  // (a) son cœur est complet — il n'y a plus rien à y faire pour l'instant.
  // Énergie (QJR601) : chaque groupe « l'un des » servi a un champ rempli,
  // avec le vide du serveur (0 = manquant).
  if (coeur.length) {
    const rempli = id === 'energie' ? rempliCommeServeur : (v) => !isEmpty(v)
    return coeur.every((g) => g.some((k) => rempli(getField(state, k))))
  }
  // (b) pas de cœur déclaré : elle se replie si elle est VIDE.
  return sectionEstVide(state, id)
}

// Champs d'origine web (taqinor.ma) en LECTURE SEULE — capturés par le site,
// jamais édités dans la fiche. Vit ICI (module logique pur) et non dans
// SectionDivers.jsx : exporter une constante depuis un fichier de composants
// casse la règle react-refresh/only-export-components du lint CI.
export const WEB_ORIGIN_FIELDS = [
  'bill_range_bucket', 'roi_band', 'utm_source', 'utm_medium', 'utm_campaign', 'fbclid',
]

// DÉCISION FONDATEUR 2026-08-18 — « toutes les questions et les détails
// doivent atteindre l'ERP » : colonnes structurées du questionnaire web
// (QK1/QW2/QW3), en LECTURE SEULE — capturées par le site, jamais éditées
// dans la fiche. Les libellés/le rendu vivent dans SectionWebQuestionnaire (sections/SectionDivers.jsx)
// ; cette liste sert ICI à décider si la section a quelque chose à montrer
// (SectionsPane), même patron que WEB_ORIGIN_FIELDS ci-dessus.
export const WEB_QUESTIONNAIRE_STRUCTURED_FIELDS = [
  'distributeur', 'roof_age', 'ownership', 'project_timeline', 'financing_intent',
  'futures_charges', 'facility_type', 'site_count', 'visit_window_part',
  'visit_window_week', 'client_ref', 'phone_is_foreign', 'page',
  'whatsapp_opt_in', 'consent_timestamp', 'utm_content', 'utm_term',
  'bill_kwh',
]

// ── CAD150/CAD159 — les champs CAPTÉS PAR LE SITE, toujours éditables ────────
// Décision fondateur du 21/09/2026 : ces champs se SAISISSENT sur la fiche
// (un lead Meta, un walk-in ou un appel entrant ne les a jamais reçus du
// site), mais une valeur venue du site n'est jamais écrasée SANS UN GESTE
// EXPLICITE : elle s'affiche « à confirmer », avec sa provenance (« saisie
// sur le site le … », servie par le serveur — `provenance_site`, contrat
// `lead_provenance_site`), et ne devient modifiable qu'après « Modifier ».
// Miroir de `crm.Lead.CHAMPS_SITE` (apps/crm/models.py).
// source-choix: crm.Lead.CHAMPS_SITE
export const CHAMPS_SITE = [
  'distributeur', 'roof_age', 'ownership', 'project_timeline',
  'financing_intent', 'facility_type', 'bill_kwh',
]

/**
 * etatChampSite — la provenance d'un champ capté par le site, et s'il doit
 * s'afficher « à confirmer » (verrouillé derrière un geste explicite).
 * Pur : lit seulement l'état du moteur.
 *
 * « À confirmer » = une provenance SITE existe, n'a pas été écrasée depuis
 * par un humain, le champ porte une valeur, et rien n'est en cours de frappe.
 * @returns {{provenance: object|null, aConfirmer: boolean}}
 */
export function etatChampSite(state, champ) {
  const provenance = (state.server && state.server.provenance_site
    && state.server.provenance_site[champ]) || null
  const aConfirmer = !!provenance
    && !provenance.ecrasee
    && !isEmpty(getField(state, champ))
    && !has(state.draft, champ)
  return { provenance, aConfirmer }
}

/**
 * CAD159 — [TRANCHÉ 21/09/2026] les champs du site encore à DEMANDER : ceux
 * de `champs` qui sont VIDES. Un champ déjà renseigné (par le site ou à la
 * main) n'y figure JAMAIS — la question n'est pas reposée, la valeur revient
 * « à confirmer » (`etatChampSite`). Même règle que `champs_a_poser` du
 * panneau d'appel côté serveur (`apps/crm/panneau_appel.py`). Pur.
 */
export function champsSiteAPoser(state, champs = CHAMPS_SITE) {
  return champs.filter((champ) => isEmpty(getField(state, champ)))
}

// ── CAD158 — la facture est enregistrée AU MOIS ──────────────────────────────
// Décision fondateur du 21/09/2026 (Q24) : une facture bimestrielle est
// ramenée au mois AU MOMENT DE LA SAISIE, aucun champ « périodicité » n'est
// stocké. Miroir EXACT de `crm.Lead.PERIODICITES_FACTURE` et de
// `apps/crm/services.facture_au_mois` (arrondi au centime, moitié vers le
// haut) — les deux côtés affirment le même exemple, contrat
// `lead_facture_periodicite.json`.
export const PERIODICITES_FACTURE = { mensuelle: 1, bimestrielle: 2 }

/** Montant MENSUEL (chaîne à 2 décimales) d'une facture déclarée sur
 *  `periodicite` ; '' pour une saisie vide ou illisible (rien n'est inventé). */
export function factureAuMois(montant, periodicite) {
  if (montant === '' || montant === null || montant === undefined) return ''
  const n = Number(String(montant).replace(',', '.'))
  const mois = PERIODICITES_FACTURE[periodicite]
  if (!Number.isFinite(n) || !mois) return ''
  return (Math.round((n * 100) / mois) / 100).toFixed(2)
}

// Une valeur « vide » au sens de cette section : '' / null / undefined / []
// / {} ne comptent jamais comme une réponse — RÈGLE DURE, jamais de « 0 » par
// défaut ni de placeholder pour ce qui n'a pas été répondu. Exportée : sert
// aussi bien ici (hasWebQuestionnaireData) que dans le composant de rendu,
// pour filtrer paire par paire web_questionnaire/web_estimate.
export function estValeurWebRenseignee(v) {
  if (v === undefined || v === null || v === '') return false
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'object') return Object.keys(v).length > 0
  return true
}

// La section « Réponses du questionnaire web » (SectionsPane) s'affiche si le
// JSON complet du questionnaire, l'estimation montrée au visiteur, OU l'une
// des colonnes structurées ci-dessus est non vide. Pure, testable en
// `node --test` — mêmes garanties que le calcul de hasWebOrigin.
export function hasWebQuestionnaireData(server) {
  const s = server || {}
  if (estValeurWebRenseignee(s.web_questionnaire)) return true
  if (estValeurWebRenseignee(s.web_estimate)) return true
  return WEB_QUESTIONNAIRE_STRUCTURED_FIELDS.some((k) => estValeurWebRenseignee(s[k]))
}
