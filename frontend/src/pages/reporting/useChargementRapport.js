// ENF28 (ENF19) — chargement d'un rapport en lecture seule : `charger` = appel API
// stable. `params` (période) relance l'appel quand il change ; une réponse périmée
// est ignorée. `recharger` sert le bouton « Réessayer » (S3).
import { useCallback, useEffect, useState } from 'react'

export function useChargementRapport(charger, params) {
  const [essai, setEssai] = useState(0)
  const cle = JSON.stringify(params ?? null)
  const demande = `${cle}#${essai}`
  const [etat, setEtat] = useState({ demande: null, data: null, error: false })

  useEffect(() => {
    let active = true
    const recus = JSON.parse(cle)
    Promise.resolve(recus ? charger(recus) : charger())
      .then((r) => { if (active) setEtat({ demande, data: r.data, error: false }) })
      .catch(() => { if (active) setEtat({ demande, data: null, error: true }) })
    return () => { active = false }
  }, [charger, cle, demande])

  const recharger = useCallback(() => setEssai((n) => n + 1), [])
  const loading = etat.demande !== demande
  return { data: loading ? null : etat.data, loading, error: !loading && etat.error, recharger }
}
