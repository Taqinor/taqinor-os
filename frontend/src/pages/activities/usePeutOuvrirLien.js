import { useCallback } from 'react'
import { useSelector } from 'react-redux'
import { moduleConfigs } from '../../router/moduleRoutes'
import { estAutoriseEntree } from '../../router/moduleGating'

const ROUTES = moduleConfigs.flatMap((c) => c.routes ?? [])

/* Une activité peut porter sur une fiche dont la page est fermée à ce compte (un technicien et un lead) : « Ouvrir » l'y
   menait à « Accès refusé (403) ». On rejoue la garde de SA route, celle du routeur ; une adresse sans garde reste ouverte. */
export default function usePeutOuvrirLien() {
  const role = useSelector((s) => s.auth.role) || 'normal'
  const permissions = useSelector((s) => s.auth.permissions)
  const roleNom = useSelector((s) => s.auth.role_nom)
  return useCallback((lien) => {
    const route = ROUTES.find((r) => r.path === lien?.split(/[?#]/)[0])
    return !route?.roles || estAutoriseEntree(route, role, permissions, roleNom)
  }, [role, permissions, roleNom])
}
