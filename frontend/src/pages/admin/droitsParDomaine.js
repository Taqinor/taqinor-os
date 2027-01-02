// TR-41 — le nom et le domaine de chaque droit, en mots. La SOURCE des codes est le serveur
// (/roles/permissions-disponibles) ; un droit ajouté là-bas sans nom ici fait échouer
// droitsParDomaine.test.js. L'écran ne montre jamais un code.
// APOD1 — « Passer outre un gel » : le serveur refuse (400) tout autre compte qu'un Directeur.
export const PERMISSION_GROUPS = [
  {
    label: 'Clients',
    codes: [
      { code: 'crm_voir', label: 'Voir les clients et les prospects' },
      { code: 'crm_creer', label: 'Créer un client' },
      { code: 'crm_modifier', label: 'Modifier un client' },
      { code: 'crm_supprimer', label: 'Supprimer un client' },
      { code: 'crm_export', label: 'Exporter la liste des clients' },
      { code: 'crm_reassign', label: 'Donner un client à une autre personne' },
    ],
  },
  {
    label: 'Devis et factures',
    codes: [
      { code: 'ventes_voir', label: 'Voir les devis et les factures' },
      { code: 'ventes_creer', label: 'Créer un devis' },
      { code: 'ventes_modifier', label: 'Modifier un devis' },
      { code: 'ventes_supprimer', label: 'Supprimer un devis' },
      { code: 'ventes_valider', label: 'Valider un devis' },
      { code: 'ventes_pdf', label: "Générer le PDF d'un devis" },
      { code: 'ventes_export', label: 'Exporter les devis et les factures' },
      { code: 'ventes_reassign', label: 'Donner un devis à une autre personne' },
      { code: 'encaisser', label: 'Encaisser (paiements, avoirs, abandon de solde)' },
    ],
  },
  {
    label: 'Visites techniques',
    codes: [
      { code: 'visites_voir', label: 'Voir les visites techniques' },
      { code: 'visites_creer', label: 'Créer une visite technique' },
      { code: 'visites_modifier', label: 'Remplir une visite technique' },
      { code: 'visites_valider', label: 'Valider une visite technique' },
    ],
  },
  {
    label: 'Calepinage',
    codes: [
      { code: 'calepinage_voir', label: 'Voir un calepinage' },
      { code: 'calepinage_gerer', label: 'Dessiner et enregistrer un calepinage' },
      { code: 'calepinage_releve', label: 'Noter un relevé de toit (mesures et photos)' },
      { code: 'calepinage_approuver', label: 'Approuver un calepinage' },
    ],
  },
  {
    label: 'Chantiers',
    codes: [
      { code: 'installation_voir', label: 'Voir les chantiers' },
      { code: 'installation_gerer', label: 'Gérer les chantiers' },
      { code: 'intervention_gerer', label: 'Gérer les interventions' },
      { code: 'technicien_assign', label: 'Affecter un technicien' },
      { code: 'installation_export', label: 'Exporter les chantiers' },
      { code: 'approuver_demande_achat', label: "Approuver une demande d'achat" },
    ],
  },
  {
    label: 'Stock',
    codes: [
      { code: 'stock_voir', label: 'Voir le stock' },
      { code: 'stock_creer', label: 'Créer un article' },
      { code: 'stock_modifier', label: 'Modifier un article' },
      { code: 'stock_supprimer', label: 'Supprimer un article' },
      { code: 'stock_mouvement', label: 'Noter un mouvement de stock' },
      { code: 'stock_magasin', label: 'Gérer le magasin' },
      { code: 'stock_export', label: 'Exporter le stock' },
      { code: 'catalogue_prix_modifier', label: 'Modifier les prix du catalogue' },
    ],
  },
  {
    label: 'Achats',
    codes: [
      { code: 'achats_commander', label: 'Commander auprès des fournisseurs' },
      { code: 'achats_receptionner', label: 'Réceptionner les livraisons des fournisseurs' },
      { code: 'achats_payer', label: 'Payer les fournisseurs' },
      { code: 'valider_dossier_fournisseur', label: "Valider le dossier d'un fournisseur" },
      { code: 'emettre_carte_achat', label: "Émettre une carte d'achat" },
    ],
  },
  {
    label: 'Service après-vente',
    codes: [
      { code: 'sav_voir', label: 'Voir les tickets' },
      { code: 'sav_gerer', label: 'Traiter les tickets' },
      { code: 'sav_reassign', label: 'Donner un ticket à une autre personne' },
      { code: 'sav_export', label: 'Exporter les tickets' },
      { code: 'sav_repondre_client_externe', label: 'Répondre au client depuis un ticket' },
      { code: 'sav_probleme_gerer', label: 'Déclarer la cause commune à plusieurs tickets' },
      { code: 'sav_nps_voir', label: 'Voir les notes de satisfaction des clients' },
      { code: 'sav_sentiment_ia_voir', label: "Voir l'humeur du client estimée par l'IA" },
      { code: 'equipement_voir', label: 'Voir les équipements installés' },
      { code: 'equipement_gerer', label: 'Gérer les équipements installés' },
    ],
  },
  {
    label: 'Rapports',
    codes: [
      { code: 'reporting_voir', label: 'Voir les rapports' },
      { code: 'reporting_export', label: 'Exporter les rapports' },
    ],
  },
  {
    label: 'Documents',
    codes: [
      { code: 'ged_voir', label: 'Voir les documents' },
      { code: 'ged_gerer', label: 'Classer et modifier les documents' },
      { code: 'ged_gouvernance', label: 'Régler la conservation et le caviardage des documents' },
    ],
  },
  {
    label: 'Contrats',
    codes: [
      { code: 'contrat_voir', label: 'Voir les contrats' },
      { code: 'contrat_gerer', label: 'Gérer les contrats' },
    ],
  },
  {
    label: 'Litiges',
    codes: [
      { code: 'litige_voir', label: 'Voir les litiges' },
      { code: 'litige_gerer', label: 'Gérer les litiges' },
    ],
  },
  {
    label: 'Projets',
    codes: [
      { code: 'projet_voir', label: 'Voir les projets' },
      { code: 'projet_gerer', label: 'Gérer les projets' },
    ],
  },
  {
    label: 'Qualité et sécurité',
    codes: [
      { code: 'qhse_voir', label: 'Voir la qualité et la sécurité' },
      { code: 'qhse_gerer', label: 'Gérer la qualité et la sécurité' },
    ],
  },
  {
    label: "Base d'aide",
    codes: [
      { code: 'kb_voir', label: "Lire la base d'aide" },
      { code: 'kb_gerer', label: "Écrire dans la base d'aide" },
    ],
  },
  {
    label: 'Tâches',
    codes: [
      { code: 'taches_voir', label: 'Ouvrir ses tâches et son agenda' },
    ],
  },
  {
    label: 'Comptabilité',
    codes: [
      { code: 'compta_saisir', label: 'Saisir une écriture comptable' },
      { code: 'compta_valider', label: 'Valider une écriture comptable' },
      { code: 'compta_cloturer', label: 'Clôturer une période comptable' },
    ],
  },
  {
    label: 'Budget',
    codes: [
      { code: 'fpa_saisir', label: 'Saisir un budget' },
      { code: 'fpa_valider', label: 'Valider un budget' },
      { code: 'fpa_consulter_tout', label: 'Voir tous les budgets' },
      { code: 'fpa_administrer', label: 'Administrer les budgets' },
    ],
  },
  {
    label: 'Notes de frais',
    codes: [
      { code: 'approuver_note_frais_direction', label: 'Approuver une note de frais pour la direction' },
    ],
  },
  {
    label: 'Ressources humaines',
    codes: [
      { code: 'rh_voir', label: 'Voir les dossiers du personnel' },
      { code: 'rh_gerer', label: 'Gérer les dossiers du personnel' },
    ],
  },
  {
    label: 'Paie',
    codes: [
      { code: 'paie_voir', label: 'Voir les bulletins de paie' },
      { code: 'paie_gerer', label: 'Calculer et clôturer la paie' },
    ],
  },
  {
    label: 'Publicité',
    codes: [
      { code: 'adsengine_view', label: 'Voir les publicités' },
      { code: 'adsengine_manage', label: 'Gérer les campagnes de publicité' },
      { code: 'adsengine_approve', label: 'Approuver une campagne de publicité' },
      { code: 'adsengine_flightplan_manage', label: 'Planifier les campagnes de publicité' },
      { code: 'adsengine_autonomy_toggle', label: 'Laisser la publicité se gérer seule' },
    ],
  },
  {
    label: "Appels d'offres",
    codes: [
      { code: 'ao_voir', label: "Voir les dossiers d'appels d'offres" },
      { code: 'ao_gerer', label: "Gérer les dossiers d'appels d'offres" },
      { code: 'veille_ao_voir', label: 'Voir les avis de marchés publiés' },
      { code: 'veille_ao_gerer', label: 'Trier les avis de marchés publiés' },
    ],
  },
  {
    label: 'Règles de prix',
    codes: [
      { code: 'cpq_regles_gerer', label: "Gérer les règles de composition d'une offre" },
      { code: 'cpq_prix_contractuels_gerer', label: 'Gérer les prix de contrat' },
      { code: 'cpq_approbation_approuver', label: 'Approuver une remise' },
    ],
  },
  {
    label: 'Approvisionnement',
    codes: [
      { code: 'scm_previsions_voir', label: 'Voir les prévisions de demande' },
      { code: 'scm_previsions_editer', label: 'Modifier les prévisions de demande' },
      { code: 'scm_politiques_stock_editer', label: 'Régler les niveaux de stock visés' },
      { code: 'scm_sop_voir', label: 'Voir le plan ventes et approvisionnement' },
      { code: 'scm_sop_animer', label: 'Mener le plan ventes et approvisionnement' },
      { code: 'scm_fournisseurs_classement_voir', label: 'Voir le classement des fournisseurs' },
    ],
  },
  {
    label: 'Chantiers BTP',
    codes: [
      { code: 'btp_voir', label: 'Voir les chantiers BTP' },
      { code: 'btp_gerer', label: 'Gérer les chantiers BTP' },
      { code: 'btp_reserve_creer', label: 'Noter une réserve BTP' },
      { code: 'btp_reserve_lever', label: 'Lever une réserve BTP' },
      { code: 'btp_rfi_repondre', label: 'Répondre à une question de chantier BTP' },
      { code: 'btp_visa_approuver', label: 'Approuver un visa BTP' },
      { code: 'btp_avenant_approuver', label: 'Approuver un avenant BTP' },
      { code: 'btp_dgd_finaliser', label: 'Finaliser le décompte définitif BTP' },
    ],
  },
  {
    label: 'Juridique',
    codes: [
      { code: 'juridique_voir', label: 'Voir les dossiers juridiques' },
      { code: 'juridique_gerer', label: 'Gérer les dossiers juridiques' },
      { code: 'juridique_gerer_mandats', label: 'Engager un avocat et ses honoraires' },
      { code: 'juridique_approuver_engagement', label: 'Approuver une dépense juridique' },
    ],
  },
  {
    label: 'Salles de données',
    codes: [
      { code: 'datarooms_voir', label: 'Voir les salles de données' },
      { code: 'datarooms_gerer', label: 'Gérer les salles de données' },
    ],
  },
  {
    label: 'Assurances',
    codes: [
      { code: 'assurances_voir', label: 'Voir les assurances' },
      { code: 'assurances_gerer', label: 'Gérer les assurances' },
    ],
  },
  {
    label: 'Douane',
    codes: [
      { code: 'douane_responsable', label: 'Gérer la douane' },
    ],
  },
  {
    label: 'Transport',
    codes: [
      { code: 'transport_responsable', label: 'Gérer le transport' },
    ],
  },
  {
    label: 'Réglages',
    codes: [
      { code: 'parametres_voir', label: 'Voir les réglages' },
      { code: 'parametres_modifier', label: 'Modifier les réglages' },
      { code: 'modules_gerer', label: 'Activer ou couper une application' },
      { code: 'integrations_gerer', label: "Gérer les clés d'accès et les connexions externes" },
      { code: 'localisation_gerer', label: 'Gérer les langues et les traductions' },
      { code: 'dsr_traiter', label: 'Traiter les demandes loi 09-08' },
      { code: 'peut_reinitialiser_demo', label: 'Réinitialiser la démonstration' },
      { code: 'fiabilite_voir', label: 'Voir les sauvegardes et la fiabilité' },
      { code: 'fiabilite_administration', label: 'Régler les sauvegardes et la fiabilité' },
      { code: 'adminops_entites_gerer', label: 'Gérer les entités de la société' },
      { code: 'adminops_sandbox_creer', label: "Créer un espace d'essai" },
      { code: 'adminops_config_package_exporter', label: 'Exporter la configuration' },
      { code: 'adminops_config_package_importer', label: 'Importer une configuration' },
      { code: 'adminops_licences_voir', label: 'Voir les licences' },
    ],
  },
  {
    label: 'Personnes et rôles',
    codes: [
      { code: 'users_voir', label: 'Voir les comptes des personnes' },
      { code: 'users_gerer', label: 'Gérer les comptes des personnes' },
      { code: 'roles_gerer', label: 'Gérer les rôles' },
      { code: 'journal_activite_voir', label: "Voir le journal d'activité" },
    ],
  },
  {
    label: 'Vues et corbeille',
    codes: [
      { code: 'ux_vue_partager_equipe', label: "Partager une vue à l'équipe" },
      { code: 'ux_vue_definir_defaut_role', label: "Choisir la vue de départ d'un rôle" },
      { code: 'ux_corbeille_consulter', label: 'Voir la corbeille' },
      { code: 'ux_corbeille_restaurer', label: 'Restaurer depuis la corbeille' },
      { code: 'ux_edition_masse_executer', label: 'Modifier plusieurs fiches à la fois' },
    ],
  },
  {
    label: 'Données sensibles',
    codes: [
      { code: 'prix_vente_voir', label: 'Voir les prix de vente' },
      { code: 'client_pii_voir', label: 'Voir les coordonnées des clients' },
      { code: 'prix_achat_voir', label: "Voir les prix d'achat et les marges" },
      { code: 'marge_voir', label: "Voir l'indicateur de marge" },
      { code: 'cpq_marge_voir', label: "Voir la marge d'une offre" },
      { code: 'ao_rentabilite_voir', label: "Voir la rentabilité d'un appel d'offres" },
      { code: 'cout_non_qualite_voir', label: 'Voir le coût des défauts de qualité' },
      { code: 'salaires_voir', label: 'Voir et modifier les salaires' },
    ],
  },
  {
    label: 'Direction',
    codes: [
      { code: 'passe_outre_directeur', label: 'Passer outre un gel (donné par un Directeur seulement)' },
    ],
  },
  {
    label: 'Dossiers visibles',
    codes: [
      { code: 'records_scope_soi', label: "Limiter à ses dossiers et à ceux des personnes encadrées" },
      { code: 'records_scope_equipe', label: 'Limiter aux dossiers de son équipe' },
      { code: 'records_scope_sous_arbre', label: 'Limiter aux dossiers de toutes les personnes sous sa responsabilité' },
    ],
  },
]

const NOMS = new Map(PERMISSION_GROUPS.flatMap((g) => g.codes.map((c) => [c.code, c.label])))
/** Le nom d'un droit, ou `undefined` : ni le portail ni la visibilité d'une application n'en ont. */
export const nomDuDroit = (code) => NOMS.get(code)

/* Ni un métier ni une page : la portée des dossiers, les données sensibles, le droit du Directeur. */
export const HORS_DOMAINES = new Set(['Direction', 'Dossiers visibles', 'Données sensibles'])
export const LECTURE = /^(?!taches_).*_(voir|view|consulter|consulter_tout)$/ // « Tâches » ouvre les siennes : on y écrit
export const enListe = (noms) => (noms.length > 1
  ? `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}` : noms[0])

/** Les domaines où un rôle agit, et ceux qu'il ne fait que lire. */
export function domainesDuRole(role) {
  const droits = new Set(role?.permissions ?? [])
  const agit = []
  const lit = []
  for (const { label, codes } of PERMISSION_GROUPS) {
    const tenus = codes.filter((c) => droits.has(c.code))
    if (tenus.length === 0 || HORS_DOMAINES.has(label)) continue
    if (tenus.every((c) => LECTURE.test(c.code))) lit.push(label)
    else agit.push(label)
  }
  return { agit, lit }
}

/** TR-23 — ce qu'ouvre un rôle, en une phrase tirée de ses droits réels. */
export function phraseDuRole(role) {
  const { agit, lit } = domainesDuRole(role)
  const phrases = []
  if (agit.length) phrases.push(`Travaille dans : ${enListe(agit)}.`)
  if (lit.length) phrases.push(`Lit seulement : ${enListe(lit)}.`)
  return phrases.join(' ') || "N'ouvre aucune application pour le moment."
}

/** Le rôle proposé d'office : le moins de droits, mais au moins un. Jamais un
 *  rôle de portail (il sert aux personnes extérieures). */
export const rolePlusLimite = (roles) => roles
  .filter((r) => r.permissions?.length > 0 && !r.nom.startsWith('Portail'))
  .reduce((a, b) => (a && a.permissions.length <= b.permissions.length ? a : b), null)
