import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

// On neutralise le module axios pour ne dépendre d'aucun réseau. Le stub doit
// se COMPORTER comme axios (renvoyer une promesse) : Login monte désormais
// `portailApi.themePublic()` (NTPRT19, marque white-label résolue par domaine),
// un vrai client bâti sur ce module — un `vi.fn()` nu renverrait `undefined` et
// ferait planter le `.then()` de l'effet au montage.
vi.mock('../api/axios', () => ({
  default: {
    post: vi.fn(() => Promise.resolve({ data: {} })),
    get: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))
// WIR134 — bannière légale résolue par identityApi (pré-auth) : stub par défaut
// sans bannière (surchargé dans le test dédié).
const { bannerGet, bannerAck } = vi.hoisted(() => ({
  bannerGet: vi.fn(() => Promise.resolve({ data: { login_banner_text: '' } })),
  bannerAck: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../api/identityApi', () => ({
  default: { loginBanner: { get: bannerGet, acknowledge: bannerAck } },
}))
// NTPRT19 — la marque white-label est resolue par le DOMAINE appelant. Par
// defaut : aucun theme (domaine generique). Le test dedie la surcharge.
const { themePublic } = vi.hoisted(() => ({
  themePublic: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../api/portailApi', () => ({ default: { themePublic } }))

import api from '../api/axios'
import Login from './Login'
import { noterAccesRouvert, signalerArret } from '../providers/session-bridge'
import MotDePasseOublie from '../features/auth/MotDePasseOublie'
import NouveauMotDePasse from '../features/auth/NouveauMotDePasse'

function makeStore() {
  return configureStore({ reducer: { auth: (s = {}) => s } })
}

function renderLogin() {
  return render(
    <Provider store={makeStore()}>
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    </Provider>,
  )
}

/* SCA24 + ODY33 — Login est pré-auth, donc la marque affichée dépend du seul
   DOMAINE appelant (NTPRT19) :
     • domaine d'une société cliente (TenantTheme) → SA marque, et zéro
       occurrence de « Taqinor » — c'est l'invariant que SCA24 protège, et il
       est intégralement conservé ;
     • domaine générique → notre portail à nous, donc notre marque. Le repli
       « E » bleu + étiquette « ERP » d'avant n'appartenait à personne ; le
       fondateur (2026-08-02) l'a remplacé par le mot-symbole Taqinor.
   Les sélecteurs e2e (login.spec.js/mobile.spec.js) ciblent le placeholder,
   input[type=password] et le libellé du bouton — préservés ici. */
describe('Login (SCA24/ODY33 — marque résolue par le domaine)', () => {
  afterEach(() => {
    cleanup()
    themePublic.mockClear()
  })

  it('domaine générique : le repli porte le mot-symbole ET le nom Taqinor', async () => {
    renderLogin()
    // VITE_PRODUCT_NAME n'est pas défini en test → repli de marque produit.
    expect(await screen.findByText('Taqinor')).toBeInTheDocument()
    // Le mot-symbole VX154 (SVG tokenisé), pas un carré à initiale.
    expect(document.querySelector('svg.taqinor-mark')).toBeInTheDocument()
  })

  it('domaine générique : le bouton est en BRASS, jamais le bleu générique', async () => {
    renderLogin()
    const bouton = await screen.findByRole('button', { name: 'Se connecter' })
    expect(bouton.style.background).toContain('--login-brass')
    expect(bouton.style.background).not.toContain('--login-azur')
  })

  it('SCA24 — domaine d’un tenant : SA marque, et zéro « Taqinor » dans le DOM', async () => {
    themePublic.mockResolvedValueOnce({
      data: { nom_affichage: 'Solaris SARL', couleur_primaire: '#118844' },
    })
    const { container } = renderLogin()
    expect(await screen.findByText('Solaris SARL')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/taqinor/i)
    expect(container.querySelector('svg.taqinor-mark')).toBeNull()
    // Et son bouton reste EXACTEMENT celui d'avant (azur), pas notre brass.
    const bouton = screen.getByRole('button', { name: 'Se connecter' })
    expect(bouton.style.background).toContain('--login-azur')
  })

  it('SCA24 — logo de tenant : aucune image de marque Taqinor', async () => {
    themePublic.mockResolvedValueOnce({
      data: { nom_affichage: 'Solaris SARL', logo_url: 'https://exemple.ma/logo.png' },
    })
    const { container } = renderLogin()
    await screen.findByAltText('Solaris SARL')
    const imgs = Array.from(container.querySelectorAll('img'))
    expect(imgs.find((img) => /taqinor/i.test(img.src) || /taqinor/i.test(img.alt))).toBeUndefined()
  })

  it('préserve les sélecteurs e2e du formulaire (placeholder, password, bouton)', () => {
    renderLogin()
    expect(screen.getByPlaceholderText('Entrez votre identifiant')).toBeInTheDocument()
    expect(document.querySelector('input[type="password"]')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Se connecter' })).toBeInTheDocument()
  })

  it('UI en français préservée (libellés du formulaire)', () => {
    renderLogin()
    expect(screen.getByText('Identifiant')).toBeInTheDocument()
    expect(screen.getByText('Mot de passe')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Connectez-vous' })).toBeInTheDocument()
  })

  // VX150 — le wordmark utilise la police de marque (var(--font-display)), pas
  // une police héritée/hors-système type Arial Black.
  it('le wordmark utilise la police de marque (var(--font-display))', async () => {
    renderLogin()
    const wordmark = await screen.findByText('Taqinor')
    expect(wordmark.style.fontFamily).toContain('--font-display')
  })
})

// TR-12 — l'écran s'utilise au clavier et se remplit tout seul.
describe('Login — champs reliés et clavier', () => {
  afterEach(() => cleanup())

  it('le curseur est dans l’identifiant et chaque étiquette désigne son champ', () => {
    renderLogin()
    const identifiant = screen.getByLabelText('Identifiant')
    expect(identifiant).toHaveFocus()
    expect(identifiant).toHaveAttribute('autocomplete', 'username')
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('autocomplete', 'current-password')
  })

  it('« Afficher » est un vrai bouton, atteint au clavier', () => {
    renderLogin()
    const champ = screen.getByLabelText('Mot de passe')
    const bouton = screen.getByRole('button', { name: 'Afficher le mot de passe' })
    expect(bouton).toHaveTextContent('Afficher')
    expect(bouton.tabIndex).toBe(0)
    fireEvent.click(bouton)
    expect(champ).toHaveAttribute('type', 'text')
    fireEvent.click(screen.getByRole('button', { name: 'Masquer le mot de passe' }))
    expect(champ).toHaveAttribute('type', 'password')
  })

  it('TR-20 — après une inscription, l’écran dit qu’elle a réussi', () => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/login?inscription=ok']}><Login /></MemoryRouter>
      </Provider>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Votre société est créée.')
  })

  it('sans compte, l’écran dit qui envoie l’invitation', () => {
    renderLogin()
    expect(screen.getByText(/La personne qui gère Taqinor dans votre\s+entreprise vous envoie une invitation/))
      .toBeInTheDocument()
  })

  it('PT-10 — un client sans accès lit de contacter le bureau, sans délai promis', () => {
    renderLogin()
    const phrase = screen.getByText(/Vous êtes client et votre accès ne marche plus/)
    expect(phrase).toHaveTextContent('Contactez-nous, nous vous en renvoyons un.')
    expect(phrase).not.toHaveTextContent(/heure|jour|minute|rapidement|vite/)
  })
})

// TR-13 — le refus est dit sous le champ, avec ce qu'il faut faire.
describe('Login — refus de connexion', () => {
  afterEach(() => cleanup())

  const essayer = (refus) => {
    api.post.mockRejectedValueOnce(refus)
    fireEvent.change(screen.getByLabelText('Identifiant'), { target: { value: 'salma' } })
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'faux' } })
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }))
  }

  it('le message est sous le mot de passe, sa place était déjà réservée', async () => {
    renderLogin()
    const zone = screen.getByRole('alert')
    expect(zone).toBeEmptyDOMElement()
    essayer({ response: { status: 401, data: { detail: 'peu importe' } } })
    await waitFor(() => expect(zone).toHaveTextContent('Identifiant ou mot de passe incorrect.'))
    expect(zone).toHaveTextContent('attendez 15 minutes ou choisissez un nouveau mot de passe')
    const champ = screen.getByLabelText('Mot de passe')
    expect(champ).toHaveAttribute('aria-describedby', zone.id)
    expect(champ).toHaveAttribute('aria-invalid', 'true')
    expect(champ).toHaveFocus()
  })

  it.each([
    [{ message: 'Network Error' }, 'Le serveur ne répond pas.'],
    [{ response: { status: 429, data: {} } }, 'Trop d’essais en peu de temps.'],
    [{ response: { status: 502, data: '<html>' } }, 'Votre mot de passe n’est pas en cause.'],
    [{ response: { status: 403, data: { detail: 'Passez par votre annuaire.' } } }, 'Passez par votre annuaire.'],
  ])('dit la vraie cause : %j', async (refus, phrase) => {
    renderLogin()
    essayer(refus)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(phrase))
  })

  it('un champ vide se dit sous lui, lu avec lui, et rien ne part', async () => {
    api.post.mockClear()
    renderLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }))
    const identifiant = screen.getByLabelText('Identifiant')
    expect(identifiant).toHaveFocus()
    expect(identifiant).toHaveAccessibleDescription(/Tapez votre identifiant/)
    expect(identifiant).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Mot de passe')).toHaveAccessibleDescription(/Tapez votre mot de passe/)
    expect(api.post).not.toHaveBeenCalled()
    essayer({ message: 'Network Error' })
    await screen.findByText('Le serveur ne répond pas.')
    // Une panne n'accuse aucun champ, et laisse le curseur où il est.
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByLabelText('Mot de passe')).not.toHaveFocus()
    expect(screen.queryByText('Tapez votre identifiant.')).toBeNull()
  })

  it('chaque écran nomme son onglet', () => {
    renderLogin()
    expect(document.title).toBe('Connexion')
  })

  it('pendant l’envoi, le bouton reste actif et n’envoie pas deux fois', async () => {
    api.post.mockClear()
    renderLogin()
    let finir
    api.post.mockReturnValueOnce(new Promise((_, non) => { finir = non }))
    fireEvent.change(screen.getByLabelText('Identifiant'), { target: { value: 'salma' } })
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }))
    const bouton = await screen.findByRole('button', { name: 'Connexion en cours…' })
    expect(bouton).toBeEnabled()
    fireEvent.click(bouton)
    expect(api.post).toHaveBeenCalledTimes(1)
    finir({ response: { status: 401, data: {} } })
    await screen.findByText('Identifiant ou mot de passe incorrect.')
  })

  it('le code demandé n’est pas une erreur ; un code faux en est une', async () => {
    renderLogin()
    essayer({ response: { status: 401, data: { otp_required: true } } })
    const code = await screen.findByLabelText('Code de double vérification')
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    api.post.mockRejectedValueOnce({ response: { status: 401, data: { otp_required: true } } })
    fireEvent.change(code, { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Ce code ne marche pas.'))
    expect(code).toHaveFocus() // le curseur revient au code, pas au bouton
    expect(code).toHaveAccessibleDescription(/Ce code ne marche pas/)
    expect(screen.queryByRole('checkbox')).toBeNull() // société qui ne l'ouvre pas
  })

  it('TR-67 : « Ne plus demander de code » dit sa durée et part seulement si on la coche', async () => {
    renderLogin()
    const refus = { response: { status: 401, data: { otp_required: true, confiance_jours: 30 } } }
    essayer(refus)
    const envoyer = (code) => {
      api.post.mockClear()
      api.post.mockRejectedValueOnce(refus)
      fireEvent.change(screen.getByLabelText('Code de double vérification'), { target: { value: code } })
      fireEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))
      return api.post.mock.calls[0][1]
    }
    const laCase = await screen.findByRole('checkbox', { name: /Ne plus demander de code sur cet appareil pendant 30 jours/ })
    expect(envoyer('111111')).not.toHaveProperty('trust_device')
    await screen.findByText('Ce code ne marche pas.')
    fireEvent.click(laCase)
    expect(envoyer('222222')).toMatchObject({ trust_device: true })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Vérifier le code' })).toBeEnabled())
  })
})

describe('Login — WIR134/NTSEC28 bannière légale de connexion', () => {
  afterEach(() => { cleanup(); bannerGet.mockClear() })

  it('affiche la bannière résolue par username (au blur)', async () => {
    bannerGet.mockResolvedValueOnce({
      data: { login_banner_text: 'Accès réservé au personnel autorisé.' },
    })
    renderLogin()
    const input = screen.getByPlaceholderText('Entrez votre identifiant')
    fireEvent.change(input, { target: { value: 'reda' } })
    fireEvent.blur(input)
    await waitFor(() => expect(bannerGet).toHaveBeenCalledWith('reda'))
    expect(await screen.findByTestId('login-banner'))
      .toHaveTextContent('Accès réservé au personnel autorisé.')
  })

  it('n’affiche aucun bandeau quand aucune bannière n’est configurée', async () => {
    renderLogin()
    const input = screen.getByPlaceholderText('Entrez votre identifiant')
    fireEvent.change(input, { target: { value: 'sami' } })
    fireEvent.blur(input)
    await waitFor(() => expect(bannerGet).toHaveBeenCalled())
    expect(screen.queryByTestId('login-banner')).not.toBeInTheDocument()
  })
})

// R105-11 — `?next=` ramène à l'écran quitté, jamais vers un autre site.
describe('Login — retour à l’adresse d’origine', () => {
  afterEach(() => cleanup())

  function Arrivee() {
    const { pathname, search } = useLocation()
    return <p data-testid="arrivee">{pathname + search}</p>
  }

  const seConnecter = async (next) => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={[`/login?next=${encodeURIComponent(next)}`]}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<Arrivee />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    fireEvent.change(screen.getByPlaceholderText('Entrez votre identifiant'), { target: { value: 'reda' } })
    fireEvent.change(document.querySelector('input[type="password"]'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }))
    return (await screen.findByTestId('arrivee')).textContent
  }

  it('une adresse interne est reprise', async () => {
    expect(await seConnecter('/calepinage/879?onglet=electrique')).toBe('/calepinage/879?onglet=electrique')
  })

  it.each([
    'https://evil.example/x', '//evil.example/x', '/\\evil.example/x', '/\t/evil.example/x', 'javascript:alert(1)',
  ])('une adresse externe est refusée : %j', async (next) => {
    expect(await seConnecter(next)).not.toMatch(/evil|alert/)
  })

  // Adresse que `new URL` ne sait pas lire : la connexion a réussi, elle doit aboutir.
  it.each(['//', '/\\', '//['])('une adresse illisible n’empêche pas d’entrer : %j', async (next) => {
    expect(await seConnecter(next)).toMatch(/^\/[a-z]/)
  })
})

// TR-15 — mot de passe oublié : demander, ouvrir le lien, revenir.
describe('Mot de passe oublié', () => {
  afterEach(() => { cleanup(); api.post.mockReset(); api.post.mockResolvedValue({ data: {} }) })

  const ouvrir = (adresse) => render(
    <Provider store={makeStore()}>
      <MemoryRouter initialEntries={[adresse]}>
        <Adresse />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
          <Route path="/nouveau-mot-de-passe" element={<NouveauMotDePasse />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
  function Adresse() {
    const { pathname, hash } = useLocation()
    return <p data-testid="adresse">{pathname + hash}</p>
  }
  const taper = (etiquette, value) => fireEvent.change(screen.getByLabelText(etiquette), { target: { value } })
  const appuyer = (name) => fireEvent.click(screen.getByRole('button', { name }))

  it('de la connexion au courriel, sans retaper l’identifiant ni révéler un compte', async () => {
    ouvrir('/login')
    taper('Identifiant', 'salma')
    fireEvent.click(screen.getByRole('link', { name: /Mot de passe oublié/ }))
    expect(screen.getByLabelText('Identifiant ou adresse e-mail')).toHaveValue('salma')
    api.post.mockResolvedValueOnce({ data: { accepte: true, renvoyer_dans_s: 60 } })
    appuyer('Envoyer le lien')
    expect(await screen.findByRole('heading', { name: 'Regardez vos courriels' })).toBeInTheDocument()
    expect(api.post.mock.calls.at(-1).slice(0, 2)).toEqual(['/auth/mot-de-passe-oublie/', { identifiant: 'salma' }])
    expect(screen.getByText(/Si un compte existe pour/)).toHaveTextContent('Si un compte existe pour salma')
    appuyer('Revenir à la connexion')
    expect(screen.getByLabelText('Identifiant')).toHaveValue('salma')
    expect(screen.getByLabelText('Mot de passe')).toHaveFocus()
  })

  it('l’adresse e-mail suffit ; elle ne se recopie pas dans l’identifiant de connexion', async () => {
    ouvrir('/mot-de-passe-oublie')
    taper('Identifiant ou adresse e-mail', ' salma@taqinor.ma ')
    api.post.mockResolvedValueOnce({ data: { accepte: true, renvoyer_dans_s: 60 } })
    appuyer('Envoyer le lien')
    await screen.findByRole('heading', { name: 'Regardez vos courriels' })
    expect(api.post.mock.calls.at(-1)[1]).toEqual({ identifiant: 'salma@taqinor.ma' })
    appuyer('Revenir à la connexion')
    expect(screen.getByLabelText('Identifiant')).toHaveValue('')
  })

  // TR-16 — la limite est dite sur place, et ne dépend pas du compte.
  it('« Renvoyer le lien » trop tôt dit combien attendre', async () => {
    ouvrir('/mot-de-passe-oublie')
    taper('Identifiant ou adresse e-mail', 'salma')
    api.post.mockResolvedValueOnce({ data: { accepte: true, renvoyer_dans_s: 60 } })
    appuyer('Envoyer le lien')
    await screen.findByRole('heading', { name: 'Regardez vos courriels' })
    const zone = screen.getByRole('status')
    expect(zone).toBeEmptyDOMElement()
    for (const [data, phrase] of [
      [{ accepte: false, renvoyer_dans_s: 42 }, 'dans 42 secondes'],
      [{ accepte: false, renvoyer_dans_s: 2710 }, 'dans 46 minutes'],
      [{ accepte: false, renvoyer_dans_s: 3566 }, 'dans une heure'],
      [{ accepte: true, renvoyer_dans_s: 60 }, 'Un autre lien vient de partir, si le compte existe.'],
    ]) {
      api.post.mockResolvedValueOnce({ data })
      appuyer('Renvoyer le lien')
      await waitFor(() => expect(zone).toHaveTextContent(phrase))
    }
    api.post.mockRejectedValueOnce({ response: { status: 429, data: {} } })
    appuyer('Renvoyer le lien')
    await waitFor(() => expect(zone).toHaveTextContent('Trop de demandes depuis votre connexion internet.'))
    expect(zone).toHaveTextContent('Recommencez dans 60 secondes.')
  })

  it('l’attente descend à l’écran, puis dit qu’on peut redemander', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      ouvrir('/mot-de-passe-oublie')
      taper('Identifiant ou adresse e-mail', 'salma')
      api.post.mockResolvedValueOnce({ data: { accepte: false, renvoyer_dans_s: 30 } })
      appuyer('Envoyer le lien')
      // Dite une fois à voix haute ; le compte à rebours, lui, ne parle pas à chaque seconde.
      expect(await screen.findByRole('timer')).toHaveTextContent('dans 30 secondes')
      expect(screen.getByRole('status')).toHaveTextContent('dans 30 secondes')
      expect(screen.getByRole('status')).not.toContainElement(screen.getByRole('timer'))
      await act(() => vi.advanceTimersByTimeAsync(5000))
      expect(screen.getByRole('timer')).toHaveTextContent(/dans 2[45] secondes/)
      expect(screen.getByRole('status')).toHaveTextContent('dans 30 secondes')
      await act(() => vi.advanceTimersByTimeAsync(26000))
      expect(screen.getByRole('status')).toHaveTextContent('Vous pouvez en demander un autre.')
    } finally {
      vi.useRealTimers()
    }
  })

  it('une première demande trop proche d’une autre le dit tout de suite', async () => {
    ouvrir('/mot-de-passe-oublie')
    taper('Identifiant ou adresse e-mail', 'salma')
    api.post.mockResolvedValueOnce({ data: { accepte: false, renvoyer_dans_s: 30 } })
    appuyer('Envoyer le lien')
    expect(await screen.findByRole('timer')).toHaveTextContent('dans 30 secondes')
  })

  it('le lien ouvre le choix, puis ramène à la connexion', async () => {
    api.post.mockResolvedValueOnce({ data: { etat: 'valide', identifiant: 'salma', longueur_minimale: 12 } })
    ouvrir('/nouveau-mot-de-passe#jeton-recu')
    expect(await screen.findByText('salma')).toBeInTheDocument()
    expect(screen.getByTestId('adresse')).toHaveTextContent(/^\/nouveau-mot-de-passe$/)
    api.post.mockRejectedValueOnce({ response: { status: 400, data: { mot_de_passe: ['Il est trop court.'] } } })
    taper('Nouveau mot de passe', '123')
    appuyer('Enregistrer')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Il est trop court.'))
    expect(screen.getByLabelText('Nouveau mot de passe')).toHaveAccessibleDescription(/^Au moins 12 caractères, sans signe obligatoire\. Vos autres appareils seront déconnectés\. Il est trop court/)
    taper('Nouveau mot de passe', 'Toiture-solaire-2027')
    appuyer('Enregistrer')
    expect(await screen.findByText(/Votre nouveau mot de passe est enregistré/)).toBeInTheDocument()
    expect(api.post.mock.calls.at(-1).slice(0, 2)).toEqual([
      '/auth/mot-de-passe-oublie/choisir/', { jeton: 'jeton-recu', mot_de_passe: 'Toiture-solaire-2027' }])
    expect(screen.getByLabelText('Identifiant')).toHaveValue('salma')
  })

  // TR-23, TR-24
  it('une invitation se dit telle, ouverte comme expirée', async () => {
    api.post.mockClear()
    api.post.mockResolvedValueOnce({ data: { etat: 'valide', identifiant: 'salma', invitation: true } })
    ouvrir('/nouveau-mot-de-passe#recu')
    expect(await screen.findByRole('heading', { name: 'Bienvenue' })).toBeInTheDocument()
    appuyer('Enregistrer')
    expect(screen.getByLabelText('Mot de passe')).toHaveAccessibleDescription(/Tapez le mot de passe que vous choisissez/)
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/autres appareils/)).toBeNull()
    cleanup()
    api.post.mockResolvedValueOnce({ data: { etat: 'expire', identifiant: 'salma', invitation: true } })
    ouvrir('/nouveau-mot-de-passe#vieux')
    expect(await screen.findByRole('heading', { name: 'Cette invitation ne sert plus' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Renvoyer un lien' })).toBeNull()
  })

  it.each([
    [{ 'retry-after': '900' }, 'Recommencez dans 15 minutes.'],
    [{}, 'Recommencez dans 60 secondes.'],
  ])('invitation : trop de demandes, à l’ouverture puis à l’enregistrement, avec l’attente (%j)', async (headers, attente) => {
    const limite = { response: { status: 429, headers, data: {} } }
    api.post.mockRejectedValueOnce(limite)
    ouvrir('/nouveau-mot-de-passe#recu')
    expect(await screen.findByRole('alert')).toHaveTextContent(`Trop de demandes depuis votre connexion internet. ${attente}`)
    api.post.mockResolvedValueOnce({ data: { etat: 'valide', identifiant: 'salma', invitation: true } })
    appuyer('Recommencer')
    await screen.findByRole('heading', { name: 'Bienvenue' })
    taper('Mot de passe', 'Toiture-solaire-2027')
    api.post.mockRejectedValueOnce(limite)
    appuyer('Enregistrer')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(attente))
    expect(screen.getByLabelText('Mot de passe')).toHaveValue('Toiture-solaire-2027')
  })

  it('une coupure n’est pas un mauvais lien', async () => {
    api.post.mockRejectedValueOnce({ message: 'Network Error' })
    ouvrir('/nouveau-mot-de-passe#jeton-recu')
    expect(await screen.findByRole('alert')).toHaveTextContent('Le serveur ne répond pas.')
    api.post.mockResolvedValueOnce({ data: { etat: 'valide', identifiant: 'salma' } })
    appuyer('Recommencer')
    expect(await screen.findByLabelText('Nouveau mot de passe')).toBeInTheDocument()
  })

  // TR-17
  it('un lien expiré dit pourquoi et se remplace sur place', async () => {
    api.post.mockResolvedValueOnce({ data: { etat: 'expire', identifiant: 'salma' } })
    ouvrir('/nouveau-mot-de-passe#vieux')
    const titre = await screen.findByRole('heading', { name: 'Ce lien a expiré' })
    await waitFor(() => expect(titre).toHaveFocus()) // l'écran a changé : il se lit
    expect(document.title).toBe('Ce lien a expiré')
    expect(screen.getByText(/Un lien sert pendant 30 minutes/)).toBeInTheDocument()
    api.post.mockRejectedValueOnce({ message: 'Network Error' })
    appuyer('Renvoyer un lien')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Le serveur ne répond pas.'))
    api.post.mockResolvedValueOnce({ data: { accepte: true, renvoyer_dans_s: 60 } })
    appuyer('Renvoyer un lien')
    expect(await screen.findByRole('heading', { name: 'Regardez vos courriels' })).toBeInTheDocument()
    expect(api.post.mock.calls.at(-1).slice(0, 2)).toEqual(['/auth/mot-de-passe-oublie/', { identifiant: 'salma' }])
  })

  it('un lien qui expire pendant la saisie le dit aussi', async () => {
    api.post.mockResolvedValueOnce({ data: { etat: 'valide', identifiant: 'salma' } })
    ouvrir('/nouveau-mot-de-passe#lent')
    await screen.findByText('salma')
    api.post.mockRejectedValueOnce({ response: { status: 404, data: { code: 'lien_expire', detail: 'Ce lien a expiré.' } } })
    taper('Nouveau mot de passe', 'Toiture-solaire-2027')
    appuyer('Enregistrer')
    expect(await screen.findByRole('button', { name: 'Renvoyer un lien' })).toBeInTheDocument()
  })

  it.each([['utilise', 'Ce lien a déjà servi'], ['inconnu', 'Ce lien ne marche pas']])(
    'un lien %s dit pourquoi', async (etat, titre) => {
      api.post.mockResolvedValueOnce({ data: { etat, identifiant: '' } })
      ouvrir('/nouveau-mot-de-passe#x')
      expect(await screen.findByRole('heading', { name: titre })).toBeInTheDocument()
    })
})

describe('Login — application rouverte après la fin de l’accès', () => {
  afterEach(() => {
    cleanup()
    noterAccesRouvert()
  })
  const refus = (code) => ({ response: { status: 401, data: { code } } })

  it('dit que le compte est fermé, au lieu de laisser essayer un mot de passe', () => {
    expect(signalerArret(refus('compte_ferme'))).toBe(false)
    renderLogin()
    expect(screen.getByText(/Le compte ouvert sur cet appareil est fermé/)).toBeInTheDocument()
  })

  it('dit que la société est suspendue', () => {
    signalerArret(refus('societe_suspendue'))
    renderLogin()
    expect(screen.getByText(/L'accès de votre société est suspendu/)).toBeInTheDocument()
  })

  it('dit que le compte n’a pas encore de rôle (REP-3)', () => {
    signalerArret(refus('compte_sans_role'))
    renderLogin()
    expect(screen.getByText(/Votre compte n'a pas encore de rôle/)).toBeInTheDocument()
  })

  it('une séance simplement finie ne dit rien, et une connexion réussie efface la phrase', async () => {
    signalerArret(refus('token_not_valid'))
    const { unmount } = renderLogin()
    expect(screen.queryByText(/est fermé|est suspendu/)).toBeNull()
    unmount()
    signalerArret(refus('compte_ferme'))
    renderLogin()
    api.post.mockResolvedValueOnce({ data: { role: 'normal', permissions: [] } })
    fireEvent.change(screen.getByLabelText('Identifiant'), { target: { value: 'autre' } })
    fireEvent.change(screen.getByLabelText('Mot de passe', { selector: 'input' }), { target: { value: 'Mdp-essai-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    cleanup()
    renderLogin()
    expect(screen.queryByText(/est fermé/)).toBeNull()
  })
})
