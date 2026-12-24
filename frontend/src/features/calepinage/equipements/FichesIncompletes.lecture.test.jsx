/* Lot 69 — des équipements illisibles se disent avec « Réessayer », et le clic relit. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

const equipements = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { equipements: (...a) => equipements(...a) } },
}))
const { default: FichesIncompletes } = await import('./FichesIncompletes')

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('FichesIncompletes — lecture en échec', () => {
  it('propose « Réessayer » et affiche le panneau après la relecture', async () => {
    equipements.mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_equipements') })
    render(<MemoryRouter><FichesIncompletes calepinageId={1} /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-fiches-panneau')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-fiches-erreur')).toBeNull()
    expect(equipements).toHaveBeenCalledTimes(2)
  })
})
