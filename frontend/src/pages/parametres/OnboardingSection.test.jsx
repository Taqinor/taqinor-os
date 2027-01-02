import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'

const { lire } = vi.hoisted(() => ({ lire: vi.fn() }))
vi.mock('../../features/onboarding/onboardingHelpers', () => ({
  isCompanyProfileComplete: () => false,
  lireComptesOnboarding: lire,
}))

import OnboardingSection from './OnboardingSection'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Prise en main, lecture ratée', () => {
  it('montre l’échec et « Réessayer », jamais des étapes « à faire »', async () => {
    lire.mockResolvedValueOnce({ produitCount: null, userCount: null })
    lire.mockResolvedValue({ produitCount: 3, userCount: 2 })
    const store = configureStore({ reducer: {
      auth: (s = { role: 'admin', role_nom: null, permissions: [] }) => s,
      parametres: (s = { profile: null }) => s,
    } })
    render(<Provider store={store}><MemoryRouter><OnboardingSection /></MemoryRouter></Provider>)
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    expect(screen.queryByText('Créez votre premier produit')).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Créez votre premier produit')).toBeInTheDocument()
  })
})
