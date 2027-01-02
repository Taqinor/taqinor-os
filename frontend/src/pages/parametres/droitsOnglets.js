// TP-68 (D-PP-41) — un onglet dont le serveur refuse la lecture à ce compte
// n'est pas proposé. Un onglet en partie lisible reste montré.
import { useSelector } from 'react-redux'
import { estSuperAdministrateur } from '../../hooks/estDirecteurDe'

// Codes du module « installations » (PERMISSION_MODULE, apps/roles) : listes
// lues par `LectureDuModule`, sans l'octroi `ventes_voir`.
const CODES_CHANTIERS = [
  'installation_voir', 'installation_gerer', 'installation_export',
  'intervention_gerer', 'technicien_assign', 'approuver_demande_achat',
]

/** `(cle) => booléen`. Palier admin et compte sans rôle fin : comme au serveur. */
export function useOngletVisible() {
  const auth = useSelector((s) => s.auth)
  const permissions = auth.permissions || []
  const sansRoleFin = !auth.role_nom && permissions.length === 0
  const superAdmin = estSuperAdministrateur(auth)
  // apps/publicapi : `HasPermissionOrLegacy('integrations_gerer')`.
  const integrations = superAdmin || !auth.role_nom || permissions.includes('integrations_gerer')
  // Checklists, étapes et photos de chantier : `LectureDuModule`.
  const chantiers = auth.role === 'admin' || sansRoleFin
    || permissions.some((c) => CODES_CHANTIERS.includes(c))
  const refuses = new Set([
    ...(integrations ? [] : ['api']),
    ...(chantiers ? [] : ['checklists', 'etapes_chantier', 'shotlist']),
  ])
  return (cle) => !refuses.has(cle)
}
