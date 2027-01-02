// Onglet « Sécurité du compte » de la page Paramètres (N96) — double
// authentification (2FA TOTP), STRICTEMENT optionnelle. Section AUTONOME :
// elle charge et pilote son propre état via les endpoints /auth/2fa/*.
//
// Garantie : tant que l'utilisateur n'active pas le 2FA lui-même, sa connexion
// reste exactement comme avant. Activer = scanner le QR (ou saisir le secret)
// dans une application d'authentification, puis confirmer un code à 6 chiffres.
// Des codes de secours à usage unique sont alors affichés UNE seule fois.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, ShieldAlert, CheckCircle2, ChevronRight, Lock } from 'lucide-react'
import api from '../../api/axios'
import { attenteDemandee } from '../../features/auth/refusConnexion'
import { ActiverDoubleVerification, CodesDeSecours } from '../../features/auth/ActiverDoubleVerification'
import { frenchError } from '../../lib/frenchError'
import { Card, CardContent, Button, Input, Spinner } from '../../ui'
import { SectionTitle, CarteSection, ChargementCarte } from './peComponents'

const tropDEssais = (err) => (err?.response?.status === 429
  ? `Trop d'essais. Recommencez dans ${attenteDemandee(err)}.` : null)

// Mot de passe et double vérification servent aussi à « Mon compte » (TP-01), qui
// les affiche en version « sobre » (mots simples, un seul bouton doré).

// ── Changement de mot de passe (N96) — sert aussi à la rotation forcée ───────
export function MotDePasse({ sobre = false }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError(null); setDone(false)
    if (next !== confirm) {
      setError('Les deux nouveaux mots de passe ne correspondent pas.')
      return
    }
    setBusy(true)
    try {
      await api.post('/auth/change-password/', {
        current_password: current,
        new_password: next,
      }, { suppressErrorToast: true }) // le refus se lit au-dessus du formulaire, une fois
      setCurrent(''); setNext(''); setConfirm(''); setDone(true)
    } catch (err) {
      setError(tropDEssais(err)
        || frenchError(err, "Le mot de passe n'a pas changé. Recommencez dans une minute."))
    } finally { setBusy(false) }
  }

  return (
    <CarteSection>
        <SectionTitle
          label={sobre ? 'Mon mot de passe' : 'Mot de passe'}
          icon={<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>}
        />
        {!sobre && (
          <p className="mb-4 text-[13px] text-muted-foreground">
            Choisissez un mot de passe fort et unique. Si un administrateur vous a
            demandé de le changer, faites-le ici.
          </p>
        )}

        {error && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <ShieldAlert className="size-4 shrink-0" /> <span>{error}</span>
          </div>
        )}
        {done && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            <CheckCircle2 className="size-4 shrink-0" /> <span>Mot de passe mis à jour.</span>
          </div>
        )}

        <form onSubmit={submit} className="flex max-w-sm flex-col gap-3">
          <div>
            <label htmlFor="mdp-actuel" className="mb-1 block text-sm font-medium text-foreground">Mot de passe actuel</label>
            <Input id="mdp-actuel" type="password" value={current}
                   onChange={e => setCurrent(e.target.value)}
                   autoComplete="current-password" />
          </div>
          <div>
            <label htmlFor="mdp-nouveau" className="mb-1 block text-sm font-medium text-foreground">Nouveau mot de passe</label>
            <Input id="mdp-nouveau" type="password" value={next}
                   onChange={e => setNext(e.target.value)} aria-describedby="mdp-nouveau-aide"
                   autoComplete="new-password" />
            <p id="mdp-nouveau-aide" className="mt-1 text-[13px] text-muted-foreground">Au moins 12 caractères.</p>
          </div>
          <div>
            <label htmlFor="mdp-confirmation" className="mb-1 block text-sm font-medium text-foreground">Confirmer le nouveau mot de passe</label>
            <Input id="mdp-confirmation" type="password" value={confirm}
                   onChange={e => setConfirm(e.target.value)}
                   autoComplete="new-password" />
          </div>
          {sobre && (
            <p className="text-[13px] text-muted-foreground">Vos autres appareils seront déconnectés.</p>
          )}
          <div>
            <Button type="submit" loading={busy} className={sobre ? 'w-full' : undefined}
                    disabled={busy || !current || !next || !confirm}>
              <Lock className="size-4" /> {sobre ? 'Changer mon mot de passe' : 'Mettre à jour le mot de passe'}
            </Button>
          </div>
        </form>
    </CarteSection>
  )
}

export function DoubleAuthentification({ sobre = false, children }) {
  const [loading, setLoading] = useState(true)
  const [enabled, setEnabled] = useState(false)
  const [remaining, setRemaining] = useState(0)
  // Phase de configuration (après « Activer ») : secret + URI otpauth.
  const [setup, setSetup] = useState(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  // Codes de secours montrés une seule fois après activation.
  const [recovery, setRecovery] = useState(null)
  // Désactivation : code TOTP ou mot de passe.
  const [disableCode, setDisableCode] = useState('')
  const [disablePwd, setDisablePwd] = useState('')

  const loadStatus = () => {
    setLoading(true)
    api.get('/auth/2fa/status/')
      .then(r => { setEnabled(!!r.data.enabled); setRemaining(r.data.recovery_codes_remaining || 0) })
      .catch(() => { setEnabled(false); setRemaining(0) })
      .finally(() => setLoading(false))
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial : setState dans le callback async, jamais synchrone (D-ENF22)
  useEffect(() => { loadStatus() }, [])

  const errMsg = (e, fallback) =>
    tropDEssais(e) || e?.response?.data?.detail || fallback

  // Démarre la configuration : récupère un secret + l'URI otpauth (QR).
  const startSetup = async () => {
    setError(null); setBusy(true); setRecovery(null)
    try {
      const r = await api.post('/auth/2fa/setup/', {})
      setSetup(r.data)
      setCode('')
    } catch (e) {
      setError(errMsg(e, 'Impossible de démarrer la configuration.'))
    } finally { setBusy(false) }
  }

  // Vérifie le premier code et active le 2FA. Affiche les codes de secours.
  const enable = async () => {
    setError(null); setBusy(true)
    try {
      const r = await api.post('/auth/2fa/enable/', { code: code.trim() }, { suppressErrorToast: true })
      setRecovery(r.data.recovery_codes || [])
      setSetup(null); setCode('')
      loadStatus()
    } catch (e) {
      setError(errMsg(e, 'Code invalide.'))
    } finally { setBusy(false) }
  }

  const cancelSetup = () => { setSetup(null); setCode(''); setError(null) }

  // Désactive le 2FA (code TOTP/secours OU mot de passe).
  const disable = async () => {
    setError(null); setBusy(true)
    try {
      await api.post('/auth/2fa/disable/', {
        code: disableCode.trim() || undefined,
        password: disablePwd || undefined,
      }, { suppressErrorToast: true })
      setDisableCode(''); setDisablePwd('')
      loadStatus()
    } catch (e) {
      setError(errMsg(e, 'Vérification requise pour désactiver.'))
    } finally { setBusy(false) }
  }

  if (loading) {
    return <ChargementCarte />
  }

  return (
    <CarteSection>
        <SectionTitle
          label={sobre ? 'Double vérification' : 'Double vérification'}
          icon={<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></>}
        />
        {sobre ? (
          <p className="mb-3 text-[13px] text-muted-foreground">
            Un code en plus du mot de passe. {enabled ? 'Activée.' : 'Non activée.'}
          </p>
        ) : (
          <p className="mb-4 text-[13px] text-muted-foreground">
            Renforce la sécurité de votre compte en demandant, à chaque connexion,
            un code à 6 chiffres généré par une application d'authentification
            (Google Authenticator, Authy, etc.). Cette protection est
            <strong> optionnelle</strong> : tant que vous ne l'activez pas, votre
            connexion reste inchangée.
          </p>
        )}

        {error && !enabled && !setup && (
          <p role="alert" className="mb-3 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}

        {/* État courant (la version sobre le dit dans sa phrase d'en-tête) */}
        {!sobre && (
          <div className="mb-4 flex items-center gap-2 text-sm">
            {enabled ? (
              <><ShieldCheck className="size-4 text-emerald-600" />
                <span>Double vérification <strong>activée</strong>.</span></>
            ) : (
              <><ShieldAlert className="size-4 text-amber-600" />
                <span>Double vérification désactivée.</span></>
            )}
          </div>
        )}

        {recovery && <CodesDeSecours codes={recovery} onNote={() => setRecovery(null)} />}

        {/* ── Cas 1 : 2FA désactivé, pas en configuration → bouton Activer ── */}
        {!enabled && !setup && !recovery && (
          <Button type="button" variant={sobre ? 'outline' : 'default'} className="min-h-11"
                  onClick={startSetup} loading={busy} disabled={busy}>
            {sobre ? 'Activer' : 'Activer la double vérification'}
          </Button>
        )}

        {/* ── Cas 2 : configuration en cours → QR/secret + confirmation ── */}
        {!enabled && setup && (
          <ActiverDoubleVerification setup={setup} code={code} setCode={setCode} occupe={busy} erreur={error}
                                     onValider={enable} onAnnuler={cancelSetup} sobre={sobre} />
        )}

        {/* ── Cas 3 : 2FA activé → désactivation (code OU mot de passe) ── */}
        {enabled && !recovery && (
          <div className="rounded-lg border border-border p-3">
            {remaining > 0 && (
              <p className="mb-2 text-[13px] text-muted-foreground">
                {remaining} code(s) de secours restant(s).
              </p>
            )}
            <p className="mb-2 text-[13px] text-muted-foreground">
              Pour désactiver la double vérification, fournissez un code de
              votre application (ou votre mot de passe).
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor="retrait-code" className="mb-1 block text-sm font-medium text-foreground">Code à 6 chiffres</label>
                <Input
                  id="retrait-code"
                  aria-invalid={!!error}
                  aria-describedby={error ? 'retrait-erreur' : undefined}
                  value={disableCode}
                  onChange={e => setDisableCode(e.target.value)}
                  placeholder="123456"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className="min-h-11 w-32 font-mono"
                />
              </div>
              <span className="pb-2 text-[13px] text-muted-foreground">ou</span>
              <div>
                <label htmlFor="retrait-mot-de-passe" className="mb-1 block text-sm font-medium text-foreground">Mot de passe</label>
                <Input
                  id="retrait-mot-de-passe"
                  aria-invalid={!!error}
                  aria-describedby={error ? 'retrait-erreur' : undefined}
                  type="password"
                  value={disablePwd}
                  onChange={e => setDisablePwd(e.target.value)}
                  autoComplete="current-password"
                  className="min-h-11 w-44"
                />
              </div>
              <Button type="button" variant="destructive" className="min-h-11" onClick={disable}
                      loading={busy} disabled={busy || (!disableCode.trim() && !disablePwd)}>
                Désactiver
              </Button>
            </div>
            {error && <p id="retrait-erreur" role="alert" className="mt-2 text-sm font-medium text-destructive">{error}</p>}
          </div>
        )}
        {children}
    </CarteSection>
  )
}

export default function SecuriteCompteSection() {
  return (
    <div className="flex flex-col gap-4">
      <DoubleAuthentification />

      {/* Changement / rotation du mot de passe (N96) */}
      <MotDePasse />

      {/* D-PP-18 — la seule liste des appareils est « Mes appareils ». */}
      <CarteSection>
        <SectionTitle label="Mes appareils" icon={<><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></>} />
        <Link to="/mes-appareils" className="focus-ring flex min-h-11 items-center justify-between gap-3 rounded-md text-sm font-medium">
          Voir où mon compte est ouvert et déconnecter un appareil
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </CarteSection>
    </div>
  )
}
