import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/* VX29 — CommercialDashboard restylé sur le kit (Card/Stat/Table/BarArrondie).
   Couvre : rendu des KPIs et, surtout, la correction du bug EmptyState — la
   version d'avant passait `message=` (ignoré par l'API réelle title/description),
   donc le texte ne s'affichait pas. Ici on prouve que title + description
   s'affichent, et que l'export est désactivé sans données. */

vi.mock('../../api/reportingApi', () => ({
  default: {
    commercialDashboard: vi.fn(() => Promise.resolve({
      data: {
        total_leads: 0,
        total_signes: 0,
        win_rate_pct: 0,
        sales_velocity: { avg_days: null, sample_count: 0 },
        funnel: [],
        time_in_stage: [],
        leaderboard: [],
      },
    })),
    winLossBySource: vi.fn(() => Promise.resolve({
      data: {
        summary: { nb_total: 0, nb_won: 0, nb_lost: 0, overall_close_rate_pct: 0 },
        by_canal: [],
        top_loss_reasons: [],
        by_source_technique: [],
      },
    })),
    // WIR100(a) — carte Vélocité par étape (FG29).
    funnelVelocity: vi.fn(() => Promise.resolve({ data: { velocity: [] } })),
  },
}))

import reportingApi from '../../api/reportingApi'
import CommercialDashboard from './CommercialDashboard'

const monter = (adresse = '/') => render(
  <MemoryRouter initialEntries={[adresse]}><CommercialDashboard /></MemoryRouter>,
)

describe('CommercialDashboard (VX29)', () => {
  it('affiche le titre et les libellés de KPI', async () => {
    monter()
    expect(await screen.findByText('Tableau commercial')).toBeInTheDocument()
    expect(await screen.findByText('Total leads')).toBeInTheDocument()
    await waitFor(() => expect(reportingApi.commercialDashboard).toHaveBeenCalled())
  })

  it('VX148 — entonnoir vide rend ChartEmpty (pas un EmptyState nu)', async () => {
    monter()
    expect(await screen.findByText("Aucune donnée d'entonnoir")).toBeInTheDocument()
    expect(screen.getByText('Aucun lead à placer dans le pipeline. Leads créés : Depuis le début')).toBeInTheDocument()
  })

  it('rend un EmptyState avec title + description quand le classement est vide (bug corrigé)', async () => {
    monter()
    fireEvent.click(await screen.findByText('Classement'))
    expect(await screen.findByText('Aucun devis signé')).toBeInTheDocument()
    expect(screen.getByText('Aucun devis signé. Devis acceptés : Depuis le début')).toBeInTheDocument()
  })

  it('désactive le bouton Exporter quand le classement est vide', async () => {
    monter()
    fireEvent.click(await screen.findByText('Classement'))
    const btn = await screen.findByRole('button', { name: /Exporter/i })
    expect(btn).toBeDisabled()
  })

  it('la période de l’adresse part aux deux appels qui la lisent, pas à la vélocité par étape', async () => {
    monter('/?from=2026-01-01&to=2026-03-31')
    const bornes = { from: '2026-01-01', to: '2026-03-31' }
    await waitFor(() => expect(reportingApi.commercialDashboard).toHaveBeenLastCalledWith(bornes))
    expect(reportingApi.winLossBySource).toHaveBeenLastCalledWith(bornes)
    expect(reportingApi.funnelVelocity).toHaveBeenLastCalledWith()
    expect(await screen.findByText(/Tout l'historique : ne suit pas la période/)).toBeInTheDocument()
    expect(screen.queryByText(/sur cette période/)).not.toBeInTheDocument()
  })

  it('un échec propose Réessayer par bloc, sans zéro, puis relance', async () => {
    reportingApi.funnelVelocity.mockRejectedValueOnce(new Error('500'))
    monter()
    expect(await screen.findByText('Vélocité par étape indisponible.')).toBeInTheDocument()
    const avant = reportingApi.funnelVelocity.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(reportingApi.funnelVelocity.mock.calls.length).toBe(avant + 1))
  })
})

describe('CommercialDashboard — l’entonnoir se lit en tableau', () => {
  it('étape, effectif et part', async () => {
    reportingApi.commercialDashboard.mockResolvedValueOnce({
      data: {
        total_leads: 8, total_signes: 2, win_rate_pct: 25,
        sales_velocity: { avg_days: null, sample_count: 0 },
        funnel: [{ stage: 'a', label: 'Étape A', count: 8, conversion_pct: 100 }],
        time_in_stage: [], leaderboard: [],
      },
    })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Entonnoir de conversion : voir en tableau' }))
    const tableau = screen.getByRole('table', { name: 'Entonnoir de conversion' })
    expect(tableau).toHaveTextContent('Étape A')
    expect(tableau).toHaveTextContent('100 %')
  })
})
