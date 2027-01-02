import { useCallback, useContext } from 'react'
import { ReactReduxContext } from 'react-redux'
import { moduleConfigs } from '../../../router/moduleRoutes'
import { estAutoriseEntree } from '../../../router/moduleGating'

/* Une activité peut porter sur une fiche dont la page est fermée à ce compte (un technicien et un lead) : la toucher
   menait à « Accès refusé (403) ». On rejoue la garde de SA route, celle du routeur. Une adresse sans garde connue, ou un
   compte dont les droits ne sont pas encore servis, reste ouvert : le routeur tranche. */
export default function usePeutOuvrirLien() {
  const store = useContext(ReactReduxContext)?.store
  return useCallback((lien) => {
    const { role, permissions, role_nom: roleNom } = store?.getState().auth ?? {}
    const chemin = lien?.split(/[?#]/)[0]
    const route = role && moduleConfigs.flatMap((c) => c.routes ?? []).find((r) => r.path === chemin)
    return !route?.roles || estAutoriseEntree(route, role, permissions, roleNom)
  }, [store])
}
