// Modification de l'échéance d'une facture émise, depuis sa fiche.
import { useState } from 'react'
import ventesApi from '../../../api/ventesApi'
import { frenchError } from '../../../lib/frenchError'
import { toast } from '../../../ui'

export default function useEcheanceFacture(relire) {
  const [echeanceEditId, setEcheanceEditId] = useState(null)
  const [echeanceValue, setEcheanceValue] = useState('')
  const [echeanceSaving, setEcheanceSaving] = useState(false)
  const startEditEcheance = (f) => {
    setEcheanceEditId(f.id)
    setEcheanceValue(f.date_echeance ?? '')
  }
  const saveEcheance = async (f) => {
    setEcheanceSaving(true)
    try {
      await ventesApi.patchFacture(f.id, { date_echeance: echeanceValue || null })
      setEcheanceEditId(null)
      relire()
    } catch (err) {
      toast.error(frenchError(err, 'Mise à jour de l’échéance impossible.'))
    } finally {
      setEcheanceSaving(false)
    }
  }
  return { echeanceEditId, setEcheanceEditId, echeanceValue, setEcheanceValue, echeanceSaving, startEditEcheance, saveEcheance }
}
