import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

/* États chargement / vide / erreur des écrans de tableaux de bord. */

const ok = (data) => () => Promise.resolve({ data })

vi.mock('../../api/reportingApi', () => ({
  default: {
    listDashboardConfigs: vi.fn(), effectiveDashboardConfig: vi.fn(),
    saveDashboardConfig: vi.fn(), deleteDashboardConfig: vi.fn(),
    getArchiveClient: vi.fn(), getArchiveChantier: vi.fn(),
  },
}))
vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))
vi.mock('../../api/coreApi', () => ({
  default: {
    dashboards: { list: vi.fn(), updateLayout: vi.fn(), donnees: vi.fn() },
    dashboardsPartages: { list: vi.fn(), create: vi.fn(), revoke: vi.fn() },
    dashboardsPartagesInternes: { list: vi.fn(), create: vi.fn(), remove: vi.fn() },
    utilisateurs: { list: vi.fn() },
    dashboardsTv: { list: vi.fn() },
  },
}))

import reportingApi from '../../api/reportingApi'
import coreApi from '../../api/coreApi'
import api from '../../api/axios'
import DashboardConfigPage from './DashboardConfigPage'
import DashboardSharePage from './DashboardSharePage'
import DashboardsTvPage from './DashboardsTvPage'
import DocumentsArchive from './DocumentsArchive'
import RepartitionLangueWidget, { TYPE_REPARTITION_LANGUE } from '../../features/reporting/RepartitionLangueWidget'
import { polyfillResizeObserver } from '../../test/selectNatif'

beforeAll(polyfillResizeObserver)

const rendre = (ui) => render(<MemoryRouter><ThemeProvider>{ui}</ThemeProvider></MemoryRouter>)

beforeEach(() => {
  vi.resetAllMocks()
  reportingApi.listDashboardConfigs.mockImplementation(ok([]))
  reportingApi.effectiveDashboardConfig.mockImplementation(ok({ source: 'python_default', cards: [] }))
  api.get.mockImplementation(ok([]))
  coreApi.dashboards.list.mockImplementation(ok([]))
  coreApi.dashboardsPartages.list.mockImplementation(ok([]))
  coreApi.dashboardsPartagesInternes.list.mockImplementation(ok([]))
  coreApi.utilisateurs.list.mockImplementation(ok([]))
})

describe('tableaux de bord — états', () => {
  it('configuration : la provenance se lit en français', async () => {
    rendre(<DashboardConfigPage />)
    expect(await screen.findByText('Réglage d’origine')).toBeInTheDocument()
    expect(screen.queryByText('python_default')).toBeNull()
  })

  it('configuration : liste des tableaux en échec, « Réessayer » la relit', async () => {
    coreApi.dashboards.list.mockRejectedValueOnce(new Error('panne'))
    rendre(<DashboardConfigPage />)
    await screen.findByText('Impossible de lire la liste des tableaux de bord.')
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(coreApi.dashboards.list).toHaveBeenCalledTimes(2)
  })

  it('configuration : les filtres sans effet sont annoncés', async () => {
    coreApi.dashboards.list.mockImplementation(ok([{ id: 7, titre: 'Commercial', layout: {} }]))
    rendre(<DashboardConfigPage />)
    expect(await screen.findByText(/ne changent pas encore les chiffres affichés/)).toBeInTheDocument()
  })

  it('partage : « Réessayer » relit aussi les tableaux de bord', async () => {
    coreApi.dashboards.list.mockRejectedValueOnce(new Error('panne'))
    rendre(<DashboardSharePage />)
    await screen.findByText(/Liens pas à jour/)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(coreApi.dashboards.list).toHaveBeenCalledTimes(2)
  })

  it('partage : pas de « Aucun partage interne » tant que la lecture n’est pas finie', () => {
    coreApi.dashboardsPartagesInternes.list.mockImplementation(() => new Promise(() => {}))
    rendre(<DashboardSharePage />)
    expect(screen.queryByText('Aucun partage interne')).toBeNull()
  })

  it('TV : une valeur manquante d’une série n’est pas un zéro', async () => {
    coreApi.dashboardsTv.list.mockImplementation(ok({
      dashboards: [{ id: 1, titre: 'T', layout: { widgets: [{ id: 'a', titre: 'Vide', serie: [{ label: 'x' }] }] } }],
    }))
    rendre(<DashboardsTvPage />)
    expect(await screen.findByText('Aucune donnée exploitable pour ce widget.')).toBeInTheDocument()
  })

  it('archive : échec avec « Réessayer »', async () => {
    reportingApi.getArchiveClient.mockRejectedValueOnce(new Error('panne'))
    reportingApi.getArchiveClient.mockImplementation(ok({ count: 0, documents: [] }))
    rendre(<DocumentsArchive kind="client" id={3} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Aucun document')).toBeInTheDocument()
  })

  it('répartition par langue : échec avec « Réessayer », jamais « Aucun client »', async () => {
    coreApi.dashboards.donnees.mockRejectedValueOnce(new Error('panne'))
    coreApi.dashboards.donnees.mockImplementation(ok({
      widgets: [{ type: TYPE_REPARTITION_LANGUE, rows: [] }],
    }))
    rendre(<RepartitionLangueWidget dashboardId={1} layout={{ widgets: [{ type: TYPE_REPARTITION_LANGUE }] }} />)
    expect(screen.queryByText('Aucun client')).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Aucun client')).toBeInTheDocument()
  })
})
