import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import contrat from '../../../../../backend/django_core/apps/portail/contract_samples/mes_commissions.json'

/* F9 / F8 — le devis par sa référence, le taux en français, le total hors annulées. */

vi.mock('../../../api/portailApi', () => ({
  default: { partenaire: { commissions: { releve: vi.fn(), pdf: vi.fn() } } },
}))
import portailApi from '../../../api/portailApi'
import PortailPartenaireCommissions from './PortailPartenaireCommissions.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PortailPartenaireCommissions', () => {
  it('nomme le devis, écrit « 5 % » et dit que le total est hors annulées', async () => {
    portailApi.partenaire.commissions.releve.mockResolvedValue({ data: contrat.exemple })
    render(<MemoryRouter><ThemeProvider><PortailPartenaireCommissions /></ThemeProvider></MemoryRouter>)
    const ligne = await screen.findByText(/devis DEV-202611-0027/)
    expect(ligne.textContent).toContain('× 5 %')
    expect(ligne.textContent).not.toContain('n°')
    expect(screen.getByText('Total du relevé (hors annulées)')).toBeTruthy()
  })
})
