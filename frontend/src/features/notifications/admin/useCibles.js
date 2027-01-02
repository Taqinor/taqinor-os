import { useEffect, useState } from 'react'
import notificationsApi from '../../../api/notificationsApi'

/* Les rôles et les personnes que le serveur propose comme destinataires. */
export default function useCibles() {
  const [choix, setChoix] = useState(null)
  const [echec, setEchec] = useState(false)
  useEffect(() => {
    notificationsApi.ciblesAnnonce()
      .then((r) => setChoix(r.data))
      .catch((err) => {
        console.warn('useCibles : échec', err)
        setEchec(true)
      })
  }, [])
  return { choix, echec }
}
