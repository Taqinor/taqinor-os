import { createContext, useCallback, useContext } from 'react'
import { useSelector } from 'react-redux'
import { estAutoriseEntree } from '../../../router/moduleGating'

/* Ce que la coque du Stock offre à l'écran qu'elle enveloppe. Hors coque : `null`. */
export const ContexteStock = createContext(null)
export const useCoqueStock = () => useContext(ContexteStock)

/* « Cette entrée est-elle permise à ce lecteur ? », la même garde que le menu et le routeur. */
export function useEstPermise() {
  const role = useSelector((s) => s.auth?.role) || 'normal'
  const permissions = useSelector((s) => s.auth?.permissions)
  const roleNom = useSelector((s) => s.auth?.role_nom)
  return useCallback((entree) => estAutoriseEntree(entree, role, permissions, roleNom), [role, permissions, roleNom])
}
