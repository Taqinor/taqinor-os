import { useContext } from 'react'
import { ReactReduxContext } from 'react-redux'

// Même palier que la route `/sav/parametres` (`features/sav/module.config.jsx`) :
// pas de lien vers une page que le compte ne peut pas ouvrir. Store lu par son
// contexte, comme `useDroitMetier` : sans <Provider>, le geste reste visible.
export default function useOuvreReglages() {
  const store = useContext(ReactReduxContext)?.store
  return !store || ['responsable', 'admin'].includes(store.getState().auth?.role)
}
