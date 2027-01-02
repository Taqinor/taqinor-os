import { useState } from 'react'
import gedApi from '../../api/gedApi'
import { toast } from '../../ui'
import { annonceAnnulable } from '../../components/annonceAnnulable'
import { toastSiMuet } from './listesGed'

/** Pose le lien d'un document à une fiche ; `fini()` seulement s'il est posé. */
export default function useLier(fini) {
  const [envoi, setEnvoi] = useState(false)
  const lier = async (document, model, fiche) => {
    setEnvoi(true)
    try {
      const { data, status } = await gedApi.createLien({ document: document.id, model, id: fiche.id })
      const message = `« ${document.nom} » est lié à ${fiche.label}.`
      // Seul le lien que ce geste vient de poser se défait : un lien déjà là reste.
      if (status === 201 && data?.id) {
        annonceAnnulable(message, () => gedApi.deleteLien(data.id).then(fini)
          .catch((err) => toastSiMuet(err, 'Le lien n’a pas pu être défait.')))
      } else toast.success(message)
      await fini()
    } catch (err) {
      toastSiMuet(err, 'Le document n’a pas pu être lié.')
    } finally { setEnvoi(false) }
  }
  return [lier, envoi]
}
