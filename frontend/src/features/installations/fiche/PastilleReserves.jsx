import { useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { estReserveOuverte } from '../statuses'

/* Nombre de réserves OUVERTES du chantier, sur l'onglet « Jalons » : lues sur
   la même route que la fiche de recette. Rien à dire, ou lecture refusée ou en
   panne : aucune pastille (jamais un « 0 » qu'on n'a pas lu). `version` : la
   valeur change quand le chantier est relu, les réserves le sont aussi. */
export default function PastilleReserves({ id, actif = true, version }) {
  const [lu, setLu] = useState({ id: null, n: 0 })
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    Promise.resolve().then(() => installationsApi.getReservesChantier(id))
      .then((r) => { if (vivant) setLu({ id, n: Array.isArray(r?.data) ? r.data.filter(estReserveOuverte).length : 0 }) })
      .catch(() => { if (vivant) setLu({ id, n: 0 }) })
    return () => { vivant = false }
  }, [id, actif, version])
  if (lu.id !== id || !lu.n) return null
  const s = lu.n > 1 ? 's' : ''
  // L'espace sépare le nom de l'onglet du compte pour un lecteur d'écran.
  return <>{' '}<span className="ch-fiche__reserves">{lu.n} réserve{s} ouverte{s}</span></>
}
