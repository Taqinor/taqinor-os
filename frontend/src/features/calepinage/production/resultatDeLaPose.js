import { useEffect, useState } from 'react'
import useResource from '../../../hooks/useResource'
import { ecouterResultat, relireResultatPartage, sourceCourante, usePoseModifiee } from '../atelier/simulationFraiche'

/* UN-CHIFFRE-PROD (rejeu 4, N4) — LA lecture de `resultat/` des écrans de production : la lecture partagée (ACAL2075) et la
   dernière publication (N12), chacune rangée sous la version de la pose pour laquelle elle est arrivée (`sourceCourante`).
   Après un enregistrement, la version change : la réponse tenue est celle de la pose d'avant, ses chiffres ne sont plus lus
   (`depasse`), pendant la relecture comme après son échec. */
export default function useResultatDeLaPose(calepinageId, options) {
  // La fin de « modifications non enregistrées » redessine l'écran une fois la nouvelle version déclarée.
  usePoseModifiee(calepinageId)
  const version = sourceCourante(calepinageId)
  const lecture = useResource(
    () => relireResultatPartage(calepinageId)
      .then((r) => ({ data: r?.data, version: sourceCourante(calepinageId) })),
    calepinageId, { enabled: Boolean(calepinageId), ...options },
  )
  const [publie, setPublie] = useState(null)
  useEffect(() => ecouterResultat(calepinageId,
    (d) => setPublie({ id: calepinageId, data: d, version: sourceCourante(calepinageId) })), [calepinageId])
  const recu = publie?.id === calepinageId && publie.data ? publie : lecture.data
  const depasse = recu != null && recu.version !== version
  const { refetch } = lecture
  useEffect(() => { if (depasse) refetch() }, [depasse, version, refetch])
  return { ...lecture, data: depasse ? null : recu?.data ?? null, depasse }
}
