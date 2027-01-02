import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import notificationsApi from '../../api/notificationsApi'
import { signalerNotificationsTraitees } from '../../lib/evenementsNotification'
import { lireOuverture } from './ouverture'

/** Arrivée depuis un push ou un e-mail : la notification est lue, et l'on sait par où. */
export default function useOuvertureSuivie() {
  const location = useLocation()
  const navigate = useNavigate()
  const { pathname, search, hash, state } = location
  useEffect(() => {
    const ouverture = lireOuverture(search)
    if (!ouverture) return
    navigate({ pathname, search: ouverture.reste, hash }, { replace: true, state })
    Promise.allSettled(ouverture.ids.map((id) => notificationsApi.markRead(id, ouverture.canal)))
      .then(signalerNotificationsTraitees)
  }, [pathname, search, hash, state, navigate])
}
