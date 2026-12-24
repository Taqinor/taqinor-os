import { useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { messageRefus } from './refusServeur'

/* Le geste « Restaurer le dossier » d'un calepinage archivé : la restauration, puis la relecture demandée par
   l'appelant. Le refus du serveur est rendu tel quel. */
export default function useRestaurerDossier(calepinageId, relire = null) {
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState('')

  const restaurer = async () => {
    setEnCours(true)
    setRefus('')
    try {
      await calepinageApi.calepinages.restaurerCorbeille(calepinageId)
      await relire?.()
    } catch (erreur) {
      setRefus(messageRefus(erreur, 'Le dossier n’a pas été restauré. Réessayez.'))
    } finally {
      setEnCours(false)
    }
  }

  return { restaurer, enCours, refus }
}
