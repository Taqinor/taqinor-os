// TP-68 (D-PP-41) — un onglet dont le serveur refuse la lecture à ce compte
// n'est pas proposé. Un onglet en partie lisible reste montré.
// TP-67 (D-PP-40) — de même pour un onglet dont tout le contenu vient d'un module
// désactivé (404 serveur). État non lu ou en échec : liste vide, tout est montré.
import { useSelector } from 'react-redux'
import estDirecteurDe, { estSuperAdministrateur } from '../../hooks/estDirecteurDe'
import { isModuleDisabled, selectModulesDesactives } from '../../router/moduleGating'

// Onglet → module dont TOUT son contenu dépend. Les onglets mixtes n'y sont pas.
const MODULE_DE_L_ONGLET = {
  stock: 'stock',
  monitoring: 'monitoring',
  checklists: 'installations',
  etapes_chantier: 'installations',
  shotlist: 'installations',
  kits: 'outillage',
  automatisations: 'automation',
  notifications: 'notifications',
}

// Codes du module « installations » (PERMISSION_MODULE, apps/roles) : listes
// lues par `LectureDuModule`, sans l'octroi `ventes_voir`.
export const CODES_CHANTIERS = [
  'installation_voir', 'installation_gerer', 'installation_export',
  'intervention_gerer', 'technicien_assign', 'approuver_demande_achat',
]

/** `(cle) => booléen`. Palier admin et compte sans rôle fin : comme au serveur. */
export function useOngletVisible() {
  const auth = useSelector((s) => s.auth)
  const desactives = useSelector(selectModulesDesactives)
  const permissions = auth.permissions || []
  const sansRoleFin = !auth.role_nom && permissions.length === 0
  const superAdmin = estSuperAdministrateur(auth)
  // apps/publicapi : `HasPermissionOrLegacy('integrations_gerer')`.
  const integrations = superAdmin || !auth.role_nom || permissions.includes('integrations_gerer')
  // Checklists, étapes, photos, consignes et kits d'outillage : `LectureDuModule`.
  const chantiers = auth.role === 'admin' || sansRoleFin
    || permissions.some((c) => CODES_CHANTIERS.includes(c))
  const refuses = new Set([
    ...(integrations ? [] : ['api']),
    ...(chantiers ? [] : ['checklists', 'etapes_chantier', 'shotlist', 'securite', 'kits']),
    // Catalogue des modules : administrateur seulement.
    ...(auth.role === 'admin' || superAdmin ? [] : ['applications']),
    // REP-5 — `core/exports_directeur.py` : le Directeur seul.
    ...(estDirecteurDe(auth) ? [] : ['exports_planifies']),
  ])
  return (cle) => !refuses.has(cle)
    && !isModuleDisabled(desactives, MODULE_DE_L_ONGLET[cle])
}
