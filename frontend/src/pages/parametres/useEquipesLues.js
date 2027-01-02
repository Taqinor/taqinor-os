// TP-34 — lecture des équipes montrées par Leads et Avancé.
import { useCallback, useEffect, useState } from 'react'
import toutesLesPages from './toutesLesPages'

/** Lit toutes les équipes ; un échec reste à l'écran avec « Réessayer ». */
export default function useEquipesLues(lire) {
  const [equipes, setEquipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(null)
  const relire = useCallback(() => toutesLesPages(lire)
    .then((rows) => { setEquipes(rows); setEchec(null) })
    .catch((err) => setEchec(err))
    .finally(() => setLoading(false)), [lire])
  useEffect(() => { relire() }, [relire])
  return { equipes, loading, echec, relire }
}

const nomAssignable = (assignables, id) => {
  const u = assignables.find((x) => x.id === id)
  return u ? (u.nom || u.username) : null
}

/** Nom du responsable et des membres : servi par l'équipe, sinon cherché dans
 *  les personnes assignables ; à défaut, le nombre de membres. */
export function personnes(equipe, responsableId, responsableNom, assignables) {
  const ids = equipe.membres ?? []
  const noms = equipe.membres_noms
    ?? ids.map((id) => nomAssignable(assignables, id)).filter(Boolean)
  const nombre = equipe.nb_membres ?? ids.length
  return {
    responsable: responsableId
      ? (nomAssignable(assignables, responsableId) || responsableNom || 'défini')
      : 'aucun',
    membres: nombre === 0 ? 'aucun'
      : (noms.length === nombre ? noms.join(', ') : `${nombre} personne(s)`),
  }
}
