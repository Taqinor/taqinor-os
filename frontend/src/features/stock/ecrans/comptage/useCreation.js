import { useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { adresses, ecrire } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import { lieu } from '../../commun/mots'

/* Créer une feuille de comptage. Le serveur ne lit pas encore la clé du geste sur cette route : la création ne
   passe donc JAMAIS par la file du téléphone (un envoi rejoué ferait deux feuilles) et n'est pas proposée sans réseau. */
export default function useCreation() {
  const { sansReseau } = useEnvois()
  const [envoi, setEnvoi] = useState(false)
  const [refus, setRefus] = useState(null)
  const creer = async (l) => {
    setEnvoi(true)
    setRefus(null)
    try {
      return (await ecrire('post', adresses.comptages, { emplacement: l.id, intitule: lieu(l.nom) })).id
    } catch (e) {
      setRefus(frenchError(e, "Le comptage n'a pas été créé."))
      return null
    } finally {
      setEnvoi(false)
    }
  }
  return { creer, envoi, refus, horsLigne: sansReseau, oublier: () => setRefus(null) }
}
