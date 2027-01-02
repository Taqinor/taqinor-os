import { useEffect, useRef } from 'react'
import { useDispatch, useStore } from 'react-redux'
import { fetchMe } from '../features/auth/store/authSlice'
import { toastInfo } from '../lib/toast'
import { DROIT_REFUSE_EVENT } from './session-bridge'

const PAUSE_MS = 60_000
const empreinte = ({ role_nom: nom, permissions }) => JSON.stringify([nom, [...(permissions || [])].sort()])

/* Le rôle a changé pendant la séance : le serveur applique le nouveau tout de
   suite, mais le menu gardait l'ancien jusqu'au rechargement. Au premier refus,
   le profil est relu (une fois par minute au plus) et le menu suit. Un droit GAGNÉ
   ne provoque aucun refus : il se voit quand la personne revient sur l'onglet. */
export function useDroitsAJour() {
  const dispatch = useDispatch()
  const store = useStore()
  const derniere = useRef(-Infinity)

  useEffect(() => {
    const relire = async () => {
      const maintenant = Date.now()
      if (maintenant - derniere.current < PAUSE_MS) return
      derniere.current = maintenant
      const avant = empreinte(store.getState().auth)
      const issue = await dispatch(fetchMe())
      if (fetchMe.fulfilled.match(issue) && empreinte(store.getState().auth) !== avant) {
        toastInfo('Vos droits ont changé. Le menu montre maintenant ce que votre rôle permet.')
      }
    }
    const auRetour = () => {
      const { isAuthenticated, depuisProfilGarde } = store.getState().auth
      if (document.visibilityState === 'visible' && isAuthenticated && !depuisProfilGarde && navigator.onLine !== false) relire()
    }
    window.addEventListener(DROIT_REFUSE_EVENT, relire)
    document.addEventListener('visibilitychange', auRetour)
    return () => {
      window.removeEventListener(DROIT_REFUSE_EVENT, relire)
      document.removeEventListener('visibilitychange', auRetour)
    }
  }, [dispatch, store])
}
