import { useEffect, useState } from 'react'
import notificationsApi from '../../../api/notificationsApi'

/* Les rôles et les personnes que le serveur propose comme destinataires. */
export default function useCibles() {
  const [choix, setChoix] = useState(null)
  const [echec, setEchec] = useState(false)
  const lire = () => notificationsApi.ciblesAnnonce()
    .then((r) => { setChoix(r.data); setEchec(false) })
    .catch((err) => {
      console.warn('useCibles : échec', err)
      setEchec(true)
    })
  useEffect(() => { lire() }, [])
  return { choix, echec, relire: lire }
}
