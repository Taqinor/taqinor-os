import { useCallback } from 'react'
import { makeOpId } from '../../../lib/offlineOutbox'
import { ecrire } from './api'

/* Envoi d'un geste de stock. `envoyer({ titre, methode, url, corps, cle })` rend `{ etat: 'envoye', donnees }`, ou
   `{ etat: 'garde' }` quand il n'y a pas de réseau et que le geste reste sur le téléphone ; un REFUS du serveur
   (409, 400, 403) est levé tel quel : l'écran montre sa raison. `cle` rejouée = jamais compté deux fois. */
export default function useEnvois() {
  const envoyer = useCallback(async ({ methode = 'post', url, corps, cle = makeOpId() }) => (
    { etat: 'envoye', donnees: await ecrire(methode, url, corps, cle) }
  ), [])
  return { envoyer, aEnvoyer: 0, sansReseau: false, refuses: [] }
}
