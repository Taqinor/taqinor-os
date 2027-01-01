// L5F-213 — « Relancer la cadence » : UN appel et UNE lecture du refus, employés
// par la section Suivi commercial et par le menu « ⋯ » de la fiche.
//
// CAD51 — relancer une cadence PLUS prioritaire ARRÊTE celle en cours : le
// serveur refuse (409) tant que ce n'est pas confirmé, et renvoie ce qui serait
// perdu (`remplacement`). CAD55 — « Après devis » cite le devis envoyé du lead :
// plusieurs → « lequel ? » (`devis_a_choisir`) ; aucun → `sans_devis`.
// Toutes les questions arrivent dans UN 409 et repartent ensemble.
// Contrat : apps/crm/contract_samples/lead_relance_initialiser.json.
import { useState } from 'react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui/confirm'
import { getApiError } from '../../../lib/apiError'

const ECHEC = 'Relance de la cadence impossible.'

export default function useRelanceCadence({ leadId, cadence, onRelancee }) {
  const [busy, setBusy] = useState(false)
  const [questions, setQuestions] = useState(null)
  const [motifRemplacement, setMotifRemplacement] = useState('')
  const [devisChoisi, setDevisChoisi] = useState('')
  const [erreurs, setErreurs] = useState({})

  const fermerQuestions = () => {
    setQuestions(null)
    setMotifRemplacement('')
    setDevisChoisi('')
    setErreurs({})
  }

  // Rend `{ questions: true }`, `{ erreurs }` (400 qui nomme un champ) ou `{}`.
  const relancer = async (reponses = {}) => {
    setBusy(true)
    setErreurs({})
    try {
      await crmApi.initialiserRelance(leadId, { cadence, ...reponses }, { suppressErrorToast: true })
      toast.success('Cadence relancée.')
      fermerQuestions()
      onRelancee?.()
    } catch (err) {
      const data = err?.response?.data
      const aDesQuestions = !!(data && (data.remplacement || data.devis_a_choisir || data.sans_devis))
      if (err?.response?.status === 409 && aDesQuestions) {
        // Les textes qui NOMMENT ce qui se passera viennent du serveur.
        setQuestions({
          leadId,
          remplacement: data.remplacement ?? null,
          messageRemplacement: data.erreurs?.confirmer_remplacement?.[0] ?? '',
          devisAChoisir: data.devis_a_choisir ?? null,
          sansDevis: !!data.sans_devis,
          messageDevis: data.erreurs?.devis?.[0] ?? '',
        })
        if (data.devis_a_choisir) setDevisChoisi(String(data.devis_a_choisir.propose))
        return { questions: true }
      }
      if (data?.erreurs) {
        setErreurs(data.erreurs)
        return { erreurs: data.erreurs }
      }
      toast.error(getApiError(err, ECHEC).message)
    } finally {
      setBusy(false)
    }
    return {}
  }

  // Une question posée pour un autre lead ne s'affiche (ni ne se confirme) jamais.
  const question = questions?.leadId === leadId ? questions : null

  const confirmer = () => {
    const reponses = {}
    if (question.remplacement) {
      reponses.confirmer_remplacement = true
      reponses.motif = motifRemplacement.trim()
    }
    if (question.devisAChoisir) reponses.devis = Number(devisChoisi)
    if (question.sansDevis) reponses.sans_devis_confirme = true
    return relancer(reponses)
  }

  return {
    busy, setBusy, questions: question, erreurs,
    motifRemplacement, setMotifRemplacement, devisChoisi, setDevisChoisi,
    relancer, confirmer, fermerQuestions,
  }
}
