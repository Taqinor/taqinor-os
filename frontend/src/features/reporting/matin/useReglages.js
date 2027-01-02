// L5 lot 7 — la période (socle `usePeriode`), la comparaison et la personne,
// gardées dans l'adresse ; `params` = ce qui part au serveur (défauts omis).
import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { usePeriode } from '../socle/usePeriode'

export function useReglages() {
  const { periode, changer } = usePeriode()
  const [recherche, setRecherche] = useSearchParams()
  const lu = recherche.get('comparer')
  const comparer = lu === 'an' || lu === 'aucun' ? lu : 'avant'
  const commercial = /^\d+$/.test(recherche.get('commercial') || '') ? recherche.get('commercial') : ''

  const poser = (cle, valeur) => setRecherche((avant) => {
    const apres = new URLSearchParams(avant)
    if (valeur) apres.set(cle, valeur)
    else apres.delete(cle)
    return apres
  }, { replace: true })

  const params = useMemo(() => ({
    ...(periode.from && { du: periode.from }),
    ...(periode.to && { au: periode.to }),
    ...(comparer !== 'avant' && { comparer }),
    ...(commercial && { commercial }),
  }), [periode.from, periode.to, comparer, commercial])

  return {
    periode, changer, comparer, params,
    changerComparaison: (v) => poser('comparer', v === 'avant' ? '' : v),
    changerCommercial: (v) => poser('commercial', String(v)),
  }
}
