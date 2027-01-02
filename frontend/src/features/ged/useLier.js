import { useState } from 'react'
import gedApi from '../../api/gedApi'
import { toast } from '../../ui'
import { toastSiMuet } from './listesGed'

/** Pose le lien d'un document à une fiche ; `fini()` seulement s'il est posé. */
export default function useLier(fini) {
  const [envoi, setEnvoi] = useState(false)
  const lier = async (document, model, fiche) => {
    setEnvoi(true)
    try {
      await gedApi.createLien({ document: document.id, model, id: fiche.id })
      toast.success(`« ${document.nom} » est lié à ${fiche.label}.`)
      await fini()
    } catch (err) {
      toastSiMuet(err, 'Le document n’a pas pu être lié.')
    } finally { setEnvoi(false) }
  }
  return [lier, envoi]
}
