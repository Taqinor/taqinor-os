// Deux suites de champs du lead écrites UNE fois : la liste des champs suivis (`draftCore.js`) et les champs par section
// (`reglesSections.js`) les portent toutes les deux, dans cet ordre.

// Eau, forage, pompe actuelle et autorisations d'un lead agricole (contrat `lead_pompage.json`).
export const CHAMPS_EAU_ET_POMPE = [
  'source_eau', 'niveau_statique_m', 'niveau_statique_source', 'profondeur_forage_m',
  'debit_forage_m3h', 'debit_forage_source', 'besoin_eau_m3j', 'besoin_eau_source', 'culture',
  'surface_irriguee_ha', 'irrigation_methode', 'region_agricole', 'pompe_actuelle_type',
  'pompe_actuelle_debit_m3h', 'butane_bouteilles_jour', 'carburant_prix_unitaire_mad',
  'depense_carburant_mad_mois', 'depense_electricite_pompe_mad_mois',
  'depense_electricite_pompe_part_fixe_mad_mois', 'mois_irrigation',
  'jours_irrigation_semaine', 'mode_pompe', 'pompe_actuelle_kw', 'pompe_actuelle_tension_v',
  'pompe_actuelle_phases', 'distance_forage_champ_m', 'electricite_sur_place',
  'autorisation_prelevement', 'autorisation_numero', 'autorisation_debit_l_s',
  'autorisation_volume_m3_an', 'compteur_eau', 'projet_pompage', 'deja_beneficiaire_fda',
  'pompe_hmt_source',
]

// Champs d'un lead professionnel (contrat `lead_pro.json`) ; `puissance_max_appelee_kva` et `charge_moyenne_pct` servent
// à estimer la consommation par la puissance maximale.
export const CHAMPS_PRO = [
  'tension_raccordement', 'tension_source', 'compteur_puissance_kva',
  'puissance_max_appelee_kva', 'charge_moyenne_pct', 'contrat_electricite',
  'option_tarifaire_bt', 'puissance_souscrite_source', 'categorie_commerciale',
  'reponses_categorie', 'secteur_industriel', 'export_ue_declare', 'regime_equipes',
  'jours_ouverture', 'heure_debut', 'heure_fin', 'fermeture_mois', 'equipements_hors_horaires',
  'type_surface', 'surface_source', 'groupe_electrogene', 'groupe_kva', 'groupe_litres_mois',
  'groupe_depense_mad_mois', 'pv_existant_kwc', 'cos_phi', 'cos_phi_source', 'releve_conso',
  'tva_recuperable', 'ice', 'rc', 'if_fiscal', 'adresse_siege', 'fonction_contact',
  'contact_secondaire_fonction', 'contact_secondaire_email', 'facture_tranche_declaree',
]
