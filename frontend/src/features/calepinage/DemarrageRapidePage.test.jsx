import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/* Lot 69 — une lecture des réglages en échec ne remplace jamais les réglages déjà lus. */
const get = vi.fn()
vi.mock('../../api/calepinageApi', () => ({ default: { parametres: { get: (...a) => get(...a) } } }))
vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
vi.mock('./reglages/DemarrageRapide', () => ({
  default: ({ reglages, onChange }) => (
    <div>
      <output data-testid="recu">{reglages ? reglages.simulation.marque : 'rien'}</output>
      <button type="button" onClick={onChange}>Appliquer</button>
    </div>
  ),
}))

const { default: DemarrageRapidePage } = await import('./DemarrageRapidePage')
const LU = { data: { simulation: { marque: 'demo' }, electrique_societe: {} } }
const rendre = () => render(<MemoryRouter><DemarrageRapidePage /></MemoryRouter>)

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

describe('DemarrageRapidePage', () => {
  it('relecture en échec : les réglages lus restent, « pas à jour » et « Réessayer » relit', async () => {
    get.mockResolvedValueOnce(LU).mockRejectedValueOnce(new Error('panne')).mockResolvedValue(LU)
    rendre()
    await waitFor(() => expect(screen.getByTestId('recu').textContent).toBe('demo'))
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer' }))
    expect(await screen.findByText(/pas à jour/)).toBeTruthy()
    expect(screen.getByTestId('recu').textContent).toBe('demo')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByText(/pas à jour/)).toBeNull())
    expect(get).toHaveBeenCalledTimes(3)
  })

  it('première lecture en échec : l’échec est dit, avec « Réessayer »', async () => {
    get.mockRejectedValueOnce(new Error('panne')).mockResolvedValue(LU)
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByTestId('recu').textContent).toBe('demo'))
  })
})
