// ENF28 (ENF19) — chargement d'un rapport en lecture seule : `charger` = appel API
// stable. `params` (période, objet STABLE : `usePeriode` ou `useMemo`) relance l'appel
// quand il change ; une réponse périmée est ignorée. `recharger` sert « Réessayer » (S3).
import { useCallback, useEffect, useMemo, useState } from 'react'

export function useChargementRapport(charger, params) {
  const [essai, setEssai] = useState(0)
  const [etat, setEtat] = useState({ demande: null, data: null, error: false })

  const demande = useMemo(
    () => ({ essai, envoyer: () => (params ? charger(params) : charger()) }),
    [charger, params, essai])

  useEffect(() => {
    let active = true
    Promise.resolve(demande.envoyer())
      .then((r) => { if (active) setEtat({ demande, data: r.data, error: false }) })
      .catch(() => { if (active) setEtat({ demande, data: null, error: true }) })
    return () => { active = false }
  }, [demande])

  const recharger = useCallback(() => setEssai((n) => n + 1), [])
  const loading = etat.demande !== demande
  return { data: loading ? null : etat.data, loading, error: !loading && etat.error, recharger }
}
