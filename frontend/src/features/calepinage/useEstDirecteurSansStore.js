import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import estDirecteurDe from '../../hooks/estDirecteurDe'

const sansAbonnement = () => () => {}

/* ACAL2056 — le compte est-il Directeur ? MÊME règle que `hooks/useHasPermission.js::useEstDirecteur`
   (`hooks/estDirecteurDe.js`, écrite une fois : le super-administrateur compte toujours, D-CHL5-95), mais lue
   par le CONTEXTE du store : hors <Provider> (rendu isolé) la réponse est « non », sans lever. Jamais une garde : le
   serveur décide, et son refus `passe_outre` ouvre le dialogue commun « Passer outre » (`lib/passeOutre.js`). */
export default function useEstDirecteurSansStore() {
  const store = useContext(ReactReduxContext)?.store
  return estDirecteurDe(useSyncExternalStore(store?.subscribe ?? sansAbonnement,
    () => (store ? store.getState().auth ?? null : undefined)))
}
