import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* NTDMO27 — onglet Paramètres « Démo & Onboarding » : mode présentation et
   remise à zéro, réservés aux sociétés de démonstration. PEM50 — plus aucune
   visite guidée ni aide à revoir dans les Paramètres. */

const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), patch: vi.fn(), post: vi.fn() } }))
vi.mock('../../api/axios', () => ({ default: apiMock }))
vi.mock('../../features/auth/store/authSlice', () => ({ fetchMe: () => ({ type: 'auth/fetchMe/noop' }) }))

import DemoOnboardingSection from './DemoOnboardingSection'
import OnboardingSection from './OnboardingSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'

function renderAvec(user, contenu) {
  apiMock.get.mockImplementation(() => Promise.resolve({ data: [] }))
  const store = configureStore({
    reducer: {
      auth: (s = { user, role: 'admin', permissions: [] }) => s,
      parametres: (s = { profile: null }) => s,
    },
  })
  return render(<Provider store={store}><MemoryRouter>{contenu}</MemoryRouter></Provider>)
}

afterEach(() => {
  cleanup()
  apiMock.get.mockReset()
})

const REELLE = { id: 1, company_id: 10, company_est_demo: false }
const DEMO = { id: 1, company_id: 10, company_est_demo: true }

describe('DemoOnboardingSection (NTDMO27)', () => {
  it('les contrôles démo (mode présentation, reset) restent invisibles sur une société réelle', () => {
    renderAvec(REELLE, <DemoOnboardingSection />)
    expect(screen.queryByTestId('presentation-mode-card')).not.toBeInTheDocument()
    expect(screen.queryByTestId('demo-reset-card')).not.toBeInTheDocument()
  })

  it('une société de démonstration garde le mode présentation et la remise à zéro', () => {
    renderAvec(DEMO, <DemoOnboardingSection />)
    expect(screen.getByTestId('presentation-mode-card')).toBeInTheDocument()
    expect(screen.getByTestId('demo-reset-card')).toBeInTheDocument()
  })

  it('PEM50 — Paramètres ne propose plus de visite ni de guide à revoir', async () => {
    renderAvec(DEMO, <><OnboardingSection /><DemoOnboardingSection /></>)
    expect(await screen.findByText('Créez votre premier produit')).toBeInTheDocument()
    expect(screen.queryByText(/visite/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /revoir/i })).toBeNull()
    expect(screen.queryByText(/Premiers pas/i)).toBeNull()
    const urls = apiMock.get.mock.calls.map(([url]) => url)
    expect(urls.filter((u) => /tours|items-masques/.test(u))).toEqual([])
  })
})

// TP-42 — mode présentation et remise à zéro : le serveur a sa propre règle.
describe('TP-42 démonstration en lecture seule', () => {
  const monter = (auth) => renderAvecAuth(<DemoOnboardingSection />, { user: DEMO, ...auth })

  it('responsable avec les paramètres : les deux cartes le disent, sans commande', () => {
    monter({ role: 'responsable', role_nom: 'Chef', permissions: ['parametres_modifier'] })
    expect(screen.getAllByTestId('section-lecture-seule')).toHaveLength(2)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /Réinitialiser/ })).toBeNull()
  })

  it('porteur du droit de remise à zéro : il garde ce geste', () => {
    monter({ role: 'responsable', role_nom: 'Chef', permissions: ['peut_reinitialiser_demo'] })
    expect(screen.getByRole('button', { name: /Réinitialiser/ })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('super-administrateur : rien ne change', () => {
    renderAvecAuth(<DemoOnboardingSection />,
      { user: { ...DEMO, is_superuser: true }, role: 'admin', role_nom: null, permissions: [] })
    expect(screen.queryByTestId('section-lecture-seule')).toBeNull()
    expect(screen.getByRole('checkbox')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Réinitialiser/ })).toBeInTheDocument()
  })
})
