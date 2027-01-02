import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

beforeAll(polyfillResizeObserver)

function renderPage(ui) {
  return render(<MemoryRouter><ThemeProvider>{ui}</ThemeProvider></MemoryRouter>)
}

/* WR8 — La page cohortes rend le taux de signature + délai moyen par cohorte
   depuis GET /reporting/insights/cohorts/. */

vi.mock('../../api/reportingApi', () => ({
  default: {
    cohorts: vi.fn(() => Promise.resolve({
      data: {
        from: '2025-07-01', to: '2026-06-30', group_by: null,
        cohorts: [
          { cohorte: '2026-04', nb_leads: 20, devis_envoyes: 10, devis_signes: 3, taux_signature: 30.0, avg_days_to_sign: 18.5 },
          { cohorte: '2026-06', nb_leads: 4, devis_envoyes: 0, devis_signes: 0, taux_signature: null, avg_days_to_sign: null },
          { cohorte: '2026-05', nb_leads: 15, devis_envoyes: 10, devis_signes: 6, taux_signature: 60.0, avg_days_to_sign: 12.0 },
        ],
      },
    })),
  },
}))

import reportingApi from '../../api/reportingApi'
import CohortsPage from './CohortsPage'
import { polyfillResizeObserver } from '../../test/selectNatif'

describe('CohortsPage (WR8 — cohortes de leads)', () => {
  it('rend les cohortes (taux + délai) dans le tableau', async () => {
    renderPage(<CohortsPage />)

    // Les mois de cohorte apparaissent (tableau + libellés du graphique).
    expect((await screen.findAllByText('2026-04')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('2026-05').length).toBeGreaterThan(0)
    // En-têtes du tableau (DataTable rend l'en-tête en double : mesure + réel).
    expect(screen.getAllByText('Taux signature').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Délai moyen').length).toBeGreaterThan(0)

    expect(reportingApi.cohorts).toHaveBeenCalledWith({})
  })

  it('écrit la fenêtre renvoyée par le serveur, jamais « depuis le début »', async () => {
    renderPage(<CohortsPage />)
    expect((await screen.findAllByText(/Leads créés du .*2025.*2026/)).length).toBeGreaterThan(0)
    expect(screen.queryByText('Depuis le début')).not.toBeInTheDocument()
  })

  it('un échec propose Réessayer puis relance', async () => {
    reportingApi.cohorts.mockRejectedValueOnce(new Error('500'))
    renderPage(<CohortsPage />)
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    const avant = reportingApi.cohorts.mock.calls.length
    fireEvent.click(bouton)
    await waitFor(() => expect(reportingApi.cohorts.mock.calls.length).toBe(avant + 1))
  })
})

describe('CohortsPage — le graphique se lit en tableau', () => {
  it('mêmes taux que le graphique', async () => {
    renderPage(<CohortsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Taux de signature par cohorte : voir en tableau' }))
    const tableau = screen.getByRole('table', { name: 'Taux de signature par cohorte' })
    expect(tableau).toHaveTextContent('2026-05')
    expect(tableau).toHaveTextContent(/60[,.]0/)
    // Aucun devis envoyé : pas de taux, jamais « 0 % ».
    expect(tableau).not.toHaveTextContent('2026-06')
  })
})
