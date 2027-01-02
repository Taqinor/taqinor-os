// Ce que la fiche de côté lit en plus de la ligne : la vente entière, les relances et
// l'historique. Relu quand la facture de la liste est relue ou sur demande.
import { useCallback, useEffect, useState } from 'react'
import ventesApi from '../../../api/ventesApi'
import api from '../../../api/axios'
import { frenchError } from '../../../lib/frenchError'
import { todayLocalIso } from '../../../lib/dateLocale.js'

const enListe = (reponse) => (Array.isArray(reponse?.data) ? reponse.data : [])

/** Dernière relance : `preparee` tant que personne n'a confirmé l'envoi (V-F-02). */
export function derniereRelance(relances, historique) {
  const jour = (instant) => todayLocalIso(new Date(instant))
  const preparees = historique
    .filter((a) => String(a.body || '').startsWith('Lien WhatsApp (rappel)') && a.created_at)
    .map((a) => jour(a.created_at)).sort()
  const envoyees = [...relances].sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const preparee = preparees.at(-1)
  const envoyee = envoyees.at(-1)
  if (preparee && (!envoyee || preparee > envoyee.date)) return { etat: 'preparee', date: preparee }
  return envoyee ? { etat: 'envoyee', date: envoyee.date, niveau: envoyee.niveau_nom || '' } : null
}

export default function useFicheFacture(facture) {
  const [lu, setLu] = useState({ id: null })
  const [tour, setTour] = useState(0)
  const relireFiche = useCallback(() => setTour((n) => n + 1), [])
  useEffect(() => {
    let vivant = true
    const { id } = facture
    Promise.all([
      ventesApi.getFacture(id),
      ventesApi.getRelancesFacture(id),
      api.get(`/ventes/factures/${id}/historique/`),
    ]).then(([detail, relances, historique]) => {
      if (vivant) setLu({ id, detail: detail?.data ?? {}, relances: enListe(relances), historique: enListe(historique) })
    }).catch((err) => {
      if (vivant) setLu({ id, erreur: frenchError(err, 'Le détail de cette facture n’a pas pu être lu.') })
    })
    return () => { vivant = false }
  }, [facture, tour])
  return { fiche: lu.id === facture.id ? lu : null, relireFiche }
}
