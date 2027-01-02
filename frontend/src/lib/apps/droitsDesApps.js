/* TR-58 — les droits qui ouvrent une application sur l'accueil : un rôle qui n'en porte aucun n'en voit
   pas la tuile, même si un écran secondaire de l'application n'est gardé par rien. Une application absente
   d'ici n'a aucun droit au registre (`PERMISSION_MODULE`) : sa tuile suit les seules entrées de son menu.
   Écran seulement : le serveur reste juge de chaque lecture. */
export const DROITS_DES_APPS = {
  stock: ['stock_', 'achats_', 'catalogue_', 'valider_dossier_fournisseur', 'emettre_carte_achat'],
  // Le technicien y ouvre son calendrier et la carte.
  crm: ['crm_', 'intervention_gerer'],
  sav: ['sav_', 'equipement_'],
  // Le technicien déclare sa collecte et suit le dossier réglementaire de son chantier.
  ventes: ['ventes_', 'encaisser', 'installation_', 'intervention_gerer'],
  // `ventes_voir` lit « Matériel » (`features/installations/gardesLecture.js`).
  installations: ['ventes_voir', 'installation_', 'intervention_gerer', 'technicien_assign', 'approuver_demande_achat'],
  ged: ['ged_'],
}

/** Le rôle porte-t-il un droit de cette application ? Vrai pour un compte sans rôle fin et pour un administrateur. */
export function roleOuvreApp(cle, permissions) {
  const droits = DROITS_DES_APPS[cle]
  if (!droits || !permissions?.length || permissions.includes('roles_gerer')) return true
  return permissions.some((code) => droits.some((d) => (d.endsWith('_') ? code.startsWith(d) : code === d)))
}
