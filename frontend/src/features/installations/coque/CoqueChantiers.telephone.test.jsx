import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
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

  it('T5-J4 — chaque écran du module dans la coque la porte, « Plus » allumé hors de « Mes chantiers »', async () => {
    const chemins = config.routes.filter((r) => r.plein === 'bureau' && r.path !== '/ma-journee').map((r) => r.path)
    expect(chemins).toEqual(expect.arrayContaining(['/interventions', '/planification', '/parc']))
    for (const chemin of chemins) {
      monter(chemin)
      expect(document.querySelector('body > .ch-barre-ecran .ch-barre'), chemin).not.toBeNull()
      cleanup()
    }
  })

  it('« Ma journée » (elle porte la sienne) et le bureau : rien de plus', async () => {
    monter('/ma-journee')
    expect(barre()).not.toBeInTheDocument()
    cleanup()
    useEstTelephone.mockReturnValue(false)
    monter('/chantiers')
    expect(barre()).not.toBeInTheDocument()
  })

  it('T6-J6 — le titre a la place : seuls le menu, l’emblème et le fil, offerts par la barre, se taisent', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/chantiers/61-coque.css'), 'utf8')
    expect(css).toContain('body:has(> .ch-barre-ecran) :is(.header-menu-btn, .header-brand, .breadcrumbs) { display: none; }')
    expect(css).toMatch(/body:has\(> \.ch-barre-ecran\) \.header-title \{[^}]*line-clamp: 2; white-space: normal;/)
  })
})
