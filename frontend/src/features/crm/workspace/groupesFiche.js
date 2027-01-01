/* L5F-263 / L5F-226 — la liste « champ → groupe » de « Le reste de la fiche », et le
   compte « N / M ». Pur : aucun React, aucune lecture. Les champs sont ceux que les
   sections d'aujourd'hui portent (clés de `fieldLabels.js`). Les dix champs du bloc
   Énergie ont leur carte et n'appartiennent à aucun groupe. Seul le DERNIER groupe
   dépend du type d'installation. */

export const BLOC_ENERGIE = [
  'facture_hiver', 'facture_ete', 'raccordement', 'batterie_souhaitee', 'surface_toiture_m2',
  'equip_clim', 'equip_chauffe_eau_electrique', 'equip_piscine', 'equip_voiture_electrique',
  'occupation_jour',
]

// Une même saisie sous un second nom (jamais comptée deux fois).
export const ALIAS = {
  facture_periodicite: 'facture_hiver', // sélecteur de la saisie, jamais rangé
  ete_differente: 'facture_ete', // la case qui ouvre la facture d'été
  pompe_cv: 'pompe_actuelle_cv',
  structure_pref: 'structure_produit', // l'écran montre l'un OU l'autre
}

// Champs `pending` de fieldLabels : saisis au panneau d'appel, aucune section ne les
// montre. Ils ont leur groupe mais ne comptent pas dans « N / M » (M inatteignable).
export const HORS_COMPTE = [
  'type_bien', 'objectif_projet', 'devis_concurrents', 'budget_client_mad',
  'nb_personnes_foyer', 'chauffage_electrique_hiver',
]

// Cases simples, fausses par défaut : non cochée = pas encore rempli.
const CASES = ['visite_effectuee', 'regularisation_8221', 'facture_tranche_declaree']

const mots = (s) => s.trim().split(/\s+/)

const COMMUNS = [
  { cle: 'contact', nom: 'Contact et adresse', champs: mots(`
    nom prenom telephone whatsapp ville_reference ville email societe ice adresse gps_lat gps_lng lien_maps
    civilite langue_preferee contact_preference contact_secondaire_nom contact_secondaire_telephone`) },
  { cle: 'toit', nom: 'Toit et site', champs: mots(`
    type_toiture type_bien ownership roof_age taille_souhaitee_kwc orientation inclinaison_deg ombrage
    ombrage_notes structure_produit nb_etages`) },
  { cle: 'origine', nom: 'Origine et suivi', champs: mots(`
    type_installation canal owner priorite relance_date montant_estime date_cloture_prevue tags motif_perte
    frein_principal declencheur objectif_projet devis_concurrents budget_client_mad financing_intent
    project_timeline dossier_subvention dossier_subvention_le note custom_data`) },
  { cle: 'documents', nom: 'Documents', champs: [] },
  { cle: 'devis', nom: 'Devis et conception', champs: [] },
  { cle: 'visite', nom: 'Visite', champs: mots('visite_prevue_le visite_effectuee visite_notes') },
]

const ENERGIE_DETAIL = mots('conso_mensuelle_kwh tranche_onee regularisation_8221 distributeur bill_kwh')

const EQUIPEMENTS = mots(`
  equip_piscine_pompe_kw equip_piscine_heures_jour equip_piscine_creneau equip_ve_km_semaine
  equip_ve_chargeur_kw equip_ve_creneau equip_clim_pieces equip_clim_kw equip_clim_creneau
  equip_chauffe_eau_kw equip_chauffe_eau_creneau equip_ve_statut nb_personnes_foyer
  chauffage_electrique_hiver`)

const POMPAGE = mots(`
  pompe_actuelle_cv pompe_hmt_m pompe_hmt_source pompe_debit_m3h source_eau niveau_statique_m
  niveau_statique_source profondeur_forage_m debit_forage_m3h debit_forage_source besoin_eau_m3j
  besoin_eau_source culture surface_irriguee_ha irrigation_methode region_agricole pompe_actuelle_type
  pompe_actuelle_debit_m3h mode_pompe pompe_actuelle_kw pompe_actuelle_tension_v pompe_actuelle_phases
  butane_bouteilles_jour carburant_prix_unitaire_mad depense_carburant_mad_mois
  depense_electricite_pompe_mad_mois depense_electricite_pompe_part_fixe_mad_mois mois_irrigation
  jours_irrigation_semaine distance_forage_champ_m electricite_sur_place autorisation_prelevement
  autorisation_numero autorisation_debit_l_s autorisation_volume_m3_an compteur_eau projet_pompage
  deja_beneficiaire_fda decideur pompage_heures_jour pompe_alim_actuelle carburant_litres_mois`)

const PRO = mots(`
  tension_raccordement tension_source contrat_electricite option_tarifaire_bt compteur_puissance_kva
  puissance_max_appelee_kva charge_moyenne_pct puissance_souscrite_source categorie_commerciale
  reponses_categorie secteur_industriel export_ue_declare regime_equipes jours_ouverture heure_debut
  heure_fin fermeture_mois equipements_hors_horaires type_surface surface_source groupe_electrogene
  groupe_kva groupe_litres_mois groupe_depense_mad_mois pv_existant_kwc cos_phi cos_phi_source
  releve_conso tva_recuperable rc if_fiscal adresse_siege fonction_contact contact_secondaire_fonction
  contact_secondaire_email facture_tranche_declaree`)

const RESIDENTIEL = { cle: 'type', nom: 'Détails résidentiels', champs: [...ENERGIE_DETAIL, ...EQUIPEMENTS] }
const PROFESSIONNEL = { cle: 'type', nom: 'Détails professionnels', champs: [...ENERGIE_DETAIL, ...PRO] }
const AGRICOLE = { cle: 'type', nom: 'Détails agricoles', champs: [...ENERGIE_DETAIL, ...EQUIPEMENTS, ...POMPAGE] }
const DETAILS = { commercial: PROFESSIONNEL, industriel: PROFESSIONNEL, agricole: AGRICOLE }

/** Les groupes de la fiche pour ce type, dans l'ordre d'affichage. */
// L5F-229 — LE compte « Devis » de la fiche : les actifs. Une version remplacée (`is_active: false`) n'est plus un devis en jeu.
export const devisActifs = (fiche) => (fiche?.devis ?? []).filter((d) => d?.is_active !== false)

export const groupesDuType = (type) => [...COMMUNS, DETAILS[type] ?? RESIDENTIEL]

/** Clé du groupe qui porte ce champ, `'energie'` pour le bloc Énergie, sinon null. */
export function groupeDuChamp(champ, type) {
  const cle = ALIAS[champ] ?? champ
  if (BLOC_ENERGIE.includes(cle)) return 'energie'
  return groupesDuType(type).find((g) => g.champs.includes(cle))?.cle ?? null
}

function rempli(champ, v) {
  if (v === null || v === undefined) return false
  if (typeof v === 'boolean') return v || !CASES.includes(champ)
  if (typeof v === 'string') return v.trim() !== ''
  if (typeof v === 'object') return Object.keys(v).length > 0
  return true
}

/** `{ remplis, total }` du groupe ; `valeurs` = `{ ...server, ...draft }` de la fiche. */
export function compterGroupe(cle, valeurs, type) {
  const champs = (groupesDuType(type).find((g) => g.cle === cle)?.champs ?? [])
    .filter((c) => !HORS_COMPTE.includes(c))
  const noms = (champ) => [champ, ...Object.keys(ALIAS).filter((a) => ALIAS[a] === champ)]
  const remplis = champs.filter((c) => noms(c).some((n) => rempli(n, valeurs?.[n]))).length
  return { remplis, total: champs.length }
}
