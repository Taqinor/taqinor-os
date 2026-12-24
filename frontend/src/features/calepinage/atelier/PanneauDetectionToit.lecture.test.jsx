/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { detectionToitDisponible: vi.fn() } } }))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import PanneauDetectionToit from './PanneauDetectionToit'

const api = calepinageApi.calepinages

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('PanneauDetectionToit — lecture en échec', () => {
  it('un échec n’est pas « non activée » : il se dit, « Réessayer » relit', async () => {
    api.detectionToitDisponible.mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_detection_toit', 'exemple_disponibilite') })
    render(<PanneauDetectionToit calepinageId={7} builderApi={{}} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être vérifiée')
    expect(screen.queryByTestId('cal-detection-indisponible')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-detection-panneau')).toBeInTheDocument()
  })
})
