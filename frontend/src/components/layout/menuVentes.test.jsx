// Ventes L5 (D-VENTES-2) — le menu Ventes : la pastille « À faire », « Plus » sur
// ordinateur et au téléphone. Les autres apps gardent leur menu.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import ventesApi from '../../api/ventesApi'
import { reinitialiserAFaire } from '../../features/ventes/aFaire/useAFaire'
import { I18nProvider } from '../../i18n'
import Sidebar from './Sidebar'
import BottomTabBar from './BottomTabBar'

const COURANTS = ['À faire', 'Devis', 'Factures', 'Encaissements', 'Relances et impayés', 'Conception 3D']
const PEU_SERVIS = ['Bons de commande', 'Avoirs', 'Import relevé bancaire', 'Listes de prix',
  'Dossiers réglementaires', "Remises d'encaissement"]

const monter = (ecran, chemin, auth = {}) => render(
  <Provider store={configureStore({
    reducer: {
      auth: (s = { role: 'admin', role_nom: null, permissions: [], modulesDesactives: [], user: null, ...auth }) => s,
      parametres: (s = { profile: { nom: 'TAQINOR' } }) => s,
    },
  })}>
    <I18nProvider><MemoryRouter initialEntries={[chemin]}>{ecran}</MemoryRouter></I18nProvider>
  </Provider>,
)
const libelles = (zone) => within(zone).getAllByRole('link')
  .map((a) => a.querySelector('.sidebar-nav-label, .app-grid-item-label')?.textContent).filter(Boolean)

beforeEach(() => {
  reinitialiserAFaire()
  vi.spyOn(ventesApi, 'getAFaire').mockResolvedValue({ data: exempleContrat('ventes', 'ventes_a_faire') })
})
afterEach(() => vi.restoreAllMocks())

describe('menu Ventes sur ordinateur', () => {
  it('les écrans de tous les jours, la pastille, et « Plus » replié qui s’ouvre en un clic', async () => {
    monter(<Sidebar />, '/ventes/devis')
    const nav = screen.getByRole('navigation', { name: /Navigation/ })
    expect(libelles(nav)).toEqual(COURANTS)
    expect(await within(nav).findByLabelText('11 choses à faire')).toHaveTextContent('11')
    const plus = within(nav).getByRole('button', { name: 'Plus' })
    expect(plus).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(plus)
    expect(libelles(nav)).toEqual([...COURANTS, ...PEU_SERVIS])
  })

  it('« Plus » est ouvert quand l’écran courant s’y trouve', () => {
    monter(<Sidebar />, '/ventes/avoirs')
    expect(screen.getByRole('button', { name: 'Plus' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('une panne ne montre aucun nombre', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    ventesApi.getAFaire.mockRejectedValue(new Error('réseau'))
    monter(<Sidebar />, '/ventes/devis')
    await waitFor(() => expect(console.warn).toHaveBeenCalled())
    expect(screen.queryByLabelText(/choses à faire/)).toBeNull()
  })

  it('le Technicien, qui n’a que deux écrans rangés, les voit sans « Plus » et sans requête', () => {
    monter(<Sidebar />, '/ventes/remises-encaissement',
      { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] })
    expect(libelles(screen.getByRole('navigation', { name: /Navigation/ }))).toEqual(PEU_SERVIS.slice(4))
    expect(screen.queryByRole('button', { name: 'Plus' })).toBeNull()
    expect(ventesApi.getAFaire).not.toHaveBeenCalled()
  })

  it('une autre app : pas de « Plus », aucune requête Ventes', () => {
    monter(<Sidebar />, '/crm/leads')
    expect(screen.queryByRole('button', { name: 'Plus' })).toBeNull()
    expect(ventesApi.getAFaire).not.toHaveBeenCalled()
  })
})

describe('menu Ventes au téléphone', () => {
  it('« À faire (11) », Devis, Factures, puis « Plus » ouvre le reste', async () => {
    monter(<BottomTabBar />, '/ventes/a-faire')
    expect(await screen.findByText('À faire (11)')).toBeInTheDocument()
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Apps', 'À faire (11)', 'Devis', 'Factures'])
    await userEvent.click(screen.getByRole('button', { name: /Plus de sections/ }))
    const tiroir = screen.getByRole('dialog')
    expect(libelles(tiroir)).toEqual([...COURANTS.slice(3), ...PEU_SERVIS])
    expect(within(tiroir).getByText('Peu servis')).toBeInTheDocument()
  })
})
