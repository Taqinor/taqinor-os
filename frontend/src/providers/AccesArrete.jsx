import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '../ui/Dialog'
import { Button } from '../ui/Button'
import api from '../api/axios'
import { landingApresBasculeSociete, rechargerVers } from '../lib/apps/landing'
import { logoutUser } from '../features/auth/store/authSlice'
import { ACCES_ARRETE_EVENT, noterAccesRouvert, raisonDArret } from './session-bridge'

const TEXTES = {
  societe_suspendue: {
    titre: "L'accès de votre société est suspendu",
    suite: 'Rien ne peut être lu ni enregistré pour le moment. Prévenez la personne qui gère votre accès. '
      + 'Ce que vous avez tapé reste sur cette page tant que vous ne la fermez pas.',
  },
  compte_ferme: {
    titre: 'Votre compte est fermé',
    suite: "Vous ne pouvez plus rien lire ni enregistrer ici. Si c'est une erreur, prévenez la personne "
      + 'qui gère votre accès.',
  },
  compte_sans_role: { // REP-3
    titre: "Votre compte n'a pas encore de rôle",
    suite: 'Demandez-en un à un administrateur. Dès qu\'il vous est donné, appuyez sur « Réessayer ».',
  },
}
const ENCORE = {
  societe_suspendue: "L'accès est toujours suspendu.",
  compte_sans_role: 'Votre compte est toujours sans rôle.',
}

/* La société est suspendue, ou le compte fermé, pendant que quelqu'un
   travaille : l'écran s'arrête et dit pourquoi. Une société rouverte laisse
   repartir sur place, un rôle donné aussi (page rechargée : tout le menu change) ;
   un compte fermé n'a plus de séance à reprendre. */
export function AccesArrete() {
  const [raison, setRaison] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [reponse, setReponse] = useState('')
  const dispatch = useDispatch()
  const reversible = raison in ENCORE
  // Le sélecteur de société est derrière ce panneau : sans rôle ici, on peut en avoir un ailleurs.
  const user = useSelector((s) => s.auth?.user)
  const ailleurs = raison === 'compte_sans_role'
    ? (user?.societes_operables ?? []).filter((s) => s.id !== user?.active_company_id) : []

  useEffect(() => {
    const arreter = (e) => setRaison(e.detail)
    window.addEventListener(ACCES_ARRETE_EVENT, arreter)
    return () => {
      window.removeEventListener(ACCES_ARRETE_EVENT, arreter)
      noterAccesRouvert()
    }
  }, [])

  const reprendre = () => {
    if (raison === 'compte_sans_role') { window.location.reload(); return }
    noterAccesRouvert()
    setRaison(null)
  }

  const reessayer = async () => {
    setOccupe(true)
    setReponse('')
    try {
      await api.get('/notifications/notifications/unread-count/', { suppressErrorToast: true })
      reprendre()
    } catch (err) {
      if (raisonDArret(err)) setReponse(ENCORE[raisonDArret(err)] ?? '')
      else if (err?.response) reprendre() // un autre refus : la société, elle, est rouverte
      else setReponse('Le serveur ne répond pas. Vérifiez votre connexion internet.')
    } finally { setOccupe(false) }
  }

  const ouvrirSociete = async (societe) => {
    setOccupe(true)
    setReponse('')
    try {
      await api.post('/auth/switch-company/', { company_id: societe.id }, { suppressErrorToast: true })
      rechargerVers(landingApresBasculeSociete())
    } catch {
      setReponse(`« ${societe.nom} » n'a pas pu s'ouvrir. Réessayez.`)
      setOccupe(false)
    }
  }

  const sortir = async () => {
    setOccupe(true)
    await dispatch(logoutUser())
    window.location.assign('/login')
  }

  if (!raison) return null
  return (
    <Dialog open>
      <DialogContent showClose={false}>
        <DialogHeader>
          <DialogTitle>{TEXTES[raison].titre}</DialogTitle>
          <DialogDescription>{TEXTES[raison].suite}</DialogDescription>
        </DialogHeader>
        {ailleurs.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-foreground">Vous travaillez aussi dans une autre société :</p>
            {ailleurs.map((s) => (
              <Button key={s.id} type="button" variant="outline" className="min-h-11" disabled={occupe} onClick={() => ouvrirSociete(s)}>
                Ouvrir {s.nom}
              </Button>
            ))}
          </div>
        )}
        {reversible && <p role="status" className="min-h-5 text-sm text-foreground">{reponse}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant={reversible ? 'ghost' : 'default'} className="min-h-11" disabled={occupe} onClick={sortir}>
            {reversible ? 'Se déconnecter' : 'Aller à la page de connexion'}
          </Button>
          {reversible && (
            <Button type="button" className="min-h-11" disabled={occupe} onClick={reessayer}>Réessayer</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
