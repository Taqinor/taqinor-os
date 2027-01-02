import { useEffect, useRef, useState } from 'react'
import { useDispatch, useStore } from 'react-redux'
import { useLocation, useNavigate, useSearchParams, Link } from 'react-router-dom'
import { setCredentials, fetchMe } from '../features/auth/store/authSlice'
import api from '../api/axios'
import identityApi from '../api/identityApi'
import { useMarqueDuDomaine } from '../features/auth/marqueDuDomaine'
import {
  BoutonPrincipal, Champ, ChampMotDePasse, EcranSansSession, MarqueDeLEcran, MessageSousLeChamp,
} from '../features/auth/EcranSansSession'
import { refusDeConnexion } from '../features/auth/refusConnexion'
import { useManques } from '../features/auth/useManques'
// VX46 — module d'atterrissage au login (« Mes préférences »), résolu depuis
// `moduleConfigs` (UX1) + le dernier module visité (VX11).
// ODY3 — le repli n'est plus `/dashboard` mais le Menu d'accueil `/apps` (« on
// ouvre l'ERP, on voit SES apps »), avec l'exception mono-app ; toute la
// résolution passe par `lib/apps/landing.js`, partagé avec la garde `/` du
// routeur pour que les deux ne divergent jamais.
import { resolveLandingFromAuth } from '../lib/apps/landing'
import { noterAccesRouvert, raisonAuDemarrage } from '../providers/session-bridge'

// ASEC13 / D-ASEC-2 — inscription libre parquée par défaut (lien masqué).
const TENANT_SIGNUP_ENABLED = import.meta.env.VITE_TENANT_SIGNUP_ENABLED === '1'

// La séance gardée par cet appareil s'est arrêtée pour une raison qu'un mot de passe ne lève pas.
const ARRETS = {
  compte_ferme: "Le compte ouvert sur cet appareil est fermé. Si c'est une erreur, prévenez la personne qui gère votre accès.",
  compte_sans_role: "Votre compte n'a pas encore de rôle. Demandez-en un à un administrateur.",
  societe_suspendue: "L'accès de votre société est suspendu. Prévenez la personne qui gère votre accès.",
}

// VX65 — Garde anti-open-redirect pour `?next=` : on ne suit la destination
// d'origine que si c'est un chemin interne (`/...`), jamais un `//host` ou une
// URL absolue (protocole-relative), qui redirigerait vers un domaine externe.
// R105-11 — on RÉSOUT l'adresse comme le navigateur : `/\\hôte` ou une tabulation
// glissée entre deux barres mènent aussi ailleurs sans commencer par `//`.
const safeNextPath = (next) => {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return null
  let url
  try {
    url = new URL(next, window.location.origin)
  } catch {
    return null // adresse illisible (`/\\`) : la connexion, elle, a réussi
  }
  if (url.origin !== window.location.origin || url.pathname.startsWith('//')) return null
  return url.pathname + url.search + url.hash
}

const VIDES = {
  'login-identifiant': 'Tapez votre identifiant.',
  'login-mot-de-passe': 'Tapez votre mot de passe.',
  'login-code': 'Tapez le code affiché par votre application, ou un code de secours.',
}

// ── Page ──────────────────────────────────────────────────────────────────────
// TR-12 / TR-13 / TR-79 — maquette Roles-TelConnexion.
export default function Login() {
  const dispatch = useDispatch()
  // ODY3 — accès au store pour relire rôle/permissions JUSTE APRÈS
  // `setCredentials` (une valeur de `useSelector` serait celle du rendu
  // précédent, donc pré-connexion).
  const store = useStore()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { state: venantDe } = useLocation()
  const marque = useMarqueDuDomaine()
  const champMotDePasse = useRef(null)
  const champCode = useRef(null)
  const [manques, toutEstRempli] = useManques(VIDES)

  const [username, setUsername] = useState(venantDe?.identifiant || '')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState(null)
  const [loading,  setLoading]  = useState(false)
  const [arret] = useState(() => ARRETS[raisonAuDemarrage()])
  // WIR134 / NTSEC28 — bannière/mention légale de connexion, résolue par
  // username (pré-auth, AllowAny). Vide = aucun bandeau (écran inchangé).
  const [banner, setBanner] = useState('')
  const loadBanner = async () => {
    const uname = (username || '').trim()
    try {
      const r = await identityApi.loginBanner.get(uname)
      setBanner(r.data?.login_banner_text ?? '')
    } catch { setBanner('') }
  }
  // N96 — double authentification (2FA) : quand le serveur répond
  // `otp_required`, on bascule sur la saisie du code à 6 chiffres et on
  // resoumet username + password + otp. Les comptes sans 2FA ne voient jamais
  // cette étape.
  const [otpRequired, setOtpRequired] = useState(false)
  const [otp,         setOtp]         = useState('')
  // TR-67 — la case n'existe que si la société l'ouvre ; le serveur dit la durée.
  const [confianceJours, setConfianceJours] = useState(0)
  const [retenir, setRetenir] = useState(false)

  const handleSubmit = async (e) => {
    setError(null)
    if (!toutEstRempli(e) || loading) return
    setLoading(true)
    try {
      // Le serveur set les cookies httpOnly — aucun token visible cote frontend.
      // On joint `otp` uniquement si l'étape 2FA a été demandée.
      const body = { username, password }
      if (otpRequired) body.otp = otp.trim()
      if (confianceJours && retenir) body.trust_device = true
      const res = await api.post('/token/', body, { suppressErrorToast: true })
      noterAccesRouvert()
      // WIR134 / NTSEC28 — accuse la bannière légale (best-effort) si affichée.
      if (banner) { identityApi.loginBanner.acknowledge(username).catch(() => {}) }
      dispatch(setCredentials({
        user: { username },
        role: res.data.role || 'normal',
        role_nom: res.data.role_nom || null,
        permissions: res.data.permissions || [],
      }))
      // NTMOB6 — le stub `{ username }` ci-dessus ne porte ni rôle fin ni
      // `mobile_home_route` (seul `/auth/me` les porte) ; le loader de session
      // du routeur ne relance PAS `fetchMe()` puisque `isAuthenticated` est
      // déjà vrai. Sans cet appel, le sélecteur de démarrage par rôle
      // resterait aveugle sur toute la session tant qu'aucun rechargement de
      // page n'intervient. Fire-and-forget : ne bloque jamais la navigation.
      dispatch(fetchMe())
      // VX65 : un lien profond `?next=` interne est prioritaire ; sinon VX46
      // route vers le module d'atterrissage préféré, puis (ODY3) mono-app,
      // puis le Menu d'accueil `/apps`. L'état d'auth est relu à L'INSTANT de
      // la décision (`store.getState()`), pas capturé au rendu précédent : le
      // `setCredentials` ci-dessus vient d'y poser rôle et permissions.
      const next = safeNextPath(searchParams.get('next'))
      navigate(next || resolveLandingFromAuth(store.getState().auth))
    } catch (err) {
      const codeDemande = !!err.response?.data?.otp_required
      // 2FA requise : on déverrouille le champ code et on demande le code.
      if (codeDemande) {
        setOtpRequired(true)
        setConfianceJours(Number(err.response.data.confiance_jours) || 0)
        setOtp('')
      }
      setError(refusDeConnexion(err, { codeEnvoye: otpRequired && !!otp.trim() }))
    } finally {
      setLoading(false)
    }
  }
  // Un refus de ce qui a été tapé rend le curseur au champ à corriger ; une panne le laisse au bouton.
  useEffect(() => {
    if (!error?.saisie) return
    const champ = (otpRequired ? champCode : champMotDePasse).current
    champ?.focus()
    champ?.select()
  }, [error, otpRequired])

  // TR-15 / TR-20 — ce qui vient de réussir sur l'écran d'avant.
  let annonce = null
  if (venantDe?.nouveauMotDePasse) {
    annonce = 'Votre nouveau mot de passe est enregistré. Connectez-vous avec.'
  } else if (searchParams.get('inscription') === 'ok') {
    annonce = 'Votre société est créée. Connectez-vous avec l’identifiant que vous venez de choisir.'
  }
  const piedCompte = TENANT_SIGNUP_ENABLED ? (
    // PACT116 / ASEC13 — porte de l'inscription, seulement si elle est ouverte.
    <p>Pas encore de société&nbsp;? <Link to="/register">Créer votre société</Link></p>
  ) : (
    <p>
      Pas encore de compte&nbsp;? La personne qui gère {marque.nom} dans votre
      entreprise vous envoie une invitation.
    </p>
  )
  const pied = (
    <>
      {piedCompte}
      {/* PT-10 (D-PP-21) — le bureau renvoie l'accès du client ; aucun délai promis. */}
      <p>Vous êtes client et votre accès ne marche plus&nbsp;? Contactez-nous, nous vous en renvoyons un.</p>
    </>
  )

  return (
    <EcranSansSession titre="Connexion" pied={pied}>
      <MarqueDeLEcran marque={marque} />
      <h1>Connectez-vous</h1>

      {annonce && <p className="cnx-note cnx-note--bien" role="status">{annonce}</p>}

      {arret && <p className="cnx-note" role="status">{arret}</p>}

      {/* WIR134 / NTSEC28 — mention légale de connexion (si configurée). */}
      {banner && <p className="cnx-note" data-testid="login-banner">{banner}</p>}

      <form className="cnx-form" noValidate onSubmit={handleSubmit}>
        <Champ id="login-identifiant" label="Identifiant" value={username}
               manque={manques['login-identifiant']}
               autoFocus={!venantDe?.identifiant} autoComplete="username"
               placeholder="Entrez votre identifiant"
               onChange={(e) => setUsername(e.target.value)} onBlur={loadBanner} />
        <ChampMotDePasse id="login-mot-de-passe" label="Mot de passe" refChamp={champMotDePasse}
                         autoFocus={!!venantDe?.identifiant}
                         autoComplete="current-password" value={password}
                         manque={manques['login-mot-de-passe']}
                         aria-invalid={!!error?.saisie && !otpRequired}
                         decritPar={otpRequired ? undefined : 'login-erreur'}
                         onChange={(e) => setPassword(e.target.value)} />

        {/* N96 — affiché uniquement si le serveur l'exige. */}
        {otpRequired && (
          <Champ id="login-code" label="Code de double vérification" refChamp={champCode} value={otp} autoFocus
                 aide="Le code à 6 chiffres de votre application, ou un code de secours."
                 manque={manques['login-code']} decritPar="login-erreur" aria-invalid={!!error?.saisie}
                 inputMode="numeric" autoComplete="one-time-code" placeholder="123456"
                 onChange={(e) => setOtp(e.target.value)} />
        )}

        <MessageSousLeChamp id="login-erreur" message={error} />

        {otpRequired && confianceJours > 0 && (
          <label className="cnx-case">
            <input type="checkbox" checked={retenir} onChange={(e) => setRetenir(e.target.checked)} />
            <span>
              Ne plus demander de code sur cet appareil pendant {confianceJours} jours.
              À ne pas cocher sur un ordinateur partagé.
            </span>
          </label>
        )}

        <BoutonPrincipal marque={marque} occupe={loading}>
          {loading ? 'Connexion en cours…' : otpRequired ? 'Vérifier le code' : 'Se connecter'}
        </BoutonPrincipal>
        <Link className="cnx-lien" to="/mot-de-passe-oublie" state={{ identifiant: username.trim() }}>
          Mot de passe oublié&nbsp;?
        </Link>
      </form>
    </EcranSansSession>
  )
}

export { Login as Component }
