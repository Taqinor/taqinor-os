/* Lot 69 — les blocs de Production : une lecture en échec se dit, avec « Réessayer », sans vider le déjà lu. */
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { polyfillResizeObserver } from '../../../test/selectNatif'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { exportCsv: vi.fn(), diagrammeEnergie: vi.fn(), resultat: vi.fn(), explications: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import TapisHoraire from './TapisHoraire'

const PANNE = { response: { status: 500, data: {} } }
const CSV = 'annee;mois;jour;heure;production_kw\n2021;6;1;12;4,5\n'

beforeAll(() => { polyfillResizeObserver() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('TapisHoraire (lot 69)', () => {
  it('lecture en échec : dit, « Réessayer » relit — pas « Lancer la simulation »', async () => {
    calepinageApi.calepinages.exportCsv.mockRejectedValueOnce(PANNE).mockResolvedValue({ data: CSV })
    render(<MemoryRouter><TapisHoraire calepinageId={1} /></MemoryRouter>)
    const avis = await screen.findByTestId('cal-tapis-echec')
    expect(avis).toHaveTextContent('La série horaire n’a pas pu être lue.')
    expect(screen.queryByTestId('cal-tapis-vide')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-tapis')).toBeInTheDocument()
    expect(calepinageApi.calepinages.exportCsv).toHaveBeenCalledTimes(2)
  })
})
