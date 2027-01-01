// TP-25 — qui voit quoi dans la famille « État du système » : la même règle que
// le menu de l'application et la garde de route (`estAutoriseEntree`), lue sur
// la route déclarée dans `module.config` — aucune liste de rôles recopiée ici.
import { useSelector } from 'react-redux'
import configParametres from '../../features/parametres/module.config'
import { estAutoriseEntree } from '../../router/moduleGating'
import { PAGES_CONSULTATION } from './peConstants'

export function usePagesConsultation() {
  const role = useSelector((s) => s.auth.role)
  const permissions = useSelector((s) => s.auth.permissions)
  const roleNom = useSelector((s) => s.auth.role_nom)
  return PAGES_CONSULTATION.filter(({ to }) => estAutoriseEntree(
    configParametres.routes.find((r) => r.path === to), role, permissions, roleNom,
  ))
}
