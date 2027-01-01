// RÈGLE FONDATEUR 08/09/2026 — « all the errors should point at the field
// creating this error and even say what is exactly the error so it is easy
// to solve ». Incident déclencheur : un échec d'autosauvegarde affichait
// « Non enregistré — Réessayer » + un toast « Assurez-vous qu'il n'y a pas
// plus de 3 chiffres avant la virgule » SANS dire quel champ était en cause
// (equip_clim_kw). Cette carte associe chaque clé de champ du lead (celle que
// `setField`/une erreur serveur DRF utilisent) à : son libellé humain (celui
// posé sur le `FormField` correspondant), l'id de section du registre
// SectionsPane (pour déplier la bonne section) et l'id DOM du contrôle (pour
// y focaliser directement — `jumpToField`).
//
// Consommée par :
//   - LeadWorkspace.jsx  (SaveChip : nomme le champ fautif + navigue dessus) ;
//   - useLeadDraft.js    (message de FLUSH_ERROR : « Non enregistré —
//                          « <Label> » : <message serveur> ») ;
//   - fieldLabels.test.jsx (garde-fou anti-dérive : chaque htmlFor rencontré
//                            dans les sections a une entrée ici, et vice versa).
//
// QJR656 — `libelleCourt` (optionnel) : la forme COURTE du libellé, utilisée
// dans une phrase (bannière « valeurs du lead modifiées », BandeauDeriveLead).
// Chaque champ de provenance du lead (contrat `lead_provenance_fields.json`)
// en porte un ; `label` reste le libellé du formulaire (parfois une question).
//
// NE PAS laisser dériver : un champ ajouté à une section (nouveau
// `<FormField htmlFor="lf-...">`) doit gagner son entrée ici, sinon
// `fieldLabels.test.jsx` échoue.
const fieldLabels = {
  // ── Contact ────────────────────────────────────────────────────────────
  nom: { label: 'Nom', section: 'contact', inputId: 'lf-nom' },
  prenom: { label: 'Prénom', section: 'contact', inputId: 'lf-prenom' },
  telephone: { label: 'Téléphone', section: 'contact', inputId: 'lf-telephone' },
  whatsapp: { label: 'WhatsApp', section: 'contact', inputId: 'lf-whatsapp' },
  // QJR656 — la ville de RATTACHEMENT (VREF) se choisit sur la carte
  // « Vérifier la ville », à côté du champ ville : même contrôle focalisé.
  ville_reference: { libelleCourt: 'ville de rattachement', label: 'Ville de rattachement', section: 'contact', inputId: 'lf-ville' },
  ville: { libelleCourt: 'ville', label: 'Ville / quartier', section: 'contact', inputId: 'lf-ville' },
  email: { label: 'Email', section: 'contact', inputId: 'lf-email' },
  societe: { label: 'Société', section: 'contact', inputId: 'lf-societe' },
  adresse: { label: 'Adresse', section: 'contact', inputId: 'lf-adresse' },
  gps_lat: { libelleCourt: 'latitude GPS', label: 'GPS lat.', section: 'contact', inputId: 'lf-gps-lat' },
  gps_lng: { libelleCourt: 'longitude GPS', label: 'GPS long.', section: 'contact', inputId: 'lf-gps-lng' },
  lien_maps: { label: 'Lien Google Maps (envoyé par le client)', section: 'contact', inputId: 'lf-lien-maps' },

  // ── Suivi commercial (pipeline) ───────────────────────────────────────
  type_installation: { libelleCourt: 'type d’installation', label: "Type d'installation", section: 'pipeline', inputId: 'lf-type-installation' },
  relance_date: { label: 'Relance le', section: 'pipeline', inputId: 'lf-relance-date' },
  montant_estime: { label: 'Montant estimé (MAD)', section: 'pipeline', inputId: 'lf-montant-estime' },
  date_cloture_prevue: { label: 'Clôture prévue le', section: 'pipeline', inputId: 'lf-date-cloture' },
  priorite: { label: 'Priorité', section: 'pipeline', inputId: 'lf-priorite' },
  canal: { label: 'Canal', section: 'pipeline', inputId: 'lf-canal' },
  // QJR593 — le responsable (AssigneePicker) : ancre posée sur son wrapper.
  owner: { label: 'Responsable', section: 'pipeline', inputId: 'lf-owner' },
  langue_preferee: { label: 'Langue préférée', section: 'pipeline', inputId: 'lf-langue-preferee' },
  // CAD65 — libellé = `verbose_name` serveur (apps/crm/models.py).
  civilite: { label: 'Civilité', section: 'pipeline', inputId: 'lf-civilite' },
  tags: { label: 'Tags (séparés par des virgules)', section: 'pipeline', inputId: 'lf-tags' },
  motif_perte: { label: 'Motif de perte', section: 'pipeline', inputId: 'lf-motif-perte' },
  // CAD150 — le contrôle qui manquait à `contact_preference`.
  contact_preference: {
    label: 'Préférence de contact', section: 'pipeline', inputId: 'lf-contact-preference',
  },
  // CAD144 — libellés = `verbose_name` serveur (apps/crm/models.py).
  contact_secondaire_nom: {
    label: 'Contact secondaire (nom)', section: 'pipeline', inputId: 'lf-contact-secondaire-nom',
  },
  contact_secondaire_telephone: {
    label: 'Contact secondaire (téléphone)', section: 'pipeline', inputId: 'lf-contact-secondaire-tel',
  },

  // ── Profil énergétique (energie) ──────────────────────────────────────
  facture_hiver: { libelleCourt: 'facture d’hiver', label: 'Facture mensuelle (MAD/mois)', section: 'energie', inputId: 'lf-facture-hiver' },
  facture_ete: { libelleCourt: 'facture d’été', label: 'Facture d’été (MAD/mois)', section: 'energie', inputId: 'lf-facture-ete' },
  // CAD158 — la période de la facture (jamais stockée : le montant est
  // ramené au mois) ; clé = celle du refus serveur, contrat
  // `lead_facture_periodicite`.
  facture_periodicite: { label: 'La facture couvre', section: 'energie', inputId: 'lf-facture-periode' },
  conso_mensuelle_kwh: { libelleCourt: 'consommation mensuelle (kWh)', label: 'Conso mensuelle (kWh)', section: 'energie', inputId: 'lf-conso-mensuelle' },
  tranche_onee: { label: 'Tarif / tranche ONEE', section: 'energie', inputId: 'lf-tranche-onee' },
  // QJR593 — case à cocher 82-21 (SectionEnergie) ; même texte que le chatter serveur.
  regularisation_8221: { label: 'Régularisation 82-21', section: 'energie', inputId: 'lf-regularisation-8221' },
  raccordement: { libelleCourt: 'raccordement', label: 'Raccordement', section: 'energie', inputId: 'lf-raccordement' },
  // CAD150 — captés par le site, désormais éditables (CHAMPS_SITE).
  distributeur: { label: "Distributeur d'électricité", section: 'energie', inputId: 'lf-distributeur' },
  bill_kwh: { libelleCourt: 'consommation facturée (kWh)', label: 'Consommation déclarée sur le site (kWh)', section: 'energie', inputId: 'lf-bill-kwh' },

  // ── Questionnaire d'appel (equipements) ───────────────────────────────
  occupation_jour: {
    label: "Y a-t-il quelqu'un à la maison en journée ?", section: 'equipements', inputId: 'lf-occupation-jour',
  },
  equip_piscine: { label: 'Avez-vous une piscine ?', section: 'equipements', inputId: 'lf-equip-piscine' },
  equip_piscine_pompe_kw: {
    label: 'Puissance de la pompe de filtration (kW)', section: 'equipements', inputId: 'lf-equip-piscine-kw',
  },
  equip_piscine_heures_jour: {
    label: 'Heures de filtration par jour', section: 'equipements', inputId: 'lf-equip-piscine-heures',
  },
  equip_piscine_creneau: {
    label: 'Quand la pompe tourne-t-elle le plus ?', section: 'equipements', inputId: 'lf-equip-piscine-creneau',
  },
  equip_voiture_electrique: {
    label: 'Avez-vous ou prévoyez-vous un véhicule électrique ?', section: 'equipements', inputId: 'lf-equip-ve',
  },
  equip_ve_km_semaine: {
    label: 'Combien de km par semaine avec ce véhicule ?', section: 'equipements', inputId: 'lf-equip-ve-km',
  },
  equip_ve_chargeur_kw: {
    label: 'Puissance du chargeur/borne (kW)', section: 'equipements', inputId: 'lf-equip-ve-chargeur-kw',
  },
  equip_ve_creneau: {
    label: 'Quand rechargez-vous le plus souvent ?', section: 'equipements', inputId: 'lf-equip-ve-creneau',
  },
  equip_clim: { label: 'Avez-vous la climatisation ?', section: 'equipements', inputId: 'lf-equip-clim' },
  equip_clim_pieces: {
    label: 'Combien de pièces/unités climatisées ?', section: 'equipements', inputId: 'lf-equip-clim-pieces',
  },
  // Incident déclencheur (08/09/2026) : la contrainte serveur (max 3 chiffres
  // avant la virgule) portait sur CE champ, sans que l'écran le nomme jamais.
  equip_clim_kw: {
    label: 'Puissance totale climatisation (kW)', section: 'equipements', inputId: 'lf-equip-clim-kw',
  },
  equip_clim_creneau: {
    label: 'Quand la clim tourne-t-elle le plus ?', section: 'equipements', inputId: 'lf-equip-clim-creneau',
  },
  equip_chauffe_eau_electrique: {
    label: 'Votre chauffe-eau est-il électrique ?', section: 'equipements', inputId: 'lf-equip-chauffe-eau',
  },
  equip_chauffe_eau_kw: {
    label: 'Puissance chauffe-eau (kW)', section: 'equipements', inputId: 'lf-equip-chauffe-eau-kw',
  },
  equip_chauffe_eau_creneau: {
    label: 'Créneau de chauffe principal', section: 'equipements', inputId: 'lf-equip-chauffe-eau-creneau',
  },

  // ── Pompage (agricole) ────────────────────────────────────────────────
  // AGR401 — `pompe_cv` est l'alias lecture seule DÉPRÉCIÉ de
  // `pompe_actuelle_cv` : même champ à l'écran (AGR415).
  pompe_cv: {
    libelleCourt: 'puissance de la pompe actuelle (CV)', label: 'Pompe actuelle (CV)',
    section: 'pompage', inputId: 'lf-pompe-actuelle-cv',
  },
  pompe_actuelle_cv: {
    libelleCourt: 'puissance de la pompe actuelle (CV)', label: 'Pompe actuelle (CV)',
    section: 'pompage', inputId: 'lf-pompe-actuelle-cv',
  },
  pompe_hmt_m: { libelleCourt: 'hauteur manométrique (HMT)', label: 'HMT (m)', section: 'pompage', inputId: 'lf-pompe-hmt' },
  pompe_debit_m3h: { libelleCourt: 'débit souhaité (m³/h)', label: 'Débit souhaité (m³/h)', section: 'pompage', inputId: 'lf-pompe-debit' },
  // AGR415 — toutes les colonnes du contrat `lead_pompage.json`, chacune avec
  // son vrai inputId (fin des `pending` pompage).
  source_eau: { label: 'Source d’eau', section: 'pompage', inputId: 'lf-source-eau' },
  niveau_statique_m: { libelleCourt: 'niveau d’eau (m)', label: 'Niveau d’eau statique (m)', section: 'pompage', inputId: 'lf-niveau-statique' },
  niveau_statique_source: { label: 'Origine du niveau d’eau', section: 'pompage', inputId: 'lf-niveau-statique-source' },
  profondeur_forage_m: { label: 'Profondeur du forage (m)', section: 'pompage', inputId: 'lf-profondeur-forage' },
  debit_forage_m3h: { label: 'Débit du forage (m³/h)', section: 'pompage', inputId: 'lf-debit-forage' },
  debit_forage_source: { label: 'Origine du débit du forage', section: 'pompage', inputId: 'lf-debit-forage-source' },
  besoin_eau_m3j: { libelleCourt: 'besoin en eau (m³/jour)', label: 'Besoin en eau (m³/jour)', section: 'pompage', inputId: 'lf-besoin-eau' },
  besoin_eau_source: { label: 'Origine du besoin en eau', section: 'pompage', inputId: 'lf-besoin-eau-source' },
  culture: { label: 'Culture', section: 'pompage', inputId: 'lf-culture' },
  surface_irriguee_ha: { label: 'Surface irriguée (ha)', section: 'pompage', inputId: 'lf-surface-irriguee' },
  irrigation_methode: { label: 'Méthode d’irrigation', section: 'pompage', inputId: 'lf-irrigation-methode' },
  region_agricole: { label: 'Région agricole', section: 'pompage', inputId: 'lf-region-agricole' },
  pompe_actuelle_type: { label: 'Type de pompe actuelle', section: 'pompage', inputId: 'lf-pompe-actuelle-type' },
  pompe_actuelle_debit_m3h: { label: 'Débit de la pompe actuelle (m³/h)', section: 'pompage', inputId: 'lf-pompe-actuelle-debit' },
  mode_pompe: { label: 'Mode de pompe (neuve ou actuelle conservée)', section: 'pompage', inputId: 'lf-mode-pompe' },
  pompe_actuelle_kw: { libelleCourt: 'plaque de la pompe actuelle (kW, tension, phases)', label: 'Plaque : puissance (kW)', section: 'pompage', inputId: 'lf-pompe-actuelle-kw' },
  pompe_actuelle_tension_v: { label: 'Plaque : tension (V)', section: 'pompage', inputId: 'lf-pompe-actuelle-tension' },
  pompe_actuelle_phases: { label: 'Plaque : phases', section: 'pompage', inputId: 'lf-pompe-actuelle-phases' },
  butane_bouteilles_jour: { label: 'Butane — bouteilles par jour d’irrigation', section: 'pompage', inputId: 'lf-butane-bouteilles-jour' },
  carburant_prix_unitaire_mad: { label: 'Prix payé (MAD par bouteille ou par litre)', section: 'pompage', inputId: 'lf-carburant-prix' },
  depense_carburant_mad_mois: { label: 'Dépense carburant (MAD/mois)', section: 'pompage', inputId: 'lf-depense-carburant' },
  depense_electricite_pompe_mad_mois: { label: 'Dépense électricité pompage (MAD/mois)', section: 'pompage', inputId: 'lf-depense-electricite-pompe' },
  depense_electricite_pompe_part_fixe_mad_mois: { label: 'Part fixe facture électricité pompage (MAD/mois)', section: 'pompage', inputId: 'lf-depense-electricite-pompe-part-fixe' },
  mois_irrigation: { label: 'Mois d’irrigation', section: 'pompage', inputId: 'lf-mois-irrigation' },
  jours_irrigation_semaine: { label: 'Jours d’irrigation par semaine', section: 'pompage', inputId: 'lf-jours-irrigation-semaine' },
  distance_forage_champ_m: { label: 'Distance forage → champ (m)', section: 'pompage', inputId: 'lf-distance-forage-champ' },
  electricite_sur_place: { label: 'Électricité sur place', section: 'pompage', inputId: 'lf-electricite-sur-place' },
  autorisation_prelevement: { label: 'Autorisation de prélèvement (ABH)', section: 'pompage', inputId: 'lf-autorisation-prelevement' },
  autorisation_numero: { label: 'Numéro de l’autorisation', section: 'pompage', inputId: 'lf-autorisation-numero' },
  autorisation_debit_l_s: { label: 'Débit autorisé (L/s)', section: 'pompage', inputId: 'lf-autorisation-debit' },
  autorisation_volume_m3_an: { label: 'Volume autorisé (m³/an)', section: 'pompage', inputId: 'lf-autorisation-volume' },
  compteur_eau: { label: 'Compteur d’eau sur le forage', section: 'pompage', inputId: 'lf-compteur-eau' },
  projet_pompage: { label: 'Projet de pompage', section: 'pompage', inputId: 'lf-projet-pompage' },
  deja_beneficiaire_fda: { label: 'Déjà bénéficiaire du FDA', section: 'pompage', inputId: 'lf-deja-beneficiaire-fda' },
  pompe_hmt_source: { label: 'Origine de la HMT', section: 'pompage', inputId: 'lf-pompe-hmt-source' },

  // ── Toiture & site ─────────────────────────────────────────────────────
  type_toiture: { libelleCourt: 'type de toiture', label: 'Type de toiture', section: 'toiture', inputId: 'lf-type-toiture' },
  surface_toiture_m2: { libelleCourt: 'surface de toiture', label: 'Surface (m²)', section: 'toiture', inputId: 'lf-surface-toiture' },
  taille_souhaitee_kwc: { libelleCourt: 'taille souhaitée (kWc)', label: 'Taille souhaitée (kWc)', section: 'toiture', inputId: 'lf-taille-souhaitee' },
  batterie_souhaitee: { libelleCourt: 'batterie souhaitée', label: 'Batterie', section: 'toiture', inputId: 'lf-batterie' },
  orientation: { libelleCourt: 'orientation', label: 'Orientation', section: 'toiture', inputId: 'lf-orientation' },
  inclinaison_deg: { libelleCourt: 'inclinaison', label: 'Inclinaison / pente (°)', section: 'toiture', inputId: 'lf-inclinaison' },
  ombrage: { label: 'Ombrage', section: 'toiture', inputId: 'lf-ombrage' },
  ombrage_notes: { label: 'Notes ombrage', section: 'toiture', inputId: 'lf-ombrage-notes' },
  structure_pref: { libelleCourt: 'structure souhaitée', label: 'Structure', section: 'toiture', inputId: 'lf-structure' },
  structure_produit: { libelleCourt: 'produit de structure', label: 'Structure', section: 'toiture', inputId: 'lf-structure-produit' },
  nb_etages: { label: 'Étages / hauteur', section: 'toiture', inputId: 'lf-nb-etages' },

  // ── Professionnel (commercial / industriel) — CIQ418 ───────────────────
  // Toutes les colonnes du contrat partagé `lead_pro.json` (CIQ1) que la
  // section « Professionnel » saisit (libellé = `verbose_name` serveur). Les
  // colonnes RÉUTILISÉES (raison sociale, raccordement, toiture, surface,
  // financement) gardent leur section d'origine : un seul champ par donnée.
  // `facility_type` (« Type de site (pro) ») est MASQUÉ : la colonne reste.
  tension_raccordement: { label: 'Tension de raccordement', section: 'pro', inputId: 'lf-tension-raccordement' },
  tension_source: { label: 'Provenance de la tension', section: 'pro', inputId: 'lf-tension-source' },
  // CIQ666 — contrat d'électricité déclaré (lu par le devis automatique C&I).
  contrat_electricite: { libelleCourt: 'contrat d’électricité', label: "Contrat d'électricité", section: 'pro', inputId: 'lf-contrat-electricite' },
  option_tarifaire_bt: { label: 'Option tarifaire BT', section: 'pro', inputId: 'lf-option-tarifaire-bt' },
  compteur_puissance_kva: {
    libelleCourt: 'puissance souscrite du compteur (kVA)', label: 'Puissance souscrite du compteur (kVA)', section: 'pro', inputId: 'lf-compteur-puissance-kva',
  },
  // Fondateur 24/11/2026 — sans consommation connue, le moteur C&I l'ESTIME
  // depuis la puissance maximale (DISTINCTE de la puissance souscrite).
  puissance_max_appelee_kva: {
    label: 'Puissance maximale appelée (kVA)', section: 'pro', inputId: 'lf-puissance-max-appelee-kva',
  },
  charge_moyenne_pct: {
    label: "Charge moyenne pendant les heures d'ouverture (%)", section: 'pro', inputId: 'lf-charge-moyenne-pct',
  },
  puissance_souscrite_source: {
    label: 'Provenance de la puissance souscrite', section: 'pro', inputId: 'lf-puissance-souscrite-source',
  },
  categorie_commerciale: {
    libelleCourt: 'activité (catégorie commerciale)', label: 'Activité (catégorie commerciale)', section: 'pro', inputId: 'lf-categorie-commerciale',
  },
  reponses_categorie: { libelleCourt: 'réponses propres à l’activité', label: "Réponses propres à l'activité", section: 'pro', inputId: 'lf-reponses-categorie' },
  secteur_industriel: { label: 'Secteur industriel', section: 'pro', inputId: 'lf-secteur-industriel' },
  export_ue_declare: { label: "Exporte vers l'Union européenne", section: 'pro', inputId: 'lf-export-ue' },
  regime_equipes: { libelleCourt: 'régime des équipes', label: 'Régime des équipes', section: 'pro', inputId: 'lf-regime-equipes' },
  jours_ouverture: { libelleCourt: 'jours d’ouverture', label: "Jours d'ouverture", section: 'pro', inputId: 'lf-jours-ouverture' },
  heure_debut: { libelleCourt: 'heure de début de journée', label: 'Heure de début de journée', section: 'pro', inputId: 'lf-heure-debut' },
  heure_fin: { libelleCourt: 'heure de fin de journée', label: 'Heure de fin de journée', section: 'pro', inputId: 'lf-heure-fin' },
  fermeture_mois: { libelleCourt: 'mois de fermeture', label: 'Mois de fermeture', section: 'pro', inputId: 'lf-fermeture-mois' },
  equipements_hors_horaires: { libelleCourt: 'équipements hors horaires', label: 'Équipements hors horaires', section: 'pro', inputId: 'lf-equipements-hors-horaires' },
  type_surface: { label: 'Type de surface', section: 'pro', inputId: 'lf-type-surface' },
  surface_source: { label: 'Provenance de la surface', section: 'pro', inputId: 'lf-surface-source' },
  groupe_electrogene: { label: 'Groupe électrogène', section: 'pro', inputId: 'lf-groupe-electrogene' },
  groupe_kva: { label: 'Groupe électrogène — puissance (kVA)', section: 'pro', inputId: 'lf-groupe-kva' },
  groupe_litres_mois: { label: 'Groupe électrogène — gasoil (L/mois)', section: 'pro', inputId: 'lf-groupe-litres-mois' },
  groupe_depense_mad_mois: {
    label: 'Groupe électrogène — dépense (MAD/mois)', section: 'pro', inputId: 'lf-groupe-depense',
  },
  pv_existant_kwc: { label: 'Photovoltaïque existant (kWc)', section: 'pro', inputId: 'lf-pv-existant' },
  cos_phi: { label: 'Cos φ', section: 'pro', inputId: 'lf-cos-phi' },
  cos_phi_source: { label: 'Provenance du cos φ', section: 'pro', inputId: 'lf-cos-phi-source' },
  releve_conso: { label: 'Relevé mensuel de consommation', section: 'pro', inputId: 'lf-releve-conso' },
  tva_recuperable: { libelleCourt: 'TVA récupérable', label: 'TVA récupérable', section: 'pro', inputId: 'lf-tva-recuperable' },
  ice: { label: 'ICE', section: 'pro', inputId: 'lf-ice' },
  rc: { label: 'Registre de commerce (RC)', section: 'pro', inputId: 'lf-rc' },
  if_fiscal: { label: 'Identifiant fiscal (IF)', section: 'pro', inputId: 'lf-if-fiscal' },
  adresse_siege: { label: 'Adresse du siège', section: 'pro', inputId: 'lf-adresse-siege' },
  fonction_contact: { label: 'Fonction du contact', section: 'pro', inputId: 'lf-fonction-contact' },
  contact_secondaire_fonction: {
    label: 'Contact secondaire (fonction)', section: 'pro', inputId: 'lf-contact-secondaire-fonction',
  },
  contact_secondaire_email: {
    label: 'Contact secondaire (e-mail)', section: 'pro', inputId: 'lf-contact-secondaire-email',
  },
  facture_tranche_declaree: {
    label: 'Tranche de facture déclarée', section: 'pro', inputId: 'lf-facture-tranche',
  },

  // ── Visite technique ───────────────────────────────────────────────────
  visite_effectuee: { label: 'Visite effectuée', section: 'visite', inputId: 'lf-visite-effectuee' },
  visite_prevue_le: { label: 'Visite prévue le', section: 'visite', inputId: 'lf-visite-prevue' },
  visite_notes: { label: 'Notes de visite', section: 'visite', inputId: 'lf-visite-notes' },

  // ── Compléments ────────────────────────────────────────────────────────
  // QJR593 — champs personnalisés (CustomFieldsInput) : ancre sur son wrapper.
  custom_data: { label: 'Champs personnalisés', section: 'divers', inputId: 'lf-custom-data' },
  note: { label: 'Note générale', section: 'divers', inputId: 'lf-note' },
  // CAD150 — qualification captée par le site, éditable (CHAMPS_SITE).
  ownership: { label: "Statut d'occupation", section: 'divers', inputId: 'lf-ownership' },
  financing_intent: { label: 'Financement envisagé', section: 'divers', inputId: 'lf-financing-intent' },
  project_timeline: { label: 'Horizon du projet', section: 'divers', inputId: 'lf-project-timeline' },
  roof_age: { label: 'Âge de la toiture (ans)', section: 'divers', inputId: 'lf-roof-age' },
  // AGR524 — état du dossier d'aide FDA (interne).
  dossier_subvention: { label: 'Dossier de subvention', section: 'divers', inputId: 'lf-dossier-subvention' },
  dossier_subvention_le: { label: 'Date de l’étape', section: 'divers', inputId: 'lf-dossier-subvention-le' },

  // ── Vague 1 du script d'appel guidé (CAD149/CAD174) ───────────────────
  // Libellé = EXACTEMENT le `verbose_name` du champ côté serveur
  // (`apps/crm/models.py`) — garde-fou de la tâche : l'écran et le
  // `help_text` (la question orale) doivent dire la MÊME chose. `pending`
  // = ces champs sont saisis par `PanneauScriptAppel.jsx` (CAD152/153, hors
  // périmètre de cette lane), pas encore par un `<FormField htmlFor>` des
  // six sections classiques — `inputId` est le nom RÉSERVÉ que cet écran
  // futur doit reprendre tel quel. Un champ marqué `pending` est EXEMPTÉ de
  // la garde « pas de fantôme » de `fieldLabels.test.jsx` ; retirer `pending`
  // dès que son `<FormField>` existe quelque part dans les six sections.
  type_bien: {
    label: 'Type de bien', section: 'toiture', inputId: 'lf-type-bien',
    pending: 'PanneauScriptAppel (CAD152/153)',
  },
  objectif_projet: {
    label: 'Objectif du projet', section: 'pipeline', inputId: 'lf-objectif-projet',
    pending: 'PanneauScriptAppel (CAD152/153)',
  },
  decideur: {
    // AGR415 — saisi dans le bloc « Règles & aides » du pompage (contrat
    // `lead_pompage.json`) : plus `pending`.
    label: 'Qui décide', section: 'pompage', inputId: 'lf-decideur',
  },
  devis_concurrents: {
    label: 'Autres devis en cours', section: 'pipeline', inputId: 'lf-devis-concurrents',
    pending: 'PanneauScriptAppel (CAD152/153)',
  },
  equip_ve_statut: {
    label: 'Véhicule électrique — déjà là ou prévu ?', section: 'equipements',
    inputId: 'lf-equip-ve-statut',
  },
  pompage_heures_jour: {
    label: 'Pompage — heures par jour', section: 'pompage',
    inputId: 'lf-pompage-heures-jour',
  },
  pompe_alim_actuelle: {
    // AGR404 — champ de provenance du lead (bannière « valeurs modifiées »).
    libelleCourt: 'énergie de la pompe actuelle',
    label: 'Pompe actuelle — alimentation', section: 'pompage',
    inputId: 'lf-pompe-alim-actuelle',
  },
  carburant_litres_mois: {
    label: 'Carburant consommé (litres/mois)', section: 'pompage',
    inputId: 'lf-carburant-litres-mois',
  },

  // CAD153 — la garde « tout champ écrit par le panneau d'appel, et tout
  // champ neuf du script guidé, a son entrée ». Deux familles, même règle
  // `pending` que ci-dessus (libellé = `verbose_name` serveur) :
  //   · les colonnes ANCIENNES que le panneau écrit sans qu'aucun
  //     `<FormField htmlFor>` ne les porte (la case « été différent » de
  //     SectionEnergie n'a pas d'id). Le statut d'occupation (`ownership`)
  //     n'est plus `pending` : CAD150 lui a donné son `<FormField
  //     htmlFor="lf-ownership">` (SectionDivers, « Qualification (site ou
  //     appel) ») — son entrée vit plus haut, section `divers` ;
  //   · la VAGUE 2 (CAD154) : six colonnes posées au serveur dont la moitié
  //     écran n'avait jamais été déclarée (le même geste que CAD174).
  ete_differente: { libelleCourt: 'facture d’été différente',
    label: 'L’été est différent de l’hiver ?', section: 'energie',
    inputId: 'lf-ete-differente', pending: 'PanneauScriptAppel (CAD152/153)',
  },
  nb_personnes_foyer: {
    label: 'Nombre de personnes au foyer', section: 'equipements',
    inputId: 'lf-nb-personnes-foyer', pending: 'vague 2 (CAD154)',
  },
  budget_client_mad: {
    label: 'Budget annoncé par le client (MAD)', section: 'pipeline',
    inputId: 'lf-budget-client-mad', pending: 'vague 2 (CAD154)',
  },
  frein_principal: {
    label: 'Frein principal', section: 'pipeline',
    inputId: 'lf-frein-principal',
  },
  declencheur: {
    label: 'Ce qui a accroché', section: 'pipeline',
    inputId: 'lf-declencheur',
  },
  chauffage_electrique_hiver: {
    label: 'Chauffage électrique en hiver', section: 'equipements',
    inputId: 'lf-chauffage-electrique-hiver', pending: 'vague 2 (CAD154)',
  },
}

// T4-U3-001 — le libellé de chaque section du registre SectionsPane (même
// texte que l'en-tête affiché) : un refus d'enregistrement nomme la section
// où vit le champ fautif, pas seulement le champ.
export const LIBELLES_SECTIONS = {
  contact: 'Contact',
  pipeline: 'Suivi commercial',
  pro: 'Professionnel',
  energie: 'Profil énergétique',
  equipements: "Questionnaire d'appel",
  pompage: 'Pompage',
  toiture: 'Toiture & site',
  visite: 'Visite technique',
}

// L5F-211 — les sections qu'un refus d'enregistrement ne nomme pas (la puce
// d'échec n'écrit « Section … » que pour la table ci-dessus).
const LIBELLES_SECTIONS_SANS_REFUS = {
  origine: 'Origine web',
  questionnaire: 'Réponses du questionnaire web',
  divers: 'Compléments',
}

// L5F-211 — le libellé d'une section, déclaré UNE fois pour la fiche.
export const libelleSection = (id) => LIBELLES_SECTIONS[id] ?? LIBELLES_SECTIONS_SANS_REFUS[id]

// Relecture m2 — les choix du champ « Batterie » de la fiche (SectionSite) : UNE
// définition, lue aussi par le bandeau du devis automatique pour dire où
// demander les deux options.
export const CHOIX_BATTERIE_SOUHAITEE = { sans: 'Sans batterie', avec: 'Avec batterie', les_deux: 'Les deux options' }

// L5F-198 — la facture du lead a UN nom dans toute la fiche : la case « été différent » le choisit.
export const libelleFacture = (eteDifferente) => (eteDifferente ? 'Facture d’hiver' : 'Facture mensuelle')

export function libelleChamp(champ, eteDifferente) {
  if (champ === 'facture_hiver') return `${libelleFacture(eteDifferente)} (MAD/mois)`
  return fieldLabels[champ]?.label ?? champ
}

export default fieldLabels
