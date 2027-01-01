import { useSelector } from 'react-redux'
import { useHasPermission, useHasRole } from '../../hooks/useHasPermission'

/* ADRG23/ADRG89 — un geste GED n'est offert qu'avec le code que sa route exige
   (`HasPermissionOrLegacy` : un compte hérité sans rôle fin suit son palier). */
export function useDroitGed(code) {
  const droit = useHasPermission(code)
  const palier = useHasRole(['admin', 'responsable'])
  const roleNom = useSelector((s) => s.auth.role_nom)
  return droit || (palier && !roleNom)
}
