/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { get: vi.fn() } } }))

import calepinageApi from '../../../api/calepinageApi'
import BandeauConceptionRapide from './BandeauConceptionRapide'

const api = calepinageApi.calepinages
const RAPIDE = {
  ...exempleContrat('calepinage', 'calepinage_detail'),
  ...exempleContrat('calepinage', 'calepinage_detail', 'exemple_rapide'),
}

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('BandeauConceptionRapide — lecture en échec', () => {
  it('première lecture en échec : dite, « Réessayer » relit et affiche le bandeau', async () => {
    api.get.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue({ data: RAPIDE })
    render(<BandeauConceptionRapide calepinageId={7} rechargerLe={null} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('L’état de la conception n’a pas pu être lu.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-conception-rapide')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('relecture en échec : le bandeau reste, dit « pas à jour »', async () => {
    api.get.mockResolvedValueOnce({ data: RAPIDE }).mockRejectedValue(new Error('réseau'))
    const { rerender } = render(<BandeauConceptionRapide calepinageId={7} rechargerLe={null} />)
    await screen.findByTestId('cal-conception-rapide')
    rerender(<BandeauConceptionRapide calepinageId={7} rechargerLe="b" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('pas à jour')
    expect(screen.getByTestId('cal-conception-rapide')).toBeInTheDocument()
  })
})
