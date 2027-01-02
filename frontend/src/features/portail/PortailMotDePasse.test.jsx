import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import authReducer from '../auth/store/authSlice'

/* ADOC119 — l'écran de mot de passe temporaire sert les TROIS portées et
   renvoie vers `portalHomePath(user)`. Le « serveur de test » est l'axios
   simulé : POST /auth/change-password/ puis GET /auth/me/ (drapeau tombé). */

const serveur = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }))
vi.mock('../../api/axios', () => ({ default: serveur }))

import PortailMotDePasse from './PortailMotDePasse.jsx'
import PortailClientMotDePasse from './client/PortailClientMotDePasse.jsx'
import { cheminMotDePassePortail } from './portalScope'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderPour(portee, doitChanger = true) {
  const user = { id: 1, portee, must_change_password: doitChanger }
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        user, role: 'normal', role_nom: null, permissions: [],
        modulesDesactives: [], isAuthenticated: true, loading: false,
      },
    },
  })
  serveur.post.mockResolvedValue({ data: {} })
  serveur.get.mockResolvedValue({ data: { ...user, must_change_password: false } })
  const home = `/portail/${portee.replace('portail_', '')}`
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[cheminMotDePassePortail(portee)]}>
        <Routes>
          <Route path={cheminMotDePassePortail(portee)} element={<PortailMotDePasse />} />
          <Route path={home} element={<div>ACCUEIL {home}</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
  return home
}

function soumettre(libelle = 'Mot de passe temporaire') {
  fireEvent.change(screen.getByLabelText(libelle), { target: { value: 'tmp-123' } })
  fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), { target: { value: 'Solide-2026-xyz' } })
  fireEvent.change(screen.getByLabelText('Confirmez le nouveau mot de passe'), { target: { value: 'Solide-2026-xyz' } })
  fireEvent.click(screen.getByRole('button', { name: /Valider mon mot de passe/ }))
}

describe('PortailMotDePasse — ADOC119', () => {
  it.each(['portail_fournisseur', 'portail_partenaire', 'portail_client'])(
    '%s : change le mot de passe puis va à l’accueil de sa portée',
    async (portee) => {
      const home = renderPour(portee)
      soumettre()
      await waitFor(() => expect(serveur.post).toHaveBeenCalledWith(
        '/auth/change-password/',
        { current_password: 'tmp-123', new_password: 'Solide-2026-xyz' },
      ))
      expect(await screen.findByText(`ACCUEIL ${home}`)).toBeTruthy()
    },
  )

  it('trop d’essais : dit combien de temps attendre', async () => {
    renderPour('portail_client')
    serveur.post.mockRejectedValueOnce({ response: { status: 429, headers: { 'retry-after': '720' }, data: { detail: 'Request was throttled.' } } })
    soumettre()
    expect(await screen.findByText('Trop d’essais en peu de temps. Recommencez dans 12 minutes.')).toBeTruthy()
  })

  it('F4 — ne prétend pas que le mot de passe est venu par e-mail', () => {
    renderPour('portail_client')
    expect(screen.getByText(/Le mot de passe que vous avez reçu est temporaire/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/e-?mail/i)
  })

  it('PT-08 — hors première connexion, demande le mot de passe ACTUEL', () => {
    renderPour('portail_client', false)
    expect(screen.getByLabelText('Mot de passe actuel')).toBeTruthy()
    expect(screen.queryByLabelText('Mot de passe temporaire')).toBeNull()
  })

  it('un compte interne revient sur son accueil ERP après le changement', async () => {
    // APFS102 — jamais `/portail/client` pour un interne.
    const user = { id: 2, portee: 'interne', must_change_password: true }
    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          user, role: 'normal', role_nom: null, permissions: [],
          modulesDesactives: [], isAuthenticated: true, loading: false,
        },
      },
    })
    serveur.post.mockResolvedValue({ data: {} })
    serveur.get.mockResolvedValue({ data: { ...user, must_change_password: false } })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/mot-de-passe']}>
          <Routes>
            <Route path="/mot-de-passe" element={<PortailMotDePasse />} />
            <Route path="/portail/client" element={<div>PORTAIL CLIENT</div>} />
            <Route path="*" element={<div>ACCUEIL ERP</div>} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    expect(screen.getByText(/expiré ou a été réinitialisé/)).toBeTruthy()
    // TR-19 — un mot de passe expiré n'est pas « temporaire ».
    expect(screen.queryByText(/temporaire/i)).toBeNull()
    soumettre('Mot de passe actuel')
    expect(await screen.findByText('ACCUEIL ERP')).toBeTruthy()
    expect(screen.queryByText('PORTAIL CLIENT')).toBeNull()
  })

  it('ouverte de soi-même : ni « temporaire » ni impasse, et le compte est nommé', async () => {
    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          user: { id: 3, username: 'salma', portee: 'interne', must_change_password: false },
          role: 'normal', role_nom: null, permissions: [],
          modulesDesactives: [], isAuthenticated: true, loading: false,
        },
      },
    })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/mot-de-passe']}>
          <Routes>
            <Route path="/mot-de-passe" element={<PortailMotDePasse />} />
            <Route path="/apps" element={<div>MES APPLICATIONS</div>} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    expect(screen.getByLabelText('Mot de passe actuel')).toBeTruthy()
    expect(screen.queryByText(/temporaire/i)).toBeNull()
    expect(screen.getByText('salma')).toBeTruthy()
    expect(screen.getByText('Vos autres appareils seront déconnectés.')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Retour' }))
    expect(await screen.findByText('MES APPLICATIONS')).toBeTruthy()
  })

  it('l’ancien écran client est le MÊME composant (ré-export)', () => {
    expect(PortailClientMotDePasse).toBe(PortailMotDePasse)
  })
})
