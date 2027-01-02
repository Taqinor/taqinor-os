import { useEffect, useState } from 'react'
import useEchecsLecture from './useEchecsLecture'

/* Chargement commun des pages Paramètres en lecture seule (Sauvegardes, État
   des dépendances, Rapport SLA, Limites & usage) : donnée, état de chargement,
   échec et relecture. `charger` renvoie la promesse axios ; `vide` remplace une
   réponse sans donnée. */
export default function useLectureSeule(charger, initial, vide) {
  const [data, setData] = useState(initial)
  const [loading, setLoading] = useState(true)
  const [echecs, suivre] = useEchecsLecture()

  const lire = () => suivre('page', charger().then((r) => setData(r.data ?? vide)))
    .finally(() => setLoading(false))

  useEffect(() => {
    lire()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chargement au montage seulement (D-ENF22)
  }, [])

  const relire = () => { setLoading(true); lire() }

  return { data, loading, erreur: echecs.page, relire }
}
