import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* Bug corrigé — la modale « Session expirée » s'ouvrait sur une page PUBLIQUE.
   ----------------------------------------------------------------------------
   L'intercepteur d'`api/axios.js` traitait TOUT enchaînement « 401 puis refresh
   en échec » comme une session expirée, sans jamais vérifier qu'une session
   existait au départ. Sur une vitrine publique (ex. `/ui`, sans backend), les
   providers globaux montés dans `main.jsx` émettent des appels authentifiés dès
   le montage → 401 → la modale s'ouvrait par-dessus toute la page et son
   overlay Radix (`data-state="open"`) bloquait TOUS les clics.

   Ces tests prouvent les deux moitiés : un 401 SANS session n'ouvre PAS la
   modale, et un 401 AVEC session l'ouvre TOUJOURS (la vraie protection est
   intacte). Le scénario est joué de bout en bout : vraie instance axios, vrai
   SessionProvider, vrai store. */

// Le refresh silencieux ÉCHOUE — c'est exactement le chemin « 401 non
// rejouable » qui menait à `emitSessionExpired()`.
// Un vrai refus du serveur (401) : une panne réseau du refresh n'expire plus la
// session (ERR-JPB-REFRESH-MUET-SESSION-EXPIREE, dernier test de ce fichier).
vi.mock('../api/refreshCoordinator', async (importOriginal) => {
  const refus = () => Object.assign(new Error('refresh KO'), { response: { status: 401 } })
  return {
    ...(await importOriginal()),
    refreshSession: vi.fn(() => Promise.reject(refus())),
    reprendreApresPanne: vi.fn(() => Promise.reject(new Error('panne persistante'))),
    default: vi.fn(() => Promise.reject(refus())),
  }
})

// AERR51 — l'avis « enregistrement à refaire » passe par toastInfo.
vi.mock('../lib/toast', async (importOriginal) => ({
  ...(await importOriginal()),
  toastInfo: vi.fn(),
}))

const { default: api } = await import('../api/axios')
const { toastInfo } = await import('../lib/toast')
const { brancherSourceDeSession } = await import('./session-bridge')
const { useDirtyGuard } = await import('../ui/useDirtyGuard')
const { ConfirmProvider } = await import('./ConfirmProvider')
const { SessionProvider } = await import('./SessionProvider')
const { refreshSession, reprendreApresPanne } = await import('../api/refreshCoordinator')
const { _resetJournalPourTests } = await import('../lib/journalProblemes')
const { default: authReducer, setCredentials } = await import(
  '../features/auth/store/authSlice')

const TITRE_MODALE = 'Session expirée'

const adapter401 = async (config) => {
  const error = new Error('Request failed with status code 401')
  error.config = config
  error.response = { status: 401, data: {}, headers: {}, config }
  throw error
}

let adapterInitial
let store

const monterAvecStore = () => {
  brancherSourceDeSession(() => store.getState().auth.isAuthenticated)
  return render(
    <Provider store={store}>
      <SessionProvider>
        <p>contenu public</p>
      </SessionProvider>
    </Provider>,
  )
}

// Un 401 attendu : on avale le rejet pour ne pas polluer le run.
const declencher401 = async () => {
  await expect(api.get('/auth/me/')).rejects.toBeTruthy()
}

beforeEach(() => {
  adapterInitial = api.defaults.adapter
  api.defaults.adapter = adapter401
  store = configureStore({ reducer: { auth: authReducer } })
})

afterEach(() => {
  api.defaults.adapter = adapterInitial
  // Débranche la source de session (repli « aucune session »).
  brancherSourceDeSession(null)
  vi.clearAllMocks()
})

describe('Modale « Session expirée » — seulement s\'il y avait une session', () => {
  it("n'ouvre PAS la modale sur un 401 sans session (page publique)", async () => {
    monterAvecStore()
    expect(store.getState().auth.isAuthenticated).toBe(false)

    await declencher401()
    // Laisse le temps à un éventuel événement + rendu de se produire.
    await waitFor(() => expect(screen.getByText('contenu public')).toBeTruthy())

    expect(screen.queryByText(TITRE_MODALE)).toBeNull()
    // Aucun overlay/dialog ne recouvre la page : les clics passent.
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('ouvre TOUJOURS la modale sur un 401 avec session (protection intacte)', async () => {
    store.dispatch(setCredentials({ user: { username: 'reda' } }))
    monterAvecStore()
    expect(store.getState().auth.isAuthenticated).toBe(true)

    await declencher401()

    expect(await screen.findByText(TITRE_MODALE)).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('rouvre la modale quand la session a été perdue puis retrouvée', async () => {
    // La source est LUE à l'instant de la décision (jamais figée au montage) :
    // un login survenu après le montage doit être vu par la couche API.
    monterAvecStore()

    await declencher401()
    // `waitFor` laisse React vidanger un éventuel rendu de modale avant qu'on
    // affirme son absence (sans ça l'assertion passerait même sans le correctif).
    await waitFor(() => expect(screen.getByText('contenu public')).toBeTruthy())
    expect(screen.queryByText(TITRE_MODALE)).toBeNull()

    store.dispatch(setCredentials({ user: { username: 'reda' } }))
    await declencher401()

    expect(await screen.findByText(TITRE_MODALE)).toBeTruthy()
  })

  it("un refresh en 502 avec session : ligne de journal, reprise, et PAS de modale", async () => {
    _resetJournalPourTests()
    const balise = vi.fn(() => Promise.resolve({ status: 201 }))
    vi.stubGlobal('fetch', balise)
    const panne = Object.assign(new Error('Bad Gateway'), {
      config: { url: '/api/django/auth/token/refresh/', method: 'post' },
      response: { status: 502 },
    })
    refreshSession.mockRejectedValueOnce(panne)
    store.dispatch(setCredentials({ user: { username: 'reda' } }))
    monterAvecStore()

    await declencher401()

    expect(reprendreApresPanne).toHaveBeenCalledTimes(1)
    expect(balise).toHaveBeenCalledTimes(1)
    const corps = JSON.parse(balise.mock.calls[0][1].body)
    expect(corps.genre).toBe('serveur')
    expect(corps.statut_reponse).toBe(502)
    expect(corps.route).toBe('/api/django/auth/token/refresh/')
    await waitFor(() => expect(screen.getByText('contenu public')).toBeTruthy())
    expect(screen.queryByText(TITRE_MODALE)).toBeNull()
    vi.unstubAllGlobals()
  })
})

// R105-11 — « Aller à la page de connexion » garde l'adresse de l'écran quitté.
describe('R105-11 — aller à la page de connexion', () => {
  it('emporte l’adresse d’origine dans `?next=`', async () => {
    const lieu = { pathname: '/calepinage/879', search: '?onglet=electrique', hash: '', href: '' }
    store.dispatch(setCredentials({ user: { username: 'reda' } }))
    monterAvecStore()
    await declencher401()
    expect(await screen.findByText(TITRE_MODALE)).toBeTruthy()
    vi.stubGlobal('location', lieu)
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Aller à la page de connexion' }))
      await waitFor(() => expect(lieu.href).toBe('/login?next=%2Fcalepinage%2F879%3Fonglet%3Delectrique'))
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('ce que l’écran promet de la saisie en cours', () => {
  function Formulaire() {
    useDirtyGuard(true)
    return <input aria-label="Nom du lead" defaultValue="tapé" />
  }

  it('gardée ici, perdue par la page de connexion : les deux sont dits avant de choisir', async () => {
    store.dispatch(setCredentials({ user: { username: 'reda' } }))
    brancherSourceDeSession(() => store.getState().auth.isAuthenticated)
    render(
      <Provider store={store}>
        <ConfirmProvider><SessionProvider><Formulaire /></SessionProvider></ConfirmProvider>
      </Provider>,
    )
    await declencher401()
    expect(await screen.findByText(/ce que vous avez tapé est gardé.*page de connexion, il serait perdu/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Aller à la page de connexion' }))
    expect(await screen.findByText(/n'est pas enregistré et sera perdu/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByText(/sera perdu/)).toBeNull())
    expect(screen.getByText(TITRE_MODALE)).toBeTruthy()
    expect(screen.getByLabelText('Nom du lead')).toHaveValue('tapé')
  })

  it('un 401 sans session dit quoi faire, jamais « Informations d’authentification »', async () => {
    api.defaults.adapter = async (config) => {
      throw Object.assign(new Error('401'), { config, response: {
        status: 401, headers: {}, config,
        data: { detail: "Informations d'authentification non fournies.", error: { code: 'not_authenticated' } },
      } })
    }
    const err = await api.get('/crm/leads/').catch((e) => e)
    expect(err.response.data.detail).toBe("Vous n'êtes plus connecté. Reconnectez-vous, puis recommencez.")
  })
})

describe("AERR51 — après reconnexion, dire que l'écriture refusée n'est pas partie", () => {
  const reconnecter = async () => {
    api.defaults.adapter = async (config) => ({
      data: { role: 'admin' }, status: 200, statusText: 'OK', headers: {}, config,
    })
    fireEvent.change(screen.getByLabelText('Nom d’utilisateur'), { target: { value: 'reda' } })
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Se reconnecter' }))
    await waitFor(() => expect(screen.queryByText(TITRE_MODALE)).toBeNull())
  }

  it("PATCH refusé en 401 puis reconnexion : avis d'enregistrement à refaire", async () => {
    store.dispatch(setCredentials({ user: { username: 'reda' } }))
    monterAvecStore()
    await expect(api.patch('/crm/clients/1/', { nom: 'x' })).rejects.toBeTruthy()
    expect(await screen.findByText(TITRE_MODALE)).toBeTruthy()
    await reconnecter()
    expect(toastInfo).toHaveBeenCalledTimes(1)
    expect(toastInfo.mock.calls[0][0]).toMatch(/n'est pas parti/)
  })

  it('GET refusé en 401 puis reconnexion : aucun avis', async () => {
    store.dispatch(setCredentials({ user: { username: 'reda' } }))
    monterAvecStore()
    await declencher401()
    expect(await screen.findByText(TITRE_MODALE)).toBeTruthy()
    await reconnecter()
    expect(toastInfo).not.toHaveBeenCalled()
  })
})

describe('TR-22 — la reconnexion sur place rend la saisie', () => {
  const repondre = (status, data) => {
    api.defaults.adapter = async (config) => {
      if (status === 200) return { data, status, statusText: 'OK', headers: {}, config }
      throw Object.assign(new Error(String(status)), { config, response: { status, data, headers: {}, config } })
    }
  }
  const ecrire = (libelle, value) => fireEvent.change(screen.getByLabelText(libelle), { target: { value } })
  const valider = () => fireEvent.click(screen.getByRole('button', { name: 'Se reconnecter' }))

  it('un texte commencé survit, même avec la double vérification', async () => {
    store.dispatch(setCredentials({ user: { username: 'salma' } }))
    brancherSourceDeSession(() => store.getState().auth.isAuthenticated)
    render(
      <Provider store={store}>
        <SessionProvider><textarea aria-label="Note de visite" /></SessionProvider>
      </Provider>,
    )
    const note = screen.getByLabelText('Note de visite')
    fireEvent.change(note, { target: { value: 'Toiture plate, accès par la cour' } })
    await declencher401()
    expect(await screen.findByText(TITRE_MODALE)).toBeTruthy()
    // Le compte est déjà écrit : il ne reste que le mot de passe.
    expect(screen.getByLabelText('Nom d’utilisateur')).toHaveValue('salma')

    repondre(401, { detail: 'x' })
    ecrire('Mot de passe', 'faux')
    valider()
    expect(await screen.findByRole('alert')).toHaveTextContent('Identifiant ou mot de passe incorrect.')

    repondre(401, { otp_required: true, detail: 'Double authentification requise.' })
    ecrire('Mot de passe', 'bon')
    valider()
    const code = await screen.findByLabelText('Code de double authentification')
    expect(screen.queryByRole('alert')).toBeNull()

    const envois = []
    repondre(200, { role: 'normal' })
    const ok = api.defaults.adapter
    api.defaults.adapter = (config) => { envois.push(config); return ok(config) }
    fireEvent.change(code, { target: { value: ' 123456 ' } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Se reconnecter' })).toBeEnabled())
    valider()
    await waitFor(() => expect(screen.queryByText(TITRE_MODALE)).toBeNull())
    expect(JSON.parse(envois[0].data)).toEqual({ username: 'salma', password: 'bon', otp: '123456' })
    expect(screen.getByLabelText('Note de visite')).toBe(note)
    expect(note).toHaveValue('Toiture plate, accès par la cour')
  })
})

describe('société suspendue pendant le travail', () => {
  const TITRE = "L'accès de votre société est suspendu"
  const refuser = (corps, statut = 403) => async (config) => {
    throw Object.assign(new Error('refus'), { config, response: { status: statut, data: corps, headers: {}, config } })
  }
  const SUSPENDUE = { code: 'societe_suspendue', detail: TITRE }

  it("s'arrête une seule fois, garde la page, et repart quand l'accès revient", async () => {
    store.dispatch(setCredentials({ user: { username: 'salma' } }))
    monterAvecStore()
    api.defaults.adapter = refuser(SUSPENDUE)
    await expect(Promise.all([api.get('/crm/leads/'), api.get('/ventes/devis/')])).rejects.toBeTruthy()
    expect(await screen.findAllByText(TITRE)).toHaveLength(1)
    expect(screen.queryByText(TITRE_MODALE)).toBeNull()
    expect(screen.getByText('contenu public')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText("L'accès est toujours suspendu.")).toBeTruthy()

    api.defaults.adapter = async (config) => ({ status: 200, data: {}, headers: {}, config })
    await new Promise((r) => { setTimeout(r, 450) }) // le bouton ignore un deuxième appui immédiat
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByText(TITRE)).toBeNull())
  })

  it.each([
    [403, 'societe_suspendue', TITRE],
    [401, 'compte_ferme', 'Votre compte est fermé'],
  ])('refus %i %s au rafraîchissement du jeton : la raison, jamais « reconnectez-vous »', async (statut, code, titre) => {
    refreshSession.mockRejectedValueOnce(Object.assign(new Error('refus'), { response: { status: statut, data: { code } } }))
    store.dispatch(setCredentials({ user: { username: 'salma' } }))
    monterAvecStore()
    await declencher401()
    expect(await screen.findByText(titre)).toBeTruthy()
    await declencher401() // l'appel suivant n'a plus de jeton : 401 sans raison
    expect(screen.getByText(titre)).toBeTruthy()
    expect(screen.queryByText(TITRE_MODALE)).toBeNull()
  })

  it("sans rôle : l'écran dit à qui en demander un, garde la page et sait réessayer (REP-3)", async () => {
    store.dispatch(setCredentials({ user: { username: 'salma' } }))
    monterAvecStore()
    api.defaults.adapter = refuser({ code: 'compte_sans_role', detail: 'x' })
    await expect(api.get('/crm/leads/')).rejects.toBeTruthy()
    expect(await screen.findByText("Votre compte n'a pas encore de rôle")).toBeTruthy()
    expect(screen.getByText(/Demandez-en un à un administrateur/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Se déconnecter' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Votre compte est toujours sans rôle.')).toBeTruthy()
    expect(screen.getByText('contenu public')).toBeTruthy()
  })

  it('sans rôle ici mais dans une seconde société : le panneau y mène (REP-3)', async () => {
    store.dispatch(setCredentials({ user: { username: 'salma', active_company_id: 1,
      societes_operables: [{ id: 1, nom: 'Ici' }, { id: 2, nom: 'Là-bas' }] } }))
    monterAvecStore()
    const envois = []
    api.defaults.adapter = async (config) => {
      if (config.url.endsWith('/auth/switch-company/')) envois.push(JSON.parse(config.data))
      return refuser({ code: 'compte_sans_role', detail: 'x' })(config)
    }
    await expect(api.get('/crm/leads/')).rejects.toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Ouvrir Là-bas' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ouvrir Ici' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Là-bas' }))
    expect(await screen.findByText(/« Là-bas » n'a pas pu s'ouvrir/)).toBeTruthy()
    expect(envois).toEqual([{ company_id: 2 }])
  })

  it("un refus de droit ordinaire n'arrête rien", async () => {
    store.dispatch(setCredentials({ user: { username: 'salma' } }))
    monterAvecStore()
    api.defaults.adapter = refuser({ detail: 'Réservé au Directeur.' })
    await expect(api.get('/crm/leads/')).rejects.toBeTruthy()
    await waitFor(() => expect(screen.getByText('contenu public')).toBeTruthy())
    expect(screen.queryByText(TITRE)).toBeNull()
  })
})

describe('rôle changé pendant la séance', () => {
  const PHRASE = /Vos droits ont changé/
  const jouer = async (profil) => {
    const lus = []
    store.dispatch(setCredentials({ user: { username: 'yassine' }, role_nom: 'Technicien', permissions: ['stock_voir', 'crm_voir'] }))
    monterAvecStore()
    api.defaults.adapter = async (config) => {
      if (config.url.endsWith('/auth/me/')) { lus.push(config.url); return { status: 200, data: profil, headers: {}, config } }
      throw Object.assign(new Error('refus'), {
        config, response: { status: 403, data: { detail: 'Non.', error: { code: 'permission_denied' } }, headers: {}, config },
      })
    }
    await expect(api.get('/crm/leads/')).rejects.toBeTruthy()
    await waitFor(() => expect(lus).toHaveLength(1))
    await waitFor(() => expect(store.getState().auth.loading).toBe(false))
    await expect(api.get('/crm/clients/')).rejects.toBeTruthy()
    return lus
  }

  it('le premier refus relit le profil : le menu suit le nouveau rôle, et la personne le lit', async () => {
    const lus = await jouer({ id: 5, role_nom: 'Magasinier', menu_tier: 'normal', permissions: ['stock_voir'] })
    expect(store.getState().auth.permissions).toEqual(['stock_voir'])
    expect(toastInfo).toHaveBeenCalledWith(expect.stringMatching(PHRASE))
    expect(lus).toHaveLength(1) // une relecture par minute au plus
  })

  it("un droit gagné se voit au retour sur l'onglet", async () => {
    store.dispatch(setCredentials({ user: { username: 'lina' }, role_nom: 'Magasinier', permissions: ['stock_voir'] }))
    monterAvecStore()
    const profil = { id: 6, role_nom: 'Commercial', menu_tier: 'normal', permissions: ['crm_voir', 'stock_voir'] }
    api.defaults.adapter = async (config) => ({ status: 200, data: profil, headers: {}, config })
    fireEvent(document, new Event('visibilitychange'))
    await waitFor(() => expect(store.getState().auth.permissions).toContain('crm_voir'))
    await waitFor(() => expect(toastInfo).toHaveBeenCalledWith(expect.stringMatching(PHRASE)))
  })

  it('sans changement de rôle, rien ne se dit', async () => {
    await jouer({ id: 5, role_nom: 'Technicien', menu_tier: 'normal', permissions: ['crm_voir', 'stock_voir'] })
    expect(toastInfo).not.toHaveBeenCalled()
  })
})
