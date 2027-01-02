import { useState } from 'react'
import PortailValiderMotDePasse from './PortailValiderMotDePasse'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useDispatch, useSelector, useStore } from 'react-redux'
import api from '../../api/axios'
import { attenteDemandee } from '../auth/refusConnexion'
import { fetchMe } from '../auth/store/authSlice'
import { resolveLandingFromAuth } from '../../lib/apps/landing'
import { portalHomePath } from './portalScope'
import {
  Card, Form, FormField, Input, toast,
} from '../../ui'

/* ============================================================================
   AUD139/ADOC119 — Changement OBLIGATOIRE du mot de passe temporaire, commun aux trois portails (une route par portée, retour vers portalHomePath).
   ----------------------------------------------------------------------------
   `provisionner_compte_portail_client` crée le compte avec
   `must_change_password=True` et envoie un mot de passe temporaire EN CLAIR
   par email. Le drapeau était inerte des deux côtés : aucune garde serveur, et
   aucun écran de changement forcé côté portail — le mot de passe temporaire
   restait donc valide indéfiniment.

   Le serveur refuse désormais toute route portail avec le code
   `mot_de_passe_a_changer` (403) tant que le mot de passe n'est pas changé ;
   `portalLoader` amène le client ICI, et cet écran est le SEUL de l'espace
   client joignable dans cet état. Il n'y a volontairement aucune sortie
   (« plus tard », « passer ») : ce serait rouvrir le trou côté écran.

   L'endpoint est celui de l'ERP (`/auth/change-password/`, N96) : jamais un
   second chemin d'authentification pour le portail.
   ========================================================================== */

export default function PortailMotDePasse() {
  const dispatch = useDispatch()
  const store = useStore()
  const navigate = useNavigate()
  const user = useSelector((s) => s.auth.user)
  const doitChanger = useSelector((s) => !!s.auth.user?.must_change_password)
  const accueilPortail = portalHomePath(user)
  // TR-19 — « temporaire » seulement pour le mot de passe remis par la société.
  const libelleActuel = doitChanger && accueilPortail
    ? 'Mot de passe temporaire' : 'Mot de passe actuel'
  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [erreur, setErreur] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    setErreur(null)
    if (nouveau !== confirmation) {
      setErreur('Les deux nouveaux mots de passe ne correspondent pas.')
      return
    }
    setBusy(true)
    try {
      await api.post('/auth/change-password/', {
        current_password: actuel,
        new_password: nouveau,
      })
      // Le drapeau `must_change_password` vient du serveur : on le relit au
      // lieu de le supposer tombé, sinon le loader nous renverrait ici.
      await dispatch(fetchMe())
      toast.success('Mot de passe mis à jour')
      // APFS102 — un compte INTERNE rejoint SON accueil ERP, jamais le portail.
      navigate(portalHomePath(user)
        || resolveLandingFromAuth(store.getState().auth), { replace: true })
    } catch (err) {
      setErreur(
        err?.response?.status === 429
          ? `Trop d’essais en peu de temps. Recommencez dans ${attenteDemandee(err)}.`
          : err?.response?.data?.detail
        || 'Impossible de changer le mot de passe.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`mx-auto flex w-full max-w-md flex-col gap-4${accueilPortail ? '' : ' p-4 sm:pt-12'}`}>
      {!doitChanger && (
        <Link to={accueilPortail || '/apps'}
              className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-muted-foreground">
          <ChevronLeft size={20} aria-hidden="true" />Retour
        </Link>
      )}
      <h1 className="font-display text-xl font-semibold tracking-tight">
        {doitChanger ? 'Choisissez votre mot de passe' : 'Changer mon mot de passe'}
      </h1>
      {user?.username && (
        <p className="text-sm">Compte : <strong className="break-words">{user.username}</strong></p>
      )}
      <p className="text-sm text-muted-foreground">
        {!doitChanger
          ? 'Vos autres appareils seront déconnectés.'
          : accueilPortail
            // F4 — reçu par e-mail ou donné de vive voix : l'écran ne le sait pas, il ne le prétend pas.
            ? 'Le mot de passe que vous avez reçu est temporaire. '
              + 'Définissez le vôtre pour accéder à votre espace.'
            : 'Votre mot de passe a expiré ou a été réinitialisé : '
              + 'choisissez-en un nouveau.'}
      </p>

      <Card className="p-4">
        <Form onSubmit={submit} className="flex flex-col gap-3">
          <FormField label={libelleActuel}>
            <Input type="password" aria-label={libelleActuel} value={actuel} autoComplete="current-password"
                   onChange={(e) => setActuel(e.target.value)} required />
          </FormField>
          <FormField label="Nouveau mot de passe">
            <Input type="password" aria-label="Nouveau mot de passe" value={nouveau} autoComplete="new-password"
                   onChange={(e) => setNouveau(e.target.value)} required />
          </FormField>
          <FormField label="Confirmez le nouveau mot de passe">
            <Input type="password" aria-label="Confirmez le nouveau mot de passe" value={confirmation} autoComplete="new-password"
                   onChange={(e) => setConfirmation(e.target.value)} required />
          </FormField>
          <PortailValiderMotDePasse erreur={erreur} busy={busy}>Valider mon mot de passe</PortailValiderMotDePasse>
        </Form>
      </Card>
    </div>
  )
}
