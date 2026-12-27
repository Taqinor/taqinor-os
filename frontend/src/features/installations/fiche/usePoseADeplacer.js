import { useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'

/* FID6-3 — Aujourd'hui dit « Pose jeudi à déplacer, Équipe Hamza indisponible » :
   la fiche ne fait pas confirmer au client une date qu'il faut changer. La ligne
   d'Aujourd'hui (seule source) est lue quand la fiche s'apprête à offrir le rappel.
   Lecture en échec : la prochaine action servie reste telle quelle. */
const GENRES = { pose_a_deplacer: 'Replanifier et prévenir', conflit: 'Régler le conflit au planning' }

export default function usePoseADeplacer({ id, actif }) {
  const [lu, setLu] = useState(null)
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    Promise.resolve().then(() => installationsApi.getChantiersAujourdhui())
      .then((r) => (r?.data?.a_regler ?? []).find((l) => GENRES[l.genre]
        && (l.installation_id === id || (l.installation_ids ?? []).includes(id))) ?? null)
      .catch(() => null)
      .then((ligne) => { if (vivant) setLu({ id, ligne }) })
    return () => { vivant = false }
  }, [id, actif])
  const ligne = actif && lu?.id === id ? lu.ligne : null
  return {
    enCours: actif && lu?.id !== id,
    action: ligne && { cle: 'deplacer_pose', libelle: GENRES[ligne.genre], detail: ligne.detail, geste: 'ouvrir_planning', jour: ligne.conflit?.date },
  }
}
