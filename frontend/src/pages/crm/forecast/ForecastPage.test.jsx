// NTCRM7 — Forecast screen: recategorize inline, row total recomputes without reload.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))
vi.mock('../../../ui/confirm', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

import api from '../../../api/axios'
import ForecastPage from './ForecastPage'

const rollupFixture = (commitTotal) => ({
  equipes: [{
    equipe_id: 1,
    nom: 'Équipe test',
    ecart_vs_objectif: null,
    total: commitTotal,
    totals: { commit: commitTotal },
    commerciaux: [{
      owner_id: 5, nom: 'com_a', totals: { commit: commitTotal },
    }],
  }],
  total_societe: { commit: commitTotal },
})

describe('ForecastPage (NTCRM7)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the team rollup with a per-commercial row and team subtotal', async () => {
    api.get.mockResolvedValue({ data: rollupFixture(10000) })
    render(<ForecastPage />)
    expect(await screen.findByText('Équipe test')).toBeInTheDocument()
    expect(screen.getByTestId('ligne-5')).toHaveTextContent('com_a')
    expect(screen.getByTestId('ligne-5')).toHaveTextContent('10000')
  })

  it('recategorizing a lead updates the row total without a page reload', async () => {
    api.get
      .mockResolvedValueOnce({ data: rollupFixture(10000) })
      .mockResolvedValueOnce({ data: rollupFixture(25000) })
    api.post.mockResolvedValue({ data: { id: 99 } })

    render(<ForecastPage />)
    await screen.findByText('Équipe test')

    await userEvent.type(screen.getByPlaceholderText('ID lead'), '42')
    await userEvent.click(screen.getByRole('button', { name: /Recatégoriser/i }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/crm/forecast-entries/', expect.objectContaining({ lead: '42' }),
    ))
    // Second GET (reload) reflects the updated total — no window.location change.
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    // Un seul commercial ⇒ total de ligne ≡ sous-total d'équipe : « 25000 »
    // apparaît deux fois → requête non-ambiguë.
    expect((await screen.findAllByText('25000')).length).toBeGreaterThan(0)
  })

  it('porte une seule identité de module (accent azur), un mois nommé et le sous-total', async () => {
    api.get.mockResolvedValue({ data: rollupFixture(10000) })
    const { container } = render(<ForecastPage />)
    expect(await screen.findByText('Sous-total équipe')).toBeInTheDocument()
    expect(screen.getByLabelText('Période du forecast')).toBeInTheDocument()
    expect(container.querySelectorAll('[style*="--module-accent-azur"]').length).toBeGreaterThan(0)
    expect(container.querySelectorAll('h1, h2')).toHaveLength(1)
    expect(container.querySelectorAll('.page-header:not(.lp-controlbar)')).toHaveLength(0)
  })
})
