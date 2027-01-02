import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '../ui/Dialog'
import { Button } from '../ui/Button'
import api from '../api/axios'
import { logoutUser } from '../features/auth/store/authSlice'
import { estSocieteSuspendue, SOCIETE_SUSPENDUE_EVENT } from './session-bridge'

/* La société est suspendue pendant que quelqu'un travaille : l'écran s'arrête,
   dit pourquoi, et repart sur place quand l'accès revient. */
export function SocieteSuspendue() {
  const [ouvert, setOuvert] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [reponse, setReponse] = useState('')
  const dispatch = useDispatch()

  useEffect(() => {
    const arreter = () => setOuvert(true)
    window.addEventListener(SOCIETE_SUSPENDUE_EVENT, arreter)
    return () => window.removeEventListener(SOCIETE_SUSPENDUE_EVENT, arreter)
  }, [])

  const reessayer = async () => {
    setOccupe(true)
    setReponse('')
    try {
      await api.get('/notifications/notifications/unread-count/', { suppressErrorToast: true })
      setOuvert(false)
    } catch (err) {
      if (estSocieteSuspendue(err)) setReponse("L'accès est toujours suspendu.")
      else if (err?.response) setOuvert(false) // un autre refus : la société, elle, est rouverte
      else setReponse('Le serveur ne répond pas. Vérifiez votre connexion internet.')
    } finally { setOccupe(false) }
  }

  const sortir = async () => {
    setOccupe(true)
    await dispatch(logoutUser())
    window.location.assign('/login')
  }

  return (
    <Dialog open={ouvert}>
      <DialogContent showClose={false}>
        <DialogHeader>
          <DialogTitle>L&apos;accès de votre société est suspendu</DialogTitle>
          <DialogDescription>
            Rien ne peut être lu ni enregistré pour le moment. Prévenez la personne qui gère votre accès.
            Ce que vous avez tapé reste sur cette page tant que vous ne la fermez pas.
          </DialogDescription>
        </DialogHeader>
        <p role="status" className="min-h-5 text-sm text-foreground">{reponse}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" className="min-h-11" disabled={occupe} onClick={sortir}>Se déconnecter</Button>
          <Button type="button" className="min-h-11" disabled={occupe} onClick={reessayer}>Réessayer</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
