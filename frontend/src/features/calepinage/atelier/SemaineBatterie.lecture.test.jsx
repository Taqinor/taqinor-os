/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { exportCsv: vi.fn() } } }))

import calepinageApi from '../../../api/calepinageApi'
import SemaineBatterie from './SemaineBatterie'

const api = calepinageApi.calepinages

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('SemaineBatterie — lecture en échec', () => {
  it('l’échec se dit, « Réessayer » relit la série', async () => {
    api.exportCsv.mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValue({ data: 'annee;mois;jour;heure;batterie_soc_pct\n2020;3;8;0;50\n' })
    render(<SemaineBatterie calepinageId={1} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('La série horaire n’a pas pu être lue.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('acal447-titre')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    await waitFor(() => expect(api.exportCsv).toHaveBeenCalledTimes(2))
  })
})
