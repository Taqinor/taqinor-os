/* Lot 69 — les blocs de Production : une lecture en échec se dit, avec « Réessayer », sans vider le déjà lu. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { exportCsv: vi.fn(), diagrammeEnergie: vi.fn(), resultat: vi.fn(), explications: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import CarteFluxEnergie from './CarteFluxEnergie'

const PANNE = { response: { status: 500, data: {} } }

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CarteFluxEnergie (lot 69)', () => {
  const data = () => exempleContrat('calepinage', 'calepinage_resultat', 'exemple')

  it('schéma en échec : « Réessayer » relit et efface le refus', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:schema')
    URL.revokeObjectURL = vi.fn()
    calepinageApi.calepinages.diagrammeEnergie.mockRejectedValueOnce(PANNE).mockResolvedValue({ data: new Blob(['<svg/>']) })
    render(<CarteFluxEnergie calepinageId={1} data={data()} />)
    fireEvent.click(screen.getByTestId('acal762-bascule'))
    await screen.findByTestId('acal762-refus')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('acal762-schema')).toBeInTheDocument()
    expect(screen.queryByTestId('acal762-refus')).toBeNull()
  })

  it('relecture en échec (carte rouverte) : le schéma reste, « pas à jour », non révoqué', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:schema')
    URL.revokeObjectURL = vi.fn()
    calepinageApi.calepinages.diagrammeEnergie.mockResolvedValueOnce({ data: new Blob(['<svg/>']) }).mockRejectedValue(PANNE)
    render(<CarteFluxEnergie calepinageId={1} data={data()} />)
    fireEvent.click(screen.getByTestId('acal762-bascule'))
    await screen.findByTestId('acal762-schema')
    fireEvent.click(screen.getByTestId('acal762-bascule'))
    fireEvent.click(screen.getByTestId('acal762-bascule'))
    expect(await screen.findByTestId('acal762-refus')).toHaveTextContent('Affichage pas à jour.')
    expect(screen.getByTestId('acal762-schema')).toBeInTheDocument()
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  })
})
