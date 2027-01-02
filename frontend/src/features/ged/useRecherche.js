// DT-42 — la recherche de la bibliothèque : ses critères, et ce qu'ils trouvent.
import { useCallback, useEffect, useState } from 'react'
import gedApi from '../../api/gedApi'
import { normalizeQuery } from './search.js'

export const AUCUN = { q: '', client: null, type: '', depuis: '', jusqua: '', tag: null }

/** Ce que le serveur reçoit ; `null` si rien n'est demandé. */
export function demande({ q, client, type, depuis, jusqua, tag }) {
  const posees = Object.entries({
    q: normalizeQuery(q), client: client?.id, type, depuis, jusqua, tag: tag?.id,
  }).filter(([, valeur]) => valeur)
  return posees.length ? Object.fromEntries(posees) : null
}

const RIEN = { cle: null, pieces: [], total: 0, echec: false }

/** `{criteres, changer(partie), effacer, active, lecture, lu, relire}` : la
    recherche suit la frappe ; une réponse en retard ne remplace jamais l'écran. */
export default function useRecherche() {
  const [criteres, setCriteres] = useState(AUCUN)
  const [lu, setLu] = useState(RIEN)
  const [tour, setTour] = useState(0)
  const params = demande(criteres)
  const cle = params && JSON.stringify([params, tour])
  useEffect(() => {
    if (!cle) return undefined
    let vivant = true
    const attente = setTimeout(() => {
      // parametres-requete: client, depuis, jusqua, q, tag, type
      gedApi.rechercherPieces(JSON.parse(cle)[0])
        .then((r) => { if (vivant) setLu({ cle, ...r.data, echec: false }) })
        .catch(() => { if (vivant) setLu({ ...RIEN, cle, echec: true }) })
    }, 250)
    return () => { vivant = false; clearTimeout(attente) }
  }, [cle])
  return {
    criteres, active: !!params, lecture: !!cle && lu.cle !== cle, lu,
    changer: useCallback((partie) => setCriteres((c) => ({ ...c, ...partie })), []),
    effacer: useCallback(() => setCriteres(AUCUN), []),
    relire: () => setTour((t) => t + 1),
  }
}
