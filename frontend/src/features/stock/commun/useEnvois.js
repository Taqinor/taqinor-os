import { useCallback, useContext, useEffect, useRef, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import { makeOpId } from '../../../lib/offlineOutbox'
import { ecrire } from './api'
import { abandonner, brancher, detacher, envoyer, lireEtat, observer, rejouer } from './fileEnvois'

/* Un geste qui engage un tiers (courriel au fournisseur, « envoyée »), ou dont l'écran a besoin de la réponse pour
   continuer (créer un bon, un comptage), ne se garde JAMAIS : `gardable: false` l'envoie tout de suite et lève la panne
   comme un refus. Il ne rend donc que `{ etat: 'envoye' }`. */
const partir = async (geste) => {
  const { gardable = true, ...reste } = geste
  if (gardable) return envoyer(reste)
  const { methode = 'post', url, corps, cle } = reste
  return { etat: 'envoye', donnees: await ecrire(methode, url, corps, cle ?? makeOpId()) }
}

/* Envoi d'un geste de stock. `envoyer({ titre, methode, url, corps, cle })` rend `{ etat: 'envoye', donnees }`, ou
   `{ etat: 'garde' }` quand il n'y a pas de réseau et que le geste reste sur le téléphone ; un REFUS du serveur
   (409, 400, 403) est levé tel quel : l'écran montre sa raison. `cle` rejouée = jamais compté deux fois.
   `refuses` : gestes gardés puis refusés, `{ cle, titre, raison, url, corps }`. La file : `fileEnvois.js`. */
export default function useEnvois() {
  const store = useContext(ReactReduxContext)?.store
  useEffect(() => brancher(store), [store])
  const etat = useSyncExternalStore(observer, lireEtat)
  const attendues = useRef(new Set())
  const parti = useRef(false)
  useEffect(() => {
    parti.current = false
    const cles = attendues.current
    return () => { parti.current = true; cles.forEach(detacher) }
  }, [])
  const suivi = useCallback((geste) => {
    const cle = geste.cle ?? makeOpId()
    attendues.current.add(cle)
    const reponse = partir({ ...geste, cle })
    if (parti.current) detacher(cle) // le geste suivant d'un envoi en plusieurs, l'écran déjà quitté
    return reponse.finally(() => attendues.current.delete(cle))
  }, [])
  return { ...etat, envoyer: suivi, rejouer, abandonner }
}
