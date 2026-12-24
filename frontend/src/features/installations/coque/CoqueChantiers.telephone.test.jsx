import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

// Tour 3 (J6) — au téléphone, « Mes chantiers » et « Matériel » portent la barre de « Ma journée ».
vi.mock('../../../hooks/useEstTelephone', () => ({ default: vi.fn(() => true) }))
vi.mock('./contexteCoque', async (vrai) => ({ ...(await vrai()), useBadgeMateriel: () => null }))
vi.mock('../../../lib/apps/ActiveAppContext', () => ({
  HOME_MENU_PATH: '/apps',
  useActiveApp: () => ({ label: 'Chantiers', items: [
    { to: '/ma-journee', label: 'Ma journée' }, { to: '/chantiers', label: 'Chantiers' },
    { to: '/chantiers/materiel', label: 'Matériel' }] }),
}))

import useEstTelephone from '../../../hooks/useEstTelephone'
import CoqueChantiers from './CoqueChantiers'
import config from '../module.config'

const monter = (chemin) => render(
  <Provider store={configureStore({ reducer: {
    auth: () => ({ role: 'normal', permissions: ['installation_voir'] }) } })}>
    <MemoryRouter initialEntries={[chemin]}><CoqueChantiers config={config}>écran</CoqueChantiers></MemoryRouter>
  </Provider>)
const barre = () => screen.queryByRole('navigation', { name: 'Navigation du téléphone' })

describe('CoqueChantiers — barre du bas au téléphone', () => {
  beforeEach(() => useEstTelephone.mockReturnValue(true))
  afterEach(cleanup)

  it('T4-J8 — la place de la barre est tenue dès le premier rendu', () => {
    monter('/chantiers')
    expect(document.querySelector('body > .ch-barre-ecran .ch-barre')).not.toBeNull()
  })

  it('« Mes chantiers » : la barre, onglet allumé', async () => {
    monter('/chantiers')
    await waitFor(() => expect(barre()).toBeInTheDocument(), { timeout: 20000 })
    expect(screen.getByRole('link', { name: 'Mes chantiers' })).toHaveClass('is-actif')
  }, 30000)

  it('« Matériel » : la barre, « Plus » allumé', async () => {
    monter('/chantiers/materiel')
    await waitFor(() => expect(barre()).toBeInTheDocument())
    expect(within(barre()).getByRole('button', { name: 'Plus' })).toHaveClass('is-actif')
  })

  it('« Ma journée » (elle porte la sienne) et le bureau : rien de plus', async () => {
    monter('/ma-journee')
    expect(barre()).not.toBeInTheDocument()
    cleanup()
    useEstTelephone.mockReturnValue(false)
    monter('/chantiers')
    expect(barre()).not.toBeInTheDocument()
  })
})
