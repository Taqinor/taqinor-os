// TP-25 — qui voit quoi dans la famille « État du système » : la même règle que
// le menu de l'application et la garde de route (`estAutoriseEntree`), lue sur
// la route déclarée dans `module.config` — aucune liste de rôles recopiée ici.
import { useSelector } from 'react-redux'
import configParametres from '../../features/parametres/module.config'
import { estAutoriseEntree } from '../../router/moduleGating'
import { PAGES_CONSULTATION, PAGES_REGLAGES } from './rechercheReglages'

function usePagesPermises(pages) {
  const role = useSelector((s) => s.auth.role)
  const permissions = useSelector((s) => s.auth.permissions)
  const roleNom = useSelector((s) => s.auth.role_nom)
  const entrees = [...configParametres.routes, ...configParametres.nav.items]
  return pages.filter(({ to, pourTous }) => pourTous || estAutoriseEntree(
    entrees.find((e) => (e.path ?? e.to) === to), role, permissions, roleNom,
  ))
}

export const usePagesConsultation = () => usePagesPermises(PAGES_CONSULTATION)
/** Les pages de réglages hors menu que la recherche peut proposer. */
export const usePagesReglages = () => usePagesPermises(PAGES_REGLAGES)
