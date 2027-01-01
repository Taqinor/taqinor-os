import { useContext, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import estDirecteurDe from '../../../hooks/estDirecteurDe'

const sansAbonnement = () => () => {}

// Ce compte règle-t-il lui-même les réglages de la société (administrateur ou
// Directeur) ? Le store est lu par son contexte, comme `useDroitMetier` : un
// rendu isolé sans store répond non et garde la phrase « par l'administrateur ».
export default function useRegleReglages() {
  const store = useContext(ReactReduxContext)?.store
  const auth = useSyncExternalStore(store?.subscribe ?? sansAbonnement,
    () => store?.getState().auth ?? null)
  return auth?.role === 'admin' || estDirecteurDe(auth)
}
