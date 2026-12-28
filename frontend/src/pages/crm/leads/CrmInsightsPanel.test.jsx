import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'

/* WR9 — panneau consultatif du pipeline : atteinte des objectifs (FG39),
   ROI par source (FG34), retards SLA de premier contact (FG28). crmApi mocké.
   LB30 — cache session TTL 60s invalidé par company : le panneau lit
   `state.auth.user.active_company_id` (useSelector) — un Provider minimal
   suffit (même motif que ContextRail.test.jsx/LeadForm.test.jsx). */

function makeStore(companyId = 1) {
  return configureStore({
    reducer: { auth: (state = { user: { id: 1, active_company_id: companyId } }) => state },
  })
}
function renderWithStore(ui, companyId = 1) {
  return render(<Provider store={makeStore(companyId)}>{ui}</Provider>)
}

vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: {} })) },
}))

vi.mock('../../../api/crmApi', () => ({
  default: {
    getObjectifsAttainment: vi.fn(() => Promise.resolve({
      data: [{
        id: 1, metric: 'signed_count', metric_display: 'Leads signés',
        period_type: 'month', period_year: 2026, period_month: 6,
        period_quarter: null, cible: '10.00', owner: 3, owner_nom: 'sami',
        realise: '7.00', taux: 70.0,
        period_start: '2026-06-01', period_end: '2026-06-30',
      }],
    })),
    getRoiSources: vi.fn(() => Promise.resolve({
      data: [{
        canal: 'site_web', utm_campaign: 'ete-2026', lead_count: 12,
        signed_count: 3, win_rate: 25.0, signed_value_ttc: 91000,
      }],
    })),
    getSlaBreach: vi.fn(() => Promise.resolve({
      data: {
        sla_hours: 24,
        count: 2,
        ids: [5, 6],
        results: [
          { id: 5, nom: 'Alami', date_creation: '2026-06-25T10:00:00Z' },
          { id: 6, nom: 'Bennani', date_creation: '2026-06-26T10:00:00Z' },
        ],
      },
    })),
  },
}))

import crmApi from '../../../api/crmApi'
import api from '../../../api/axios'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import CrmInsightsPanel, { resetInsightsCache } from './CrmInsightsPanel'

beforeEach(() => { resetInsightsCache() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CrmInsightsPanel (WR9 — FG39/FG34/FG28)', () => {
  it('rend les trois surfaces avec les données serveur', async () => {
    renderWithStore(<CrmInsightsPanel />)
    expect(screen.getByTestId('crm-insights')).toBeInTheDocument()

    // FG39 — objectif avec taux et période.
    await waitFor(() => expect(screen.getByText('Leads signés — sami')).toBeInTheDocument())
    expect(screen.getByText('70 %')).toBeInTheDocument()

    // FG34 — ligne ROI (canal + campagne + valeur signée).
    expect(screen.getByText('site_web')).toBeInTheDocument()
    expect(screen.getByText('· ete-2026')).toBeInTheDocument()
    expect(screen.getByText('3 (25 %)')).toBeInTheDocument()

    // FG28 — retards SLA : compte + description avec le délai société.
    expect(screen.getByText(/plus de 24 h/)).toBeInTheDocument()
    expect(screen.getByText('Alami')).toBeInTheDocument()
    expect(screen.getByText('Bennani')).toBeInTheDocument()

    expect(crmApi.getObjectifsAttainment).toHaveBeenCalled()
    expect(crmApi.getRoiSources).toHaveBeenCalled()
    expect(crmApi.getSlaBreach).toHaveBeenCalled()
  })

  it('AANA65 — groupe tout perdu : taux nul servi → « — », jamais « ( %) »', async () => {
    crmApi.getRoiSources.mockResolvedValueOnce({
      data: [{
        canal: 'salon', utm_campaign: '', lead_count: 4,
        signed_count: 0, win_rate: null, signed_value_ttc: 0,
      }],
    })
    renderWithStore(<CrmInsightsPanel />)
    await waitFor(() => expect(screen.getByText('0 (—)')).toBeInTheDocument())
    expect(screen.queryByText(/\( %\)/)).not.toBeInTheDocument()
  })

  it('reste lisible quand les endpoints échouent', async () => {
    crmApi.getObjectifsAttainment.mockRejectedValueOnce(new Error('x'))
    crmApi.getRoiSources.mockRejectedValueOnce(new Error('x'))
    crmApi.getSlaBreach.mockRejectedValueOnce(new Error('x'))
    renderWithStore(<CrmInsightsPanel />)
    await waitFor(() =>
      expect(screen.getAllByText('Données indisponibles — réessayez.').length)
        .toBeGreaterThanOrEqual(2))
  })
})

describe('CrmInsightsPanel — LB30 cache session TTL 60s', () => {
  it('un remontage (bascule graphique→kanban→graphique) dans le TTL ne refait AUCUN appel réseau', async () => {
    const { unmount } = renderWithStore(<CrmInsightsPanel />)
    await waitFor(() => expect(screen.getByText('Leads signés — sami')).toBeInTheDocument())
    expect(crmApi.getObjectifsAttainment).toHaveBeenCalledTimes(1)
    // ChartsView démonte entièrement quand la vue change (rendu conditionnel
    // de LeadsPage) — on simule exactement ce remontage.
    unmount()
    renderWithStore(<CrmInsightsPanel />)
    // Les données apparaissent IMMÉDIATEMENT (cache), sans attendre un fetch.
    expect(screen.getByText('Leads signés — sami')).toBeInTheDocument()
    expect(crmApi.getObjectifsAttainment).toHaveBeenCalledTimes(1)
    expect(crmApi.getRoiSources).toHaveBeenCalledTimes(1)
    expect(crmApi.getSlaBreach).toHaveBeenCalledTimes(1)
  })

  it('un changement de company invalide le cache — 3 nouveaux appels réseau', async () => {
    const { unmount } = renderWithStore(<CrmInsightsPanel />, 1)
    await waitFor(() => expect(screen.getByText('Leads signés — sami')).toBeInTheDocument())
    expect(crmApi.getObjectifsAttainment).toHaveBeenCalledTimes(1)
    unmount()
    renderWithStore(<CrmInsightsPanel />, 2)
    await waitFor(() => expect(crmApi.getObjectifsAttainment).toHaveBeenCalledTimes(2))
    expect(crmApi.getRoiSources).toHaveBeenCalledTimes(2)
    expect(crmApi.getSlaBreach).toHaveBeenCalledTimes(2)
  })
})

describe('CrmInsightsPanel — retards lus dans le résumé (count + premières lignes)', () => {
  // La forme vient du contrat serveur ; seuls le nombre et les lignes varient.
  const resume = (count, nbLignes) => {
    const [ligne] = exempleContrat('crm', 'lead_sla_resume').results
    return Promise.resolve({
      data: {
        ...exempleContrat('crm', 'lead_sla_resume'),
        count,
        ids: Array.from({ length: count }, (_, i) => i + 1),
        results: Array.from({ length: nbLignes }, (_, i) => (
          { ...ligne, id: i + 1, nom: `Prospect ${i + 1}` })),
      },
    })
  }

  it('948 retards, 10 lignes servies : « … et 938 autre(s). »', async () => {
    crmApi.getSlaBreach.mockImplementationOnce(() => resume(948, 10))
    renderWithStore(<CrmInsightsPanel />)
    await waitFor(() => expect(screen.getByText('… et 938 autre(s).')).toBeInTheDocument())
    expect(screen.getByText('948')).toBeInTheDocument()
    expect(screen.getAllByText(/^Prospect \d+$/)).toHaveLength(10)
  })

  it('autant de retards que de lignes : pas de « et N autre(s) »', async () => {
    crmApi.getSlaBreach.mockImplementationOnce(() => resume(10, 10))
    renderWithStore(<CrmInsightsPanel />)
    await waitFor(() => expect(screen.getByText('Prospect 10')).toBeInTheDocument())
    expect(screen.queryByText(/autre\(s\)/)).not.toBeInTheDocument()
  })

  it('aucun retard : message vide, ni pastille ni « et N autre(s) »', async () => {
    crmApi.getSlaBreach.mockImplementationOnce(() => resume(0, 0))
    renderWithStore(<CrmInsightsPanel />)
    await waitFor(() =>
      expect(screen.getByText('Aucun lead en retard de premier contact.')).toBeInTheDocument())
    expect(screen.queryByText(/autre\(s\)/)).not.toBeInTheDocument()
  })

  it('délai désactivé (contrat vide) : message dédié', async () => {
    crmApi.getSlaBreach.mockResolvedValueOnce(
      reponseContrat('crm', 'lead_sla_resume', 'exemple_vide'))
    renderWithStore(<CrmInsightsPanel />)
    await waitFor(() => expect(screen.getByText(/SLA désactivé/)).toBeInTheDocument())
  })
})

describe('crmApi.getSlaBreach — la requête du bandeau et du kanban', () => {
  it('demande le résumé (resume=1), jamais les fiches entières', async () => {
    const reel = (await vi.importActual('../../../api/crmApi')).default
    await reel.getSlaBreach()
    expect(api.get).toHaveBeenCalledWith('/crm/leads/sla-breach/', { params: { resume: 1 } })
  })
})
