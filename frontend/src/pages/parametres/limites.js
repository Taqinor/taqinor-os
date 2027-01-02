// La limite de chaque réglage chiffré, dite sous son champ avant tout refus.
// Tenue par le serveur ; comparée à contract_samples/tables/bornes_reglages.json.

export const LIMITES = {
  agricole_marge_cable_descente_m: '0 ou plus, en mètres.',
  agricole_part_debit_forage_pct: 'De 0 à 100 %.',
  agricole_pump_hours: 'De 0 à 24 heures par jour.',
  agricole_salissure_supp_pct: 'De 0 à 100 %.',
  audit_retention_days: 'Un nombre entier, 0 ou plus.',
  commission_valeur: '0 ou plus.',
  delai_intervention_suivi_heures: 'Un nombre entier, 1 ou plus.',
  delai_reception_definitive_mois: 'Un nombre entier, 1 ou plus.',
  discount_approval_threshold: 'De 0 à 100 %.',
  lead_sla_hours: 'Un nombre entier, 0 ou plus.',
  lockout_duration_minutes: 'De 1 à 1 440 minutes (un jour).',
  lockout_max_attempts: 'Un nombre entier, 0 ou plus.',
  onee_tarif_kwh: 'De 0 à 20 MAD par kWh.',
  password_expiry_days: 'Un nombre entier, 0 ou plus.',
  password_min_length: 'De 1 à 64 caractères.',
  premier_contact_objectif_min: 'Un nombre entier, 0 ou plus.',
  prix_cible_kwc_defaut: '0 ou plus.',
  productible_kwh_kwc: 'De 0 à 3 000 kWh par kWc et par an.',
  quote_validity_days: 'De 1 à 365 jours (0 : 30 jours).',
  rappel_pre_echeance_jours: 'De 0 à 365 jours.',
  recette_ecart_pmax_pct: 'Plus de 0, et 100 % au plus.',
  recette_echantillon_iv_pct: 'Plus de 0, et 100 % au plus.',
  recette_isolement_min_mohm: 'Plus de 0, et 1 000 MΩ au plus.',
  recette_pompage_ecart_max_pct: 'Plus de 0, et 100 % au plus.',
  recette_pr_seuil_interne: 'Plus de 0, et 100 % au plus.',
  referral_reward: '0 ou plus.',
  remise_max_pct: 'De 0 à 100 %.',
  round_robin_plafond_leads_ouverts: 'Un nombre entier, 0 ou plus.',
  seuil_regime_anre_kwc: '0 ou plus.',
  seuil_regime_declaration_kwc: '0 ou plus.',
  tva_panneaux: 'De 0 à 100 %.',
  tva_standard: 'De 0 à 100 %.',
  variante_pct: 'De 0 à 100 %.',
}

export const LIMITES_TARIF = {
  amortissement_coefficient: 'Plus de 1.',
  amortissement_duree_ans: 'Un nombre entier d’années, 1 ou plus.',
  autoconsommation_pct_defaut: 'De 0 à 100 %.',
  azimut_defaut_deg: 'De -180 à 180 degrés.',
  charge_minimale_mad_jour: '0 ou plus.',
  force_motrice_prix_kwh_ttc: 'De 0 à 20 MAD par kWh.',
  inclinaison_defaut_deg: 'De 0 (à plat) à 90 degrés.',
  pertes_systeme_pct: 'De 0 à 100 %.',
  plafond_annuel_kwh: '0 ou plus.',
  poste_bas: 'De 0 à 20 MAD par kWh.',
  poste_haut: 'De 0 à 20 MAD par kWh.',
  prix_unique_kwh: 'De 0 à 20 MAD par kWh.',
  productible_manuel_kwh_kwc: 'De 0 à 3 000 kWh par kWc et par an.',
  ratio_compensation: 'De 0 à 1.',
  redevance_compteur_mad_mois: '0 ou plus.',
  report_periode: 'Un nombre entier de mois, 1 ou plus.',
  selective_threshold_kwh: 'Un nombre entier, 0 ou plus.',
  surplus_prix_kwh_ttc: 'De 0 à 20 MAD par kWh.',
  taux_imposition_pct: 'De 0 à moins de 100 %.',
  tolerance_kwh: 'Un nombre entier, 0 ou plus.',
}

// Ce que l'écran refuse avant envoi : `[mini, maxi]` du serveur (`null` : rien
// de ce côté). Sans maxi dit, la valeur est la plus grande que la base garde.
export const PLAGES_TARIF = {
  amortissement_coefficient: [1.001, 99.999],
  autoconsommation_pct_defaut: [0, 100],
  azimut_defaut_deg: [-180, 180],
  charge_minimale_mad_jour: [0, 99999999.99],
  force_motrice_prix_kwh_ttc: [0, 20],
  inclinaison_defaut_deg: [0, 90],
  indexation_tarif_pct_an: [null, 999.999],
  pertes_systeme_pct: [0, 100],
  plafond_annuel_kwh: [0, 9999999999.99],
  poste_bas: [0, 20],
  poste_haut: [0, 20],
  prix_unique_kwh: [0, 20],
  productible_manuel_kwh_kwc: [0, 3000],
  ratio_compensation: [0, 1],
  redevance_compteur_mad_mois: [0, 99999.99],
  surplus_prix_kwh_ttc: [0, 20],
  taux_imposition_pct: [0, 99.99],
}

export const LIMITES_TAUX_TVA = {
  taux: 'De 0 à 100 %.',
}

export const LIMITES_CONDITION_PAIEMENT = {
  delai_jours: 'Un nombre entier, 0 ou plus.',
  escompte_pct: 'De 0 à 100 %.',
}
