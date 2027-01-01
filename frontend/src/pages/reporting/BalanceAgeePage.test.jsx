import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

beforeAll(polyfillResizeObserver)
afterEach(cleanup)

const monter = () => render(
  <MemoryRouter>
    <BalanceAgeePage />
  </MemoryRouter>,
)

vi.mock('../../api/ventesApi', () => ({
  default: {
    getBalanceAgee: vi.fn(() => Promise.resolve({
      data: [
        {
          client_id: 42, client_nom: 'ACME SARL',
          b0_30: 1000, b31_60: 0, b61_90: 0, b90_plus: 0, total: 1000,
        },
      ],
    })),
    getClientRelevePdf: vi.fn(() => Promise.resolve({ data: new Blob() })),
  },
}))
vi.mock('../../api/reportingApi', () => ({
  default: { balanceAgeeXlsx: vi.fn() },
}))

import reportingApi from '../../api/reportingApi'
import ventesApi from '../../api/ventesApi'
import BalanceAgeePage from './BalanceAgeePage'
import { polyfillResizeObserver } from '../../test/selectNatif'

/* VX112 — drill-down « Relancer » depuis la balance âgée vers les relances
   filtrées sur le client (?client=<id>), miroir du ?produit= de
   MouvementsPage. Le PDF « Relevé » reste intact (2ᵉ action de ligne). */
describe('BalanceAgeePage (VX112 — drill-down Relancer)', () => {
  it('affiche un lien « Relancer » vers /ventes/relances?client=<id> et garde le bouton Relevé', async () => {
    render(
      <MemoryRouter>
        <BalanceAgeePage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('ACME SARL')).toBeInTheDocument()

    const relancerLink = screen.getByRole('link', { name: /Relancer/ })
    expect(relancerLink).toHaveAttribute('href', '/ventes/relances?client=42')

    expect(screen.getByRole('button', { name: /Relevé/ })).toBeInTheDocument()
  })
})

describe('BalanceAgeePage — un export raté le dit (S4)', () => {
  it('affiche le message exact', async () => {
    reportingApi.balanceAgeeXlsx.mockRejectedValue(new Error('500'))
    monter()
    await userEvent.click(await screen.findByRole('button', { name: /Exporter/ }))
    expect(await screen.findByText("L'export n'a pas pu être fait. Réessayez.")).toBeInTheDocument()
  })
})

describe('BalanceAgeePage — un chargement raté propose de réessayer (S3)', () => {
  it('erreur et Réessayer, ni « 0 » ni liste vide, puis les données', async () => {
    ventesApi.getBalanceAgee.mockRejectedValueOnce(new Error('500'))
    monter()
    const reessayer = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.queryByText('Aucun encours client')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    await userEvent.click(reessayer)
    expect(await screen.findByText('ACME SARL')).toBeInTheDocument()
  })
})
