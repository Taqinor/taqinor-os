import { useCallback, useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { errorMessageFrom } from '../../../lib/toast'
import { useConfirmDialog } from '../../../ui/confirm'
import { dateLongue } from './dates'

/* ACHT1902 — la confirmation de la date de pose par le client, lue sur
   GET chantiers/{id}/confirmation-date-pose/ (contrat
   chantier_confirmation_date_pose.json), et la coche du responsable pour une
   réponse reçue par TÉLÉPHONE. Le serveur dit l'état, qui peut cocher
   (`peut_confirmer`) et refuse en clair (la date a changé) : rien n'est décidé
   ici. Lecture refusée ou en panne : aucune ligne, jamais un état supposé.
   `actif` faux (compte sans ce droit de lecture) : aucune lecture, rien. */
export default function useConfirmationPose({ id, jourPose, onFait, actif = true }) {
  const { confirm } = useConfirmDialog()
  const [confirmation, setConfirmation] = useState(null)
  const [refus, setRefus] = useState(null)
  const [occupe, setOccupe] = useState(false)

  // Désactivé : l'état affiché est effacé pendant le rendu.
  if (!actif && (confirmation !== null || refus !== null)) {
    setConfirmation(null)
    setRefus(null)
  }

  const lire = useCallback(() => Promise.resolve()
    .then(() => installationsApi.getConfirmationDatePose(id))
    .then((r) => r?.data ?? null)
    .catch(() => null), [id])

  // `jourPose` : la date affichée par la fiche ; replanifiée, la réponse
  // donnée pour l'ancienne date ne compte plus, on relit.
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    lire().then((c) => { if (vivant) setConfirmation(c) })
    return () => { vivant = false }
  }, [lire, jourPose, actif])

  const confirmer = async () => {
    const date = confirmation?.date
    if (!date || occupe) return
    if (!(await confirm({
      title: 'Le client a confirmé au téléphone ?',
      description: `Vous notez que le client est d’accord pour la pose du ${dateLongue(date)}. Aucun message ne lui est envoyé.`,
      confirmLabel: 'Oui, il a confirmé',
      destructive: false,
    }))) return
    setOccupe(true)
    setRefus(null)
    try {
      const r = await installationsApi.confirmerDatePose(id, date)
      setConfirmation(r?.data ?? null)
      onFait?.()
    } catch (err) {
      setRefus(errorMessageFrom(err, 'La confirmation n’a pas pu être enregistrée. Réessayez.'))
      const relue = await lire()
      if (relue) setConfirmation(relue)
    } finally {
      setOccupe(false)
    }
  }

  return { confirmation: actif ? confirmation : null, confirmer, refus, occupe }
}
