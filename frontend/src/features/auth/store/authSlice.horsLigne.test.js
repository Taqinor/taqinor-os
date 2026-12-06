import { describe, it, expect, vi, beforeEach } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'

// ADEP33 (C-ADEP-021) — `fetchMe` distingue un REFUS d'authentification
// (401/403 → déconnexion, comme avant) d'une PANNE (pas de réponse, 5xx →
// session courante conservée, `sessionInconnue` vrai). Avant : un échec réseau
// ou un 503 pendant une relance en cours de session (PreferencesPanel,
// PresentationModeToggle, DemoOnboardingSection, PortailMotDePasse) déconnectait
// l'utilisateur exactement comme un 401.
// Test-du-test : remettre `isAuthenticated = false` inconditionnel dans
// `fetchMe.rejected` ⇒ les cas réseau et 503 échouent.

const { get } = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: { get, post: vi.fn() } }))

import authReducer, {
  CLE_PROFIL_GARDE, fetchMe, ouvrirDepuisProfilGarde, setCredentials,
} from './authSlice'

const PROFIL = { user: { username: 'meriem' }, menu_tier: 'admin', permissions: ['ventes.view'] }

const storeConnecte = () => {
  const store = configureStore({ reducer: { auth: authReducer } })
  store.dispatch(setCredentials(PROFIL))
  return store
}

const erreurHttp = (status) => Object.assign(new Error(`HTTP ${status}`), {
  response: { status, data: { detail: 'x' } },
})

beforeEach(() => { get.mockReset() })

describe('ADEP33 — fetchMe hors ligne / panne serveur', () => {
  it('échec réseau (aucune réponse) : la session reste, sessionInconnue vrai', async () => {
    const store = storeConnecte()
    get.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { request: {} }))
    const action = await store.dispatch(fetchMe())
    expect(action.payload).toEqual({ status: null, reseau: true, expire: false })
    const auth = store.getState().auth
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.sessionInconnue).toBe(true)
    expect(auth.user).toEqual({ username: 'meriem' })
    expect(auth.permissions).toEqual(['ventes.view'])
    expect(auth.loading).toBe(false)
  })

  it('503 : la session reste, sessionInconnue vrai', async () => {
    const store = storeConnecte()
    get.mockRejectedValueOnce(erreurHttp(503))
    const action = await store.dispatch(fetchMe())
    expect(action.payload).toEqual({ status: 503, reseau: false, expire: false })
    const auth = store.getState().auth
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.sessionInconnue).toBe(true)
    expect(auth.role).toBe('admin')
  })

  it.each([401, 403])('%i : déconnecte comme avant', async (status) => {
    const store = storeConnecte()
    get.mockRejectedValueOnce(erreurHttp(status))
    const action = await store.dispatch(fetchMe())
    expect(action.payload).toEqual({ status, reseau: false, expire: false })
    const auth = store.getState().auth
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.sessionInconnue).toBe(false)
  })

  it('démarrage à froid hors ligne : jamais authentifié par une panne', async () => {
    const store = configureStore({ reducer: { auth: authReducer } })
    get.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { request: {} }))
    await store.dispatch(fetchMe())
    const auth = store.getState().auth
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.sessionInconnue).toBe(true)
    expect(auth.loading).toBe(false)
  })

  it('un fetchMe réussi après une panne lève sessionInconnue', async () => {
    const store = storeConnecte()
    get.mockRejectedValueOnce(erreurHttp(502))
    await store.dispatch(fetchMe())
    expect(store.getState().auth.sessionInconnue).toBe(true)
    get.mockResolvedValueOnce({ data: { username: 'meriem', menu_tier: 'admin' } })
    await store.dispatch(fetchMe())
    expect(store.getState().auth.sessionInconnue).toBe(false)
    expect(store.getState().auth.isAuthenticated).toBe(true)
  })

  it('J3 — délai dépassé : `expire` vrai (serveur lent, pas injoignable) ; lecture à 60 s sans toast', async () => {
    const store = storeConnecte()
    get.mockRejectedValueOnce(Object.assign(new Error('timeout of 60000ms exceeded'), { code: 'ECONNABORTED', request: {} }))
    const action = await store.dispatch(fetchMe())
    expect(action.payload).toEqual({ status: null, reseau: true, expire: true })
    expect(get).toHaveBeenCalledWith('/auth/me/', { silencieuxExpiration: true, timeout: 60000 })
    expect(store.getState().auth.isAuthenticated).toBe(true)
  })
})

// AVIS340 — profil gardé sur l'appareil : écrit à chaque relecture réussie (sans jeton), relu pour ouvrir
// l'appli sans réseau, oublié à la déconnexion et sur un 401/403.
describe('AVIS340 — profil gardé pour rouvrir l’appli sans réseau', () => {
  beforeEach(() => { localStorage.clear() })
  const garde = () => JSON.parse(localStorage.getItem(CLE_PROFIL_GARDE) || 'null')?.profil ?? null
  const PROFIL_TECH = { username: 'tech', menu_tier: 'normal', permissions: ['visites.view'] }

  it('relecture réussie : profil gardé, sans aucune clé de jeton', async () => {
    const store = configureStore({ reducer: { auth: authReducer } })
    get.mockResolvedValueOnce({ data: { ...PROFIL_TECH, access_token: 'x' } })
    await store.dispatch(fetchMe())
    expect(garde()).toEqual(PROFIL_TECH)
  })

  it('démarrage à froid : ouvre avec le profil gardé, session « inconnue » jusqu’au retour du réseau', async () => {
    get.mockResolvedValueOnce({ data: PROFIL_TECH })
    await configureStore({ reducer: { auth: authReducer } }).dispatch(fetchMe())
    const froid = configureStore({ reducer: { auth: authReducer } })
    expect(froid.dispatch(ouvrirDepuisProfilGarde())).toBe(true)
    const auth = froid.getState().auth
    expect(auth).toMatchObject({ isAuthenticated: true, sessionInconnue: true, depuisProfilGarde: true, role: 'normal' })
    expect(auth.permissions).toEqual(['visites.view'])
    get.mockResolvedValueOnce({ data: PROFIL_TECH })
    await froid.dispatch(fetchMe())
    expect(froid.getState().auth).toMatchObject({ sessionInconnue: false, depuisProfilGarde: false })
  })

  it('aucun profil gardé : rien n’est ouvert', () => {
    const store = configureStore({ reducer: { auth: authReducer } })
    expect(store.dispatch(ouvrirDepuisProfilGarde())).toBe(false)
    expect(store.getState().auth.isAuthenticated).toBe(false)
  })

  it.each([401, 403])('%i à la relecture : profil oublié et session fermée', async (status) => {
    const store = configureStore({ reducer: { auth: authReducer } })
    get.mockResolvedValueOnce({ data: PROFIL_TECH })
    await store.dispatch(fetchMe())
    get.mockRejectedValueOnce(erreurHttp(status))
    await store.dispatch(fetchMe())
    expect(garde()).toBeNull()
    expect(store.getState().auth).toMatchObject({ isAuthenticated: false, depuisProfilGarde: false })
  })

  it('déconnexion (`taqinor:auth-logout`) : profil oublié', async () => {
    get.mockResolvedValueOnce({ data: PROFIL_TECH })
    await configureStore({ reducer: { auth: authReducer } }).dispatch(fetchMe())
    expect(garde()).not.toBeNull()
    window.dispatchEvent(new Event('taqinor:auth-logout'))
    expect(garde()).toBeNull()
  })
})
