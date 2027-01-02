import { useEffect, useState } from 'react'

import { lireAgenda } from '../../../api/tachesApi'
import { estEnLigne } from './enLigne'

/* PT-7 — un jour est-il férié ? Le serveur seul le sait (calendrier de l'ERP) : une lecture par jour et par session,
   gardée en mémoire (un jour férié n'a rien de personnel). Sans réponse, rien n'est dit : le choix reste possible et le
   serveur avertit après, comme avant. */
const connus = new Map()

async function lireFerie(iso) {
  if (connus.has(iso)) return connus.get(iso)
  try {
    const { data } = await lireAgenda({ du: iso, au: iso })
    const ferie = Boolean((data?.jours ?? []).find((j) => j.jour === iso)?.ferie)
    connus.set(iso, ferie)
    return ferie
  } catch {
    return false // pas gardé : la prochaine ouverture redemande
  }
}

export function useFerie(iso) {
  const [lu, setLu] = useState(null)
  useEffect(() => {
    if (!iso || !estEnLigne()) return undefined
    let vivant = true
    lireFerie(iso).then((ferie) => { if (vivant) setLu({ iso, ferie }) })
    return () => { vivant = false }
  }, [iso])
  return lu?.iso === iso && lu.ferie
}

/** Oublie les jours lus (tests, autre société). */
export const oublierFeries = () => connus.clear()
if (typeof window !== 'undefined') window.addEventListener('taqinor:auth-logout', oublierFeries)
