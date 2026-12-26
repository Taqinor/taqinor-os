import { useContext, useEffect, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import { abandonner, brancher, envoyer, lireEtat, observer, rejouer } from './fileEnvois'

/* Envoi d'un geste de stock. `envoyer({ titre, methode, url, corps, cle })` rend `{ etat: 'envoye', donnees }`, ou
   `{ etat: 'garde' }` quand il n'y a pas de réseau et que le geste reste sur le téléphone ; un REFUS du serveur
   (409, 400, 403) est levé tel quel : l'écran montre sa raison. `cle` rejouée = jamais compté deux fois.
   `refuses` : gestes gardés puis refusés, `{ cle, titre, raison, url, corps }`. La file : `fileEnvois.js`. */
export default function useEnvois() {
  const store = useContext(ReactReduxContext)?.store
  useEffect(() => brancher(store), [store])
  const etat = useSyncExternalStore(observer, lireEtat)
  return { ...etat, envoyer, rejouer, abandonner }
}
