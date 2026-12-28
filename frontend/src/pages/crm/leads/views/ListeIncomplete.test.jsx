/* Nouveau fichier car : les tests de chaque vue d'analyse la rendent hors de la
   page, liste entière ; aucun ne les rendait sur une liste lue en partie, où
   aucun nombre de leads ne doit s'afficher. */
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { NombresExacts } from '../nombresExacts'
import CalendarView from './CalendarView'
import CarteView from './CarteView'
import ChartsView from './ChartsView'
import ForecastView, { RENDER_CAP } from './ForecastView'
import KanbanView from './KanbanView'
import { PIPELINE_STAGES } from '../../../../features/crm/stages'
import { polyfillResizeObserver } from '../../../../test/selectNatif'

vi.mock('./LeadCard', () => ({ default: ({ lead }) => <div>{lead.nom}</div> }))
vi.mock('../../../../components/MapView', () => ({ default: () => <div />, escapeHtml: (s) => s }))
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal()),
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  // Seuls l'échelle et l'infobulle écrivent des nombres : on les marque.
  BarChart: ({ children }) => <div>{children}</div>,
  CartesianGrid: () => null,
  XAxis: () => null,
  Bar: () => null,
  YAxis: ({ hide }) => (hide ? null : <i data-testid="echelle" />),
  Tooltip: () => <i data-testid="bulle" />,
}))
vi.mock('../CrmInsightsPanel', () => ({ default: () => null }))
vi.mock('../../../../api/crmApi', async () => (await import('../../../../test/crmApiVide')).crmApiVide())

beforeAll(() => polyfillResizeObserver())
afterEach(() => { cleanup(); vi.clearAllMocks() })

const [PREMIERE] = PIPELINE_STAGES
const leads = (n, plus = {}) => Array.from({ length: n }, (_, i) => ({
  id: i + 1, nom: `Lead ${i + 1}`, stage: PREMIERE, devis: [], tags: [], perdu: false, ...plus,
}))
const incomplete = (ui) => render(
  <Provider store={configureStore({ reducer: { auth: (s = { user: { id: 1 } }) => s } })}>
    <NombresExacts.Provider value={false}>{ui}</NombresExacts.Provider>
  </Provider>,
)
const texte = () => document.body.textContent
const PARTIE = /La liste n’est pas entièrement lue/

describe('liste lue en partie : les vues d’analyse le disent et ne comptent rien', () => {
  it('Graphiques : la phrase à la place du total', () => {
    incomplete(<ChartsView leads={leads(2, { devis: [{ total_ttc: '1000' }] })} />)
    expect(screen.getByText(PARTIE)).toBeInTheDocument()
    expect(texte()).not.toMatch(/\d+ leads?\b|Devis récents/)
  })

  it('Graphiques : ni échelle chiffrée ni infobulle, gardées sur la liste entière', () => {
    incomplete(<ChartsView leads={leads(2)} />)
    expect(screen.queryAllByTestId('echelle')).toHaveLength(0)
    expect(screen.queryAllByTestId('bulle')).toHaveLength(0)
    cleanup()
    render(
      <Provider store={configureStore({ reducer: { auth: (e = { user: { id: 1 } }) => e } })}>
        <ChartsView leads={leads(2)} />
      </Provider>,
    )
    expect(screen.getAllByTestId('echelle')).toHaveLength(4)
    expect(screen.getAllByTestId('bulle')).toHaveLength(4)
  })

  it('Calendrier : ni nombre de leads sans date, ni « +N »', () => {
    incomplete(<CalendarView leads={leads(40)} />)
    expect(screen.getByText(PARTIE)).toBeInTheDocument()
    expect(texte()).toMatch(/Des leads sans date de relance ni de visite/)
    expect(texte()).not.toMatch(/\d+ leads?\b|\+\d/)
  })

  it('Carte : ni « X / Y avec GPS », ni nombre de leads sans GPS', () => {
    incomplete(<CarteView leads={[...leads(1, { gps_lat: '33.5', gps_lng: '-7.6' }), ...leads(3).slice(1)]} />)
    expect(screen.getByText(PARTIE)).toBeInTheDocument()
    expect(texte()).toMatch(/Leads sans GPS \(non affichés\)/)
    expect(texte()).not.toMatch(/avec GPS|\d+ leads? sans GPS/)
  })

  it('Prévision : ni compte ni total de colonne, « Charger plus » sans nombre', () => {
    incomplete(<ForecastView leads={leads(RENDER_CAP + 3, { devis: [{ total_ttc: '1000' }] })} />)
    expect(screen.getByText(PARTIE)).toBeInTheDocument()
    expect(document.querySelectorAll('.kb-col-count, .kb-col-money, .kb-col-forecast')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Charger plus' })).toBeInTheDocument()
    expect(texte()).not.toMatch(/Aucun lead/)
  })

  it.each([
    ['Kanban', <KanbanView key="k" leads={[]} totalLeads={0} />],
    ['Graphiques', <ChartsView key="g" leads={[]} totalLeads={0} />],
    ['Carte', <CarteView key="c" leads={[]} />],
    ['Prévision', <ForecastView key="p" leads={[]} />],
  ])('%s sans aucun résultat : jamais « Aucun lead »', (_nom, vue) => {
    incomplete(vue)
    expect(screen.getByText('Rien parmi les leads déjà lus')).toBeInTheDocument()
    expect(texte()).not.toMatch(/Aucun lead|créez votre premier/i)
  })
})
