import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import ChartsView from './ChartsView'
import { NombresExacts } from '../nombresExacts'
import {
  PIPELINE_STAGES, NEW_STAGE, SIGNED_STAGE, COLD_STAGE,
} from '../../../../features/crm/stages'
import { polyfillResizeObserver } from '../../../../test/selectNatif'

/* VX144(e) — les 4 graphiques de ChartsView pesaient tous pareil (grille 2×2
   stricte) ; l'entonnoir « Leads par étape » (le plus lu du module) passe en
   pleine largeur en desktop. On vérifie que sa Card porte `ch-card-wide` et
   qu'elle est bien la SEULE des 4 à le porter.
   LB30 — ChartsView rend `CrmInsightsPanel`, qui lit désormais la company
   active (`useSelector`, cache session) : un Provider minimal est requis
   pour TOUT rendu de ChartsView (même motif que CrmInsightsPanel.test.jsx). */

function makeStore() {
  return configureStore({
    reducer: { auth: (state = { user: { id: 1, active_company_id: 1 } }) => state },
  })
}
function renderWithStore(ui) {
  return render(<Provider store={makeStore()}>{ui}</Provider>)
}

// jsdom ne mesure rien : recharts ne dessine aucune barre. Le BarChart de test
// écrit les lignes REÇUES (libellé et taux), seul moyen de lire les chiffres.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal()),
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  BarChart: ({ data, children }) => (
    <ul>
      {data.filter((d) => d.rate !== undefined).map((d) => (
        <li key={d.key} data-testid={`taux-${d.key}`}>{d.rate}</li>
      ))}
      {children}
    </ul>
  ),
  // Seuls l'échelle et l'infobulle écrivent des nombres : on les marque.
  CartesianGrid: () => null,
  XAxis: () => null,
  Bar: () => null,
  YAxis: ({ hide }) => (hide ? null : <li data-testid="echelle" />),
  Tooltip: () => <li data-testid="bulle" />,
}))

vi.mock('../../../../api/crmApi', async (importOriginal) =>
  (await import('../../../../test/etendreApi')).etendreApi(importOriginal, {
    getCanaux: vi.fn(() => Promise.resolve({ data: [] })),
    getObjectifsAttainment: vi.fn(() => Promise.resolve({ data: [] })),
    getRoiSources: vi.fn(() => Promise.resolve({ data: [] })),
    getSlaBreach: vi.fn(async () => (await import('../../../../test/fixtures/contractSamples')).reponseContrat(
      'crm', 'lead_sla_resume', 'exemple_vide')),
  }))

// jsdom n'implémente pas ResizeObserver (mesuré par recharts ResponsiveContainer).
beforeAll(() => {
  polyfillResizeObserver()
  window.matchMedia = window.matchMedia || ((query) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  }))
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

const leads = [
  { id: 1, stage: 'NEW', nom: 'A' },
  { id: 2, stage: 'CONTACTED', nom: 'B' },
]

describe('ChartsView — VX144(e) entonnoir pleine largeur', () => {
  it('« Leads par étape » porte ch-card-wide, les 3 autres graphiques non', () => {
    const { container } = renderWithStore(<ChartsView leads={leads} />)
    const titles = [...container.querySelectorAll('.ch-card')].map((card) => ({
      title: card.querySelector('[class*="CardTitle"], h3, h2')?.textContent
        ?? card.textContent.slice(0, 40),
      wide: card.classList.contains('ch-card-wide'),
    }))
    const wideCards = [...container.querySelectorAll('.ch-card-wide')]
    expect(wideCards).toHaveLength(1)
    expect(wideCards[0].textContent).toContain('Leads par étape')
    // aucune autre carte de graphique ne porte la classe
    const others = [...container.querySelectorAll('.ch-card:not(.ch-card-wide)')]
    expect(others).toHaveLength(3)
    expect(titles.length).toBeGreaterThan(0)
  })
})

describe('ChartsView — LB30 ligne de contexte filtres', () => {
  it('affiche « Ces graphiques suivent les filtres actifs (N leads) » avec le compte réel', () => {
    renderWithStore(<ChartsView leads={leads} />)
    expect(screen.getByText('Ces graphiques suivent les filtres actifs (2 leads)')).toBeInTheDocument()
  })

  it('accord singulier à 1 lead', () => {
    renderWithStore(<ChartsView leads={[leads[0]]} />)
    expect(screen.getByText('Ces graphiques suivent les filtres actifs (1 lead)')).toBeInTheDocument()
  })
})

describe('ChartsView — taux de conversion par étape', () => {
  const lot = (stage, n, depart) => Array.from(
    { length: n }, (_, i) => ({ id: depart + i, stage, nom: `L${depart + i}` }),
  )
  const taux = () => PIPELINE_STAGES.map(
    (k) => Number(screen.getByTestId(`taux-${k}`).textContent),
  )

  it('les leads Froid ne comptent pas comme passés par les étapes : 3 signés sur 10 = 30 %', () => {
    renderWithStore(<ChartsView leads={[
      ...lot(NEW_STAGE, 5, 1), ...lot(SIGNED_STAGE, 3, 11), ...lot(COLD_STAGE, 2, 21),
    ]} />)
    // Ordre de l'entonnoir : tous sont entrés ; Froid = sa propre part.
    expect(taux()).toEqual([100, 30, 30, 30, 30, 20])
  })
})

const PARTIE = /La liste n’est pas entièrement lue/
const partielle = (ui) => <NombresExacts.Provider value={false}>{ui}</NombresExacts.Provider>

describe('ChartsView — liste lue en partie', () => {
  it('la phrase à la place du total', () => {
    renderWithStore(partielle(<ChartsView leads={[{ ...leads[0], devis: [{ total_ttc: '1000' }] }, leads[1]]} />))
    expect(screen.getByText(PARTIE)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\d+ leads?\b|Devis récents/)
  })

  it('ni échelle chiffrée ni infobulle, gardées sur la liste entière', () => {
    renderWithStore(partielle(<ChartsView leads={leads} />))
    expect(screen.queryAllByTestId('echelle')).toHaveLength(0)
    expect(screen.queryAllByTestId('bulle')).toHaveLength(0)
    cleanup()
    renderWithStore(<ChartsView leads={leads} />)
    expect(screen.getAllByTestId('echelle')).toHaveLength(4)
    expect(screen.getAllByTestId('bulle')).toHaveLength(4)
  })

  it('sans aucun résultat : jamais « Aucun lead »', () => {
    renderWithStore(partielle(<ChartsView leads={[]} totalLeads={0} />))
    expect(screen.getByText('Rien parmi les leads déjà lus')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Aucun lead|créez votre premier/i)
  })
})
