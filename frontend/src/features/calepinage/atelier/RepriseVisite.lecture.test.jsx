/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { releveVisite: vi.fn() } } }))

import calepinageApi from '../../../api/calepinageApi'
import RepriseVisite from './RepriseVisite'

const api = calepinageApi.calepinages

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('RepriseVisite — lecture en échec', () => {
  it('« Réessayer » relit la visite et retire l’erreur', async () => {
    api.releveVisite.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue(
      { data: exempleContrat('calepinage', 'calepinage_releve_visite', 'exemple_avant_reprise') })
    render(<MemoryRouter><RepriseVisite calepinageId={1} /></MemoryRouter>)
    expect(await screen.findByTestId('cal-reprise-erreur-lecture')).toHaveTextContent('n’a pas pu être lue')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-reprise-mesures')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-reprise-erreur-lecture')).toBeNull()
  })
})
