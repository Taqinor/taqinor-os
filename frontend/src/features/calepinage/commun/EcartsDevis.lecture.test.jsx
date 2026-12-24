/* Lot 69 — une relecture des écarts en échec garde le bloc lu, le dit « pas à jour » et propose « Réessayer ». */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { publierMateriel } from '../../../api/calepinageMateriel'

const ecartsDevis = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { ecartsDevis: (...a) => ecartsDevis(...a) } },
}))
const { default: EcartsDevis } = await import('./EcartsDevis')
const ECARTS = exempleContrat('calepinage', 'calepinage_ecarts_devis')

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('EcartsDevis — lecture en échec', () => {
  it('relecture ratée : le choix lu reste, « pas à jour » et « Réessayer » ; le clic relit', async () => {
    ecartsDevis.mockResolvedValueOnce({ data: ECARTS }).mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue({ data: ECARTS })
    render(<EcartsDevis calepinageId={1} signature="a" />)
    await screen.findByText('Quel matériel garder ?')
    await act(async () => { publierMateriel(1) })
    expect(await screen.findByText(/pas à jour/)).toBeInTheDocument()
    expect(screen.getByTestId('cal-ecarts-devis')).toBeInTheDocument()
    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByText(/pas à jour/)).toBeNull())
    expect(ecartsDevis).toHaveBeenCalledTimes(3)
  })

  it('première lecture ratée : dit, avec « Réessayer »', async () => {
    ecartsDevis.mockRejectedValueOnce(new Error('x')).mockResolvedValue({ data: ECARTS })
    render(<EcartsDevis calepinageId={1} signature="a" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect((await screen.findAllByRole('radio')).length).toBeGreaterThan(0)
  })
})
