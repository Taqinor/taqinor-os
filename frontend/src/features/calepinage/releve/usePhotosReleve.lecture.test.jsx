/* Lot 69 — des photos illisibles ne laissent pas des tuiles vides muettes (la photo serait reprise). */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, cleanup, waitFor, act } from '@testing-library/react'

const photos = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { photos: (...a) => photos(...a) } },
}))
vi.mock('../fileEnvoiPhotos', () => ({
  apercusEnAttente: async () => ({}), compterEnAttente: async () => 0, deposerOuMettreEnFile: vi.fn(),
  genresEnAttente: async () => [], rejouerFile: async () => ({ envoyees: 0, refusees: [], restantes: 0 }),
}))
const { default: usePhotosReleve } = await import('./usePhotosReleve')
const PHOTO = { id: 5, genre: 'drone', url: '/x/' }

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('usePhotosReleve — lecture en échec', () => {
  it('garde les photos lues, signale l’échec, et la relecture l’efface', async () => {
    photos.mockResolvedValueOnce({ data: { photos: [PHOTO] } }).mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue({ data: { photos: [PHOTO] } })
    const { result } = renderHook(() => usePhotosReleve(1))
    await waitFor(() => expect(result.current.photos).toEqual([PHOTO]))
    expect(result.current.echecLecture).toBe(false)
    await act(async () => { result.current.recharger() })
    await waitFor(() => expect(result.current.echecLecture).toBe(true))
    expect(result.current.photos).toEqual([PHOTO])
    await act(async () => { result.current.recharger() })
    await waitFor(() => expect(result.current.echecLecture).toBe(false))
  })
})
