import { useState } from 'react'
import { messageErreurBlob, openPdfInGesture } from '../../../../utils/pdfBlob'
import { bonDePose } from '../../commun/api'

/* L'onglet s'ouvre dans le geste (Safari), le PDF y arrive ensuite ; un échec se dit sous l'en-tête de la pose. */
export default function useBonDePose(ligne) {
  const [message, setMessage] = useState(null)
  const ouvrir = async () => {
    const attente = openPdfInGesture()
    setMessage(null)
    const jour = ligne.date.slice(0, 10)
    try {
      const r = await bonDePose(ligne.installation.id, jour)
      if (!attente.deliver(new Blob([r.data], { type: 'application/pdf' }), `bon-de-pose-${ligne.installation.reference}-${jour}.pdf`)) {
        setMessage('Ouverture bloquée par le navigateur.')
      }
    } catch (err) {
      attente.win?.close()
      setMessage(await messageErreurBlob(err, { fallback: "Le bon de pose n'a pas été préparé. Réessayez." }))
    }
  }
  return { message, ouvrir }
}
