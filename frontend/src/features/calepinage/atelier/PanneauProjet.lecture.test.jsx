/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { get: vi.fn() } } }))

import calepinageApi from '../../../api/calepinageApi'
import Projet from './PanneauProjet'

const api = calepinageApi.calepinages

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('PanneauProjet — rattachement non lu', () => {
  it('l’échec se dit, l’import attend, « Réessayer » relit', async () => {
    api.get.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue({ data: { lead: { id: 12 } } })
    render(<MemoryRouter><Projet calepinageId={7} /></MemoryRouter>)
    expect(await screen.findByRole('alert')).toHaveTextContent('rattachement de ce calepinage n’a pas pu être lu')
    expect(screen.queryByTestId('cal-projet-import-rattachement')).toBeNull()
    expect(screen.getByTestId('cal-projet-choisir')).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByTestId('cal-projet-import-rattachement')).toHaveTextContent('même lead'))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
