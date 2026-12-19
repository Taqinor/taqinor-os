import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'

// C2 — la règle de `useCanLireVentes` (hooks/useHasPermission.js), lue par le
// CONTEXTE du store (comme `useDroitMetier`) : un rendu isolé sans <Provider>
// ne lève pas ; le serveur ne sert déjà le geste de vente qu'avec les montants.
const sansAbonnement = () => () => {}
function usePeutLireVentes() {
  const store = useContext(ReactReduxContext)?.store
  const auth = useSyncExternalStore(store?.subscribe ?? sansAbonnement,
    () => (store ? store.getState().auth ?? null : undefined))
  if (auth === undefined) return true
  const permissions = auth?.permissions || []
  if (auth?.role === 'admin') return true
  if (!auth?.role_nom && permissions.length === 0) return true
  return permissions.some((c) => typeof c === 'string' && (c.startsWith('ventes_') || c === 'encaisser'))
}

export default usePeutLireVentes
