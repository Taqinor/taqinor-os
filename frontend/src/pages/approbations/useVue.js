import { useCallback, useEffect, useState } from 'react'
import reportingApi from '../../api/reportingApi'

/* Lecture d'une vue secondaire (`mes_demandes`, `decidees`). Un serveur qui
   ignore `?vue=` renvoie la file en attente, sans clé `vue` : elle n'est jamais
   montrée sous un autre nom (`indisponible`). */
export default function useVue(vue) {
  const [resultat, setResultat] = useState({ lignes: [], etat: 'chargement' })

  const lire = useCallback(() => reportingApi.approbationsEnAttente({ vue })
    .then((r) => (r.data?.vue === vue
      ? { lignes: r.data.items ?? [], etat: 'ok' }
      : { lignes: [], etat: 'indisponible' }))
    .catch(() => ({ lignes: [], etat: 'echec' })), [vue])

  useEffect(() => {
    let actif = true
    lire().then((r) => { if (actif) setResultat(r) })
    return () => { actif = false }
  }, [lire])

  const reload = () => lire().then(setResultat)
  return { ...resultat, reload }
}
