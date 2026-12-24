/* Lot 69 — écrêtage : une lecture en échec se dit, avec « Réessayer » (le bloc ne disparaît pas en silence). */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { resultat: vi.fn() } } }))
vi.mock('../atelier/modeExpert', () => ({ useModeExpert: () => [true] }))

import calepinageApi from '../../../api/calepinageApi'
import HistogrammeEcretage from './HistogrammeEcretage'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('HistogrammeEcretage (lot 69)', () => {
  it('premier chargement en échec : dit, « Réessayer » relit', async () => {
    const entree = exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple_entrees_onduleur').ecretage
    calepinageApi.calepinages.resultat.mockRejectedValueOnce(new Error('x')).mockResolvedValue({
      data: { simule: true, simulation_perimee: false, cascade: { etapes: [{ etape: 'ecretage', entree }] } },
    })
    render(<HistogrammeEcretage calepinageId={1} />)
    expect(await screen.findByTestId('acal737-echec')).toHaveTextContent('L’écrêtage n’a pas pu être lu.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('acal737-phrase')).toBeInTheDocument()
    expect(screen.queryByTestId('acal737-echec')).toBeNull()
  })
})
