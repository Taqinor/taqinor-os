// L57 — Gestion du dépassement de session : ré-authentification gracieuse qui
// PRÉSERVE le formulaire en cours. Quand l'intercepteur axios détecte une
// session expirée (401 non rejouable), il émet `taqinor:session-expired` ; ce
// provider affiche un modal de reconnexion. À la reconnexion réussie, on
// rafraîchit l'utilisateur Redux et on ferme le modal — SANS rechargement de la
// page, donc l'état des composants (formulaire à moitié rempli) est intact.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch, useStore } from 'react-redux'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '../ui/Dialog'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import api from '../api/axios'
import { setCredentials, fetchMe, logout } from '../features/auth/store/authSlice'
import { refusDeConnexion } from '../features/auth/refusConnexion'
import {
  SESSION_EXPIRED_EVENT, subscribeToSessionLogout, emitAuthLogout, prendreEcritureRefusee, emitSessionRestored,
} from './session-bridge'
import { SocieteSuspendue } from './SocieteSuspendue'
import { useDroitsAJour } from './useDroitsAJour'
import { toastInfo } from '../lib/toast'
import { isAnyFormDirty, confirmLeaveIfDirty, useConfirmationSortie } from '../ui/useDirtyGuard'

export function SessionProvider({ children }) {
  useDroitsAJour()
  useConfirmationSortie() // AERR155 — boîte « Quitter sans enregistrer ? » pour toute l'application
  const [open, setOpen] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  // TR-22 — un compte à double vérification se reconnecte aussi sur place.
  const [codeDemande, setCodeDemande] = useState(false)
  const [otp, setOtp] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const dispatch = useDispatch()
  const store = useStore()
  // Évite d'empiler plusieurs modals si plusieurs requêtes échouent en même temps.
  const openRef = useRef(false)

  useEffect(() => {
    const onExpired = () => {
      if (openRef.current) return
      openRef.current = true
      setError(null)
      setPassword('')
      setCodeDemande(false)
      setOtp('')
      setUsername(store.getState().auth?.user?.username || '')
      setOpen(true)
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [store])

  // VX162 — logout déclenché dans UN AUTRE onglet (poste partagé) : on se
  // déconnecte LOCALEMENT (reducer synchrone, aucun appel réseau) puis on
  // redirige vers /login — sans attendre le premier 401 de cet onglet.
  useEffect(() => subscribeToSessionLogout(() => {
    dispatch(logout())
    // LW45 — cet onglet aussi termine sa session ici : purge ses caches
    // best-effort (ex. leadPrefetch.js) avant de rediriger.
    emitAuthLogout()
    if (window.location?.pathname !== '/login') {
      window.location.href = '/login'
    }
  }), [dispatch])

  const dismiss = useCallback(() => {
    openRef.current = false
    setOpen(false)
    setPassword('')
    setError(null)
  }, [])

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      // Réinstalle les cookies httpOnly — aucun token visible côté front. On NE
      // recharge PAS la page : l'état des écrans ouverts est conservé.
      const res = await api.post('/token/', {
        username, password, ...(codeDemande ? { otp: otp.trim() } : {}),
      }, { suppressErrorToast: true })
      dispatch(setCredentials({
        user: { username },
        role: res.data?.role || 'normal',
        role_nom: res.data?.role_nom || null,
        permissions: res.data?.permissions || [],
      }))
      // ADOC184 — comme Login.jsx : le stub n'a pas de `portee` ; sans /auth/me/ un compte
      // portail déclencherait messages-accueil (403) et la bienvenue ERP.
      dispatch(fetchMe())
      dismiss()
      emitSessionRestored() // les écrans ouverts retirent leur phrase « session expirée »
      // AERR51 — l'enregistrement refusé par l'expiration n'est pas parti.
      if (prendreEcritureRefusee()) {
        toastInfo("L'enregistrement interrompu n'est pas parti — cliquez à nouveau sur Enregistrer.")
      }
    } catch (err) {
      if (err?.response?.data?.otp_required) {
        setCodeDemande(true)
        setOtp('')
      }
      setError(refusDeConnexion(err, { codeEnvoye: codeDemande && !!otp.trim() }))
    } finally {
      setBusy(false)
    }
  }, [username, password, codeDemande, otp, dispatch, dismiss])

  // Fermeture forcée vers le login si l'utilisateur abandonne la reconnexion.
  // VX62 — un rechargement dur (`window.location.href`) détruit tout formulaire
  // en cours : si un formulaire modifié est monté, on confirme d'abord.
  const goToLogin = useCallback(() => {
    confirmLeaveIfDirty(isAnyFormDirty(),
      "Ce que vous avez tapé n'est pas enregistré et sera perdu. Pour le garder, restez et reconnectez-vous ici.",
    ).then((ok) => {
      if (!ok) return
      dismiss()
      // R105-11 — même `?next=` que les loaders du routeur (VX65) : Login y revient.
      const { pathname, search, hash } = window.location
      const retour = pathname + search + hash
      window.location.href = retour === '/' || pathname === '/login'
        ? '/login' : `/login?next=${encodeURIComponent(retour)}`
    })
  }, [dismiss])

  return (
    <>
      {children}
      <SocieteSuspendue />
      <Dialog
        open={open}
        onOpenChange={(v) => { if (!v) dismiss() }}
      >
        <DialogContent showClose={false} aria-label="Reconnexion">
          <DialogHeader>
            <DialogTitle>Session expirée</DialogTitle>
            <DialogDescription>
              Reconnectez-vous ici : ce que vous avez tapé est gardé.
              {open && isAnyFormDirty() && ' En passant par la page de connexion, il serait perdu.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="reauth-username">Nom d’utilisateur</Label>
              <Input
                id="reauth-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="reauth-password">Mot de passe</Label>
              <Input
                id="reauth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                autoFocus
              />
            </div>
            {codeDemande && (
              <div className="flex flex-col gap-1">
                <Label htmlFor="reauth-code">Code de double authentification</Label>
                <Input
                  id="reauth-code"
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  autoFocus
                />
              </div>
            )}
            {error && (
              <div role="alert" className="text-sm">
                <p className="font-medium text-destructive">{error.titre}</p>
                {error.suite && <p className="text-muted-foreground">{error.suite}</p>}
              </div>
            )}
            <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={goToLogin} disabled={busy}>
                Aller à la page de connexion
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Connexion…' : 'Se reconnecter'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default SessionProvider
