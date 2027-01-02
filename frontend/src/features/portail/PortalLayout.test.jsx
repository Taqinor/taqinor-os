import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import authReducer from '../auth/store/authSlice'

/* PT-01 à PT-04 — la coquille commune des trois portails. jsdom ne mesure
   rien : les tests tiennent les classes qui portent la mise en page, mesurée
   dans un vrai navigateur (360, 390 et 1440 px, FR et AR) le 01/01/2027. */

const api = vi.hoisted(() => ({
  theme: vi.fn(), langue: vi.fn(), setLangue: vi.fn(), recherche: vi.fn(),
}))
vi.mock('../../api/coreApi', () => ({ default: { theme: { getCourant: api.theme } } }))
vi.mock('../../api/portailApi', () => ({
  default: { preference: { get: api.langue, set: api.setLangue }, recherche: api.recherche },
}))

const relecture = vi.hoisted(() => ({ faite: false }))
vi.mock('../lien/langueLien', async (original) => ({ ...await original(), get ARABE_RELU() { return relecture.faite } }))

import PortalClientLayout from './client/PortalClientLayout.jsx'

const defiler = vi.fn()
beforeEach(() => {
  api.theme.mockResolvedValue({ data: {} })
  api.langue.mockResolvedValue({ data: { langue: 'fr' } })
  Element.prototype.scrollIntoView = defiler
})
afterEach(() => {
  cleanup()
  relecture.faite = false
  vi.clearAllMocks()
  delete Element.prototype.scrollIntoView
})

function renderCoquille({ chemin = '/portail/client', user = {} } = {}) {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        user: { id: 1, portee: 'portail_client', ...user }, role: 'normal', role_nom: null,
        permissions: [], modulesDesactives: [], isAuthenticated: true, loading: false,
      },
    },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[chemin]}>
        <PortalClientLayout><h1>Contenu</h1></PortalClientLayout>
      </MemoryRouter>
    </Provider>,
  )
}

const classes = (el) => el.className.split(/\s+/)

describe('Coquille du portail', () => {
  it('PT-01 : la page prend la largeur du téléphone, jamais celle de ses onglets', async () => {
    const { container } = renderCoquille({ chemin: '/portail/client/mes-donnees' })
    expect(classes(container.firstChild)).toEqual(expect.arrayContaining(['w-full', 'min-w-0', 'self-start']))
    expect(classes(screen.getByRole('navigation'))).toContain('overflow-x-auto')
    expect(within(screen.getByRole('navigation')).getAllByRole('link')).toHaveLength(11)
    // L'onglet ouvert, le dernier de la barre, est amené à l'écran.
    await waitFor(() => expect(defiler).toHaveBeenCalled())
    expect(defiler.mock.contexts[0].textContent).toBe('Mes données')
  })

  it('D-PP-28 : arabe pas encore relu, ni bouton ni page retournée, même pour un compte resté sur « AR »', async () => {
    api.langue.mockResolvedValue({ data: { langue: 'ar' } })
    const { container } = renderCoquille()
    await waitFor(() => expect(defiler).toHaveBeenCalled())
    expect(container.firstChild.getAttribute('dir')).toBe('ltr')
    expect(screen.queryByRole('button', { name: 'AR' })).toBeNull()
  })

  it('PT-02 : en arabe, même largeur tenue, sens de droite à gauche, contenu rendu', async () => {
    relecture.faite = true
    api.langue.mockResolvedValue({ data: { langue: 'ar' } })
    const { container } = renderCoquille()
    await waitFor(() => expect(container.firstChild.getAttribute('dir')).toBe('rtl'))
    expect(classes(container.firstChild)).toEqual(expect.arrayContaining(['w-full', 'min-w-0']))
    expect(screen.getByRole('heading', { name: 'Contenu' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'لوحة التحكم' })).toBeTruthy()
  })

  it('PT-03 : sur ordinateur les onglets passent à la ligne, aucun n’est coupé', () => {
    renderCoquille()
    expect(classes(screen.getByRole('navigation').querySelector('ul')))
      .toEqual(expect.arrayContaining(['md:flex-wrap', 'md:min-w-0']))
  })

  it('PT-04 : mot de passe à changer — le seul formulaire, aucune lecture vouée au refus', async () => {
    renderCoquille({ chemin: '/portail/client/mot-de-passe', user: { must_change_password: true } })
    expect(screen.getByRole('heading', { name: 'Contenu' })).toBeTruthy()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('search')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(1) // « Se déconnecter »
    await Promise.resolve()
    expect(api.theme).not.toHaveBeenCalled()
    expect(api.langue).not.toHaveBeenCalled()
  })

  it('PT-08 : un lien de l’en-tête ouvre la page du mot de passe, dans la langue', async () => {
    renderCoquille()
    expect(screen.getByRole('link', { name: 'Mon mot de passe' }).getAttribute('href'))
      .toBe('/portail/client/mot-de-passe')
    cleanup()
    relecture.faite = true
    api.langue.mockResolvedValue({ data: { langue: 'ar' } })
    renderCoquille()
    expect(await screen.findByRole('link', { name: 'كلمة المرور' })).toBeTruthy()
  })

  it('le titre, le texte et la première carte ne se touchent pas', () => {
    renderCoquille()
    expect(classes(screen.getByRole('main'))).toEqual(
      expect.arrayContaining(['[&>.route-fade]:flex', '[&>.route-fade]:flex-col', '[&>.route-fade]:gap-4']))
  })
})
