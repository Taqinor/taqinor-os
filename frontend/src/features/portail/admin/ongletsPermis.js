// BUR-2 — la règle de lecture du serveur, onglet par onglet (`apps/portail/views.py`,
// `permission_module` ; codes : `PERMISSION_MODULE`, apps/roles/permissions_registre.py) :
// un onglet que le serveur refuse n'est pas montré, au lieu d'un « Réessayez » sans issue.
const MODULE = {
  crm: (c) => c.startsWith('crm_'),
  ventes: (c) => c.startsWith('ventes_') || c === 'encaisser',
  sav: (c) => c.startsWith('sav_') || c.startsWith('equipement_'),
  installations: (c) => c.startsWith('installation_')
    || ['intervention_gerer', 'technicien_assign', 'approuver_demande_achat'].includes(c),
}
const ONGLETS = {
  'a-traiter': null, comptes: 'crm', 'liens-envoyes': 'ventes', activite: 'ventes', 'acceptations-devis': 'ventes', 'paiements-facture': 'ventes',
  'documents-client': 'crm', 'jalons-chantier': 'installations', 'demandes-ticket': 'sav',
}

// `LiensEnvoyesView` et `ActiviteClientsView` demandent en plus `ventes_voir`.
export function ongletsPermis(auth) {
  const permissions = auth?.permissions ?? []
  const tout = auth?.role === 'admin' || (!auth?.role_nom && permissions.length === 0)
  // MATIN-1 — « À traiter » tait ce qu'on ne peut pas lire : il suffit d'en lire une partie.
  const lit = (o) => (o === 'a-traiter'
    ? ['ventes_voir', 'sav_voir', 'crm_voir'].some((c) => permissions.includes(c))
    : permissions.some(MODULE[ONGLETS[o]]) && (!['liens-envoyes', 'activite'].includes(o) || permissions.includes('ventes_voir')))
  return Object.keys(ONGLETS).filter((o) => tout || lit(o))
}
