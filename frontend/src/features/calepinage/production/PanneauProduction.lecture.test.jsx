/* Lot 69 — une relecture du résultat en échec ne vide pas le panneau Production : « pas à jour » + « Réessayer ». */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), exportCsv: vi.fn(() => Promise.resolve({ data: '' })), simuler: vi.fn(),
      diagrammeEnergie: vi.fn(), explications: vi.fn(() => Promise.resolve({ data: {} })),
    },
    moteur: { resultat: vi.fn() },
    parametres: { get: vi.fn() },
  },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import PanneauProduction from './PanneauProduction'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PanneauProduction — relecture en échec (lot 69)', () => {
  it('garde le résultat lu, le dit « pas à jour », « Réessayer » relit', async () => {
    const bon = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    calepinageApi.calepinages.resultat.mockResolvedValueOnce(bon)
      .mockRejectedValueOnce({ response: { status: 500 } }).mockResolvedValue(bon)
    calepinageApi.calepinages.simuler.mockResolvedValue({ status: 200, data: {} })
    render(<MemoryRouter><PanneauProduction calepinageId={1} /></MemoryRouter>)
    await screen.findByTestId('cal236-par-pan')

    fireEvent.click(screen.getByTestId('calx48-lancer-bouton'))
    const avis = await screen.findByTestId('cal236-perimee')
    expect(avis).toHaveTextContent('Affichage pas à jour.')
    expect(screen.getByTestId('cal236-par-pan')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('cal236-perimee')).toBeNull())
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('cal236-par-pan')).toBeInTheDocument()
  })
})
