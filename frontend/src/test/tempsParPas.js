import { act } from '@testing-library/react'
import { vi } from 'vitest'

// Le temps avance par pas : React repose ses minuteurs entre deux `act`, pas au milieu d'un seul (sinon une attente de
// 60 s d'un bloc ne verrait qu'UN nouvel essai, et « rien ne repart » serait vrai d'office).
const PAS_MS = 500
export const attendre = async (ms) => {
  let reste = ms
  do {
    const pas = Math.min(PAS_MS, reste); reste -= pas
    await act(async () => { await vi.advanceTimersByTimeAsync(pas) })
  } while (reste > 0)
}
