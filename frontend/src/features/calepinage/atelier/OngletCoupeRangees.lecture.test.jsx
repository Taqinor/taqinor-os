/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { layout: vi.fn(), explications: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import OngletCoupeRangees from './OngletCoupeRangees'

const api = calepinageApi.calepinages

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('OngletCoupeRangees — lecture en échec', () => {
  it('jamais « Aucun pan » sur un échec ; « Réessayer » relit', async () => {
    api.layout.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue({ data: { roof_layout: null } })
    render(<MemoryRouter><OngletCoupeRangees calepinageId={1} /></MemoryRouter>)
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger la conception.')
    expect(screen.queryByTestId('cal-coupe-vide')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-coupe-vide')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
