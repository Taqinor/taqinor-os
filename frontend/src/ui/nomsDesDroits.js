/* TP-30 — le nom, en clair, des droits qui gardent une page. La page « Accès
   refusé » nomme ainsi ce qui manque. Un droit utilisé par une route et absent
   d'ici fait échouer `ui/Forbidden.test.jsx`. */
export const NOMS_DES_DROITS = {
  achats_receptionner: 'Réceptionner les achats',
  calepinage_gerer: 'Gérer les calepinages',
  calepinage_voir: 'Voir les calepinages',
  crm_voir: 'Voir les leads et les clients',
  fiabilite_voir: 'Voir la fiabilité du service',
  installation_voir: 'Voir les chantiers',
  journal_activite_voir: 'Voir le journal d’activité',
  prix_achat_voir: 'Voir les prix d’achat',
  sav_voir: 'Voir le SAV',
  stock_magasin: 'Tenir le magasin',
  stock_voir: 'Voir le stock',
  taches_voir: 'Voir les tâches',
  users_gerer: 'Gérer les utilisateurs',
  ventes_creer: 'Créer des devis',
  ventes_voir: 'Voir les devis et les factures',
  visites_valider: 'Valider les visites',
  visites_voir: 'Voir les visites',
}
