import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import crmApi from '../../api/crmApi'
import config from '../../features/crm/module.config'
import { reponseContrat } from '../../test/fixtures/contractSamples'
import { mockMatchMedia } from '../../test/matchMedia'
import CrmCockpit from './CrmCockpit'
import RelancesSuiviPage from './RelancesSuiviPage'
import CockpitEquipePage from './CockpitEquipePage'

/* L5S-211 — les trois écrans du suivi dans leur coque : une seule fois au bureau, sans bandeau ni rail
   au téléphone. Les blocs voisins, qui ont leurs propres essais, sont doublés. */
vi.mock('../../features/crm/store/crmSlice', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchClients: () => ({ type: 'crm/fetchClients/noop' }),
  fetchLeads: () => ({ type: 'crm/fetchLeads/noop' }),
}))
vi.mock('./leads/CrmInsightsPanel', () => ({ default: () => null }))
vi.mock('./ControleSuiviPanel', () => ({ default: () => null }))
vi.mock('./KpiRelancesPanel', () => ({ default: () => null }))
vi.mock('./PlacementAnciensLeadsCard', () => ({ default: () => null }))
vi.mock('./ListeFroideCard', () => ({ default: () => null }))
vi.mock('./DormantAccountsWidget', () => ({ default: () => null }))
vi.mock('./dashboard/PortfolioWidget', () => ({ default: () => null }))
vi.mock('./RelancesEquipePanel', () => ({ default: () => null }))
vi.mock('./MesureCadencePanel', () => ({ default: () => null }))

const DUES = reponseContrat('crm', 'relance_etape_v2')
const matchMediaDorigine = window.matchMedia

beforeEach(() => {
  vi.spyOn(crmApi, 'getRelanceEtapesDues').mockResolvedValue({
    data: { ...DUES.data, file: { maintenant: 4, demain: 0, semaine: 4, traitees_aujourdhui: 3 } },
  })
  vi.spyOn(crmApi, 'getRelanceEtapesSuivi').mockResolvedValue({ data: { results: [], resume: {} } })
  vi.spyOn(crmApi, 'getCockpitEquipe').mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple'))
  vi.spyOn(crmApi, 'getChaineCommerciale').mockRejectedValue({ response: { status: 403 } })
  vi.spyOn(crmApi, 'getAssignableUsers').mockResolvedValue({ data: [] })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.matchMedia = matchMediaDorigine
})

function monter(Page, chemin) {
  const etat = {
    auth: { role: 'admin', permissions: [], user: { id: 1 }, modulesDesactives: [] },
    crm: { clients: [], leads: [], loading: false, error: null },
  }
  const store = configureStore({
    reducer: { auth: (s = etat.auth) => s, crm: (s = etat.crm) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[chemin]}>
        <ThemeProvider>
          <ConfirmProvider><Page configCoque={config} /></ConfirmProvider>
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

const ECRANS = [
  ['/crm/cockpit', CrmCockpit],
  ['/crm/relances', RelancesSuiviPage],
  ['/crm/cockpit-equipe', CockpitEquipePage],
]

describe('L5S-211 — le suivi dans sa coque', () => {
  it.each(ECRANS)('%s : bandeau, rail et zone principale, chacun une seule fois', (chemin, Page) => {
    monter(Page, chemin)
    expect(screen.getAllByRole('navigation', { name: 'Menu du CRM' })).toHaveLength(1)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(document.querySelectorAll('.cs-bandeau')).toHaveLength(1)
  })

  it.each(ECRANS)('%s au téléphone : ni bandeau ni rail', (chemin, Page) => {
    mockMatchMedia(true)
    monter(Page, chemin)
    expect(screen.queryByRole('navigation', { name: 'Menu du CRM' })).not.toBeInTheDocument()
    expect(document.querySelector('.cs-bandeau')).not.toBeInTheDocument()
  })

  it('le bandeau du cockpit dit l’avancement et l’heure de la file lue', async () => {
    monter(CrmCockpit, '/crm/cockpit')
    const bandeau = document.querySelector('.cs-bandeau')
    expect(await within(bandeau).findByText(/sur 7/)).toHaveTextContent('3 faites sur 7')
    expect(within(bandeau).getByText(/À jour, \d{1,2} h \d{2}/)).toBeInTheDocument()
  })

  it.each([
    ['/crm/relances', RelancesSuiviPage, 'Suivi des relances'],
    ['/crm/cockpit-equipe', CockpitEquipePage, 'Cockpit d’équipe'],
  ])('%s : un seul titre, celui du bandeau', async (chemin, Page, titre) => {
    monter(Page, chemin)
    expect(await screen.findByText(/À jour, /)).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(document.querySelector('.cs-bandeau__titre')).toHaveTextContent(titre)
  })
})
