// L5F-247 — la recherche porte sur les leads LUS : tant que toutes les pages ne
// sont pas arrivées, on demande aussi au serveur, et ce qu'il trouve rejoint la
// liste. Rend vrai tant que rien trouvé ne veut rien dire (« Recherche… »).
import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { chercherLeadsServeur } from '../../../features/crm/store/crmSlice'

// Le champ a déjà attendu la fin de la frappe (150 ms, FilterBar) : en rattendre 300 doublait le
// délai. Ce court répit évite une demande de trop quand la liste finit aussitôt.
const ATTENTE_MS = 50
const MIN_CARACTERES = 2

export default function useRechercheServeur({ q }) {
  const dispatch = useDispatch()
  const enVol = useSelector((s) => Boolean(s.crm?.fetchLeadsInFlight))
  // La liste affichée est celle qui arrive : avant sa première page, rien à rejoindre.
  const commencee = useSelector((s) => s.crm?.leadsParams != null && s.crm.leadsParams === s.crm.fetchLeadsParams)
  const texte = (q ?? '').trim()
  const utile = enVol && commencee && texte.length >= MIN_CARACTERES
  useEffect(() => {
    if (!utile) return undefined
    const abandon = new AbortController()
    const attente = setTimeout(() => dispatch(chercherLeadsServeur(texte, abandon.signal)), ATTENTE_MS)
    return () => { clearTimeout(attente); abandon.abort() }
  }, [dispatch, texte, utile])
  return enVol && texte !== ''
}
