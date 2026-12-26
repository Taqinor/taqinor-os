import { useRef, useState } from 'react'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { frenchError } from '../../../../lib/frenchError'
import { adresses } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import { lieu } from '../../commun/mots'

const SANS_REPONSE = 'Pas de réponse du serveur. Réessayez avec le réseau.'

/* Créer une feuille de comptage, par la route d'envoi commune (une clé stable par lieu). Jamais hors ligne : la
   suite a besoin de l'identifiant rendu. Un geste resté sans réponse est retiré de la file ; la clé reste, donc un
   nouvel appui ne fait pas deux feuilles. */
export default function useCreation() {
  const { sansReseau, envoyer, abandonner } = useEnvois()
  const [envoi, setEnvoi] = useState(false)
  const [refus, setRefus] = useState(null)
  const cles = useRef(new Map())
  const creer = async (l) => {
    if (!cles.current.has(l.id)) cles.current.set(l.id, makeOpId())
    const cle = cles.current.get(l.id)
    setEnvoi(true)
    setRefus(null)
    try {
      const rendu = await envoyer({ titre: `Comptage : ${lieu(l.nom)}`, url: adresses.comptages, cle, corps: { emplacement: l.id, intitule: lieu(l.nom) } })
      if (rendu.etat !== 'envoye') {
        await abandonner(cle)
        setRefus(SANS_REPONSE)
        return null
      }
      cles.current.delete(l.id)
      return rendu.donnees.id
    } catch (e) {
      setRefus(frenchError(e, "Le comptage n'a pas été créé."))
      return null
    } finally {
      setEnvoi(false)
    }
  }
  return { creer, envoi, refus, horsLigne: sansReseau, oublier: () => setRefus(null) }
}
