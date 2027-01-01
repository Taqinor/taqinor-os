// ENF28 (ENF19) — chargement d'un rapport en lecture seule : `charger` = appel API
// stable. `params` (période, objet STABLE : celui de `usePeriode`) relance l'appel
// quand il change ; une réponse périmée est ignorée. `recharger` sert « Réessayer » (S3).
import { useCallback, useEffect, useState } from 'react'

export function useChargementRapport(charger, params) {
  const [essai, setEssai] = useState(0)
  const [etat, setEtat] = useState({ essai: null, data: null, error: false })

  useEffect(() => {
    let active = true
    Promise.resolve(params ? charger(params) : charger())
      .then((r) => { if (active) setEtat({ charger, params, essai, data: r.data, error: false }) })
      .catch(() => { if (active) setEtat({ charger, params, essai, data: null, error: true }) })
    return () => { active = false }
  }, [charger, params, essai])

  const recharger = useCallback(() => setEssai((n) => n + 1), [])
  const loading = etat.essai !== essai || etat.params !== params || etat.charger !== charger
  return { data: loading ? null : etat.data, loading, error: !loading && etat.error, recharger }
}
