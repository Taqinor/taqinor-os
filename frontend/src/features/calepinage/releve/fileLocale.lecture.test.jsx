/* Lot 69 — la file gardée sur l'appareil non relue se dit, avec « Réessayer » (jamais un silence). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, renderHook, act } from '@testing-library/react'

const file = { anciennesEnFile: vi.fn(), releveEnAttente: vi.fn(), rejouerReleve: vi.fn() }
vi.mock('../fileEnvoiPhotos', () => ({
  anciennesEnFile: (...a) => file.anciennesEnFile(...a),
  releveEnAttente: (...a) => file.releveEnAttente(...a),
  rejouerReleve: (...a) => file.rejouerReleve(...a),
  adopterAnciennes: vi.fn(), supprimerAnciennes: vi.fn(), mettreReleveEnFile: vi.fn(), oublierReleveEnFile: vi.fn(),
}))

const { default: AnciennesEnFile } = await import('./AnciennesEnFile')
const { default: useReleveEnFile } = await import('./useReleveEnFile')

beforeEach(() => {
  vi.clearAllMocks()
  file.anciennesEnFile.mockResolvedValue({ releve: true, photos: 0 })
  file.releveEnAttente.mockResolvedValue(true)
  file.rejouerReleve.mockResolvedValue({ restantes: 1 })
})
afterEach(cleanup)

describe('file locale non relue', () => {
  it('anciennes : l’échec est dit, « Réessayer » relit et les montre', async () => {
    file.anciennesEnFile.mockRejectedValueOnce(new Error('IndexedDB'))
    render(<AnciennesEnFile calepinageId="1" />)
    expect(await screen.findByTestId('releve-anciennes-illisibles')).toHaveTextContent('n’ont pas pu être relus')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('releve-anciennes')).toBeInTheDocument()
    expect(screen.queryByTestId('releve-anciennes-illisibles')).toBeNull()
  })

  it('relevé en attente : le hook dit l’échec et relit sur demande', async () => {
    file.releveEnAttente.mockRejectedValueOnce(new Error('IndexedDB'))
    file.rejouerReleve.mockRejectedValueOnce(new Error('IndexedDB'))
    const { result } = renderHook(() => useReleveEnFile('1', {}))
    await waitFor(() => expect(result.current.echecLecture).toBe(true))
    await act(async () => { await result.current.relire() })
    expect(result.current.echecLecture).toBe(false)
    expect(result.current.enAttente).toBe(true)
  })
})
