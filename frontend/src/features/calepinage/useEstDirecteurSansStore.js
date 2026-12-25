import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'

const sansAbonnement = () => () => {}

/* ACAL2056 — le compte est-il Directeur ? MÊME règle que `hooks/useHasPermission.js::useEstDirecteur`
   (`core/passe_outre.py::est_directeur` : rôle fin portant `passe_outre_directeur`, sinon palier admin), mais lue
   par le CONTEXTE du store : hors <Provider> (rendu isolé) la réponse est « non », sans lever. Jamais une garde : le
   serveur décide, et son refus `passe_outre` ouvre le dialogue commun « Passer outre » (`lib/passeOutre.js`). */
export default function useEstDirecteurSansStore() {
  const store = useContext(ReactReduxContext)?.store
  const auth = useSyncExternalStore(store?.subscribe ?? sansAbonnement,
    () => (store ? store.getState().auth ?? null : undefined))
  if (!auth) return false
  if (auth.role_nom) return (auth.permissions || []).includes('passe_outre_directeur')
  return auth.role === 'admin'
}
