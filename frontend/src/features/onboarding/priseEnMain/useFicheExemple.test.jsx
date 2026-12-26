import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import useFicheExemple from './useFicheExemple'
import { creerFicheExemple, lireFicheExemple, retirerFicheExemple } from './priseEnMainApi'

vi.mock('./priseEnMainApi', () => ({
  lireFicheExemple: vi.fn(),
  creerFicheExemple: vi.fn(),
  retirerFicheExemple: vi.fn(),
}))

const FICHE = {
  lead: 9, client: 4, etape: 31, nom: 'Exemple (votre fiche d’essai)',
  telephone: '+212600000000', avis: null,
}

beforeEach(() => { vi.clearAllMocks() })

describe('useFicheExemple', () => {
  it('sans accord : aucun appel', async () => {
    const { result } = renderHook(() => useFicheExemple(false))
    await act(async () => {})
    expect(lireFicheExemple).not.toHaveBeenCalled()
    expect(result.current.fiche).toBeUndefined()
  })

  it('lit, crée puis retire', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: null })
    creerFicheExemple.mockResolvedValue({ fiche: FICHE })
    retirerFicheExemple.mockResolvedValue({})
    const { result } = renderHook(() => useFicheExemple(true))
    await waitFor(() => expect(result.current.fiche).toBeNull())
    await act(() => result.current.creer())
    expect(result.current.fiche).toEqual(FICHE)
    await act(() => result.current.retirer())
    expect(result.current.fiche).toBeNull()
  })

  it('route qui refuse : rien à proposer', async () => {
    lireFicheExemple.mockRejectedValue({ response: { status: 404 } })
    const { result } = renderHook(() => useFicheExemple(true))
    await act(async () => {})
    expect(result.current.fiche).toBeUndefined()
  })
})
