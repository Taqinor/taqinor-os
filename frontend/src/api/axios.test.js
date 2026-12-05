import { describe, it, expect, vi, beforeEach } from 'vitest'

/* ACAL2047 — une écriture dont la réponse expire ne toaste pas quand l'appel est marqué
   `silencieuxExpiration` (l'écran dit lui-même « trop tard mais créé »). Comportement :
   on joue le refus dans l'intercepteur de réponse de l'instance. */
const mocks = vi.hoisted(() => ({ toastError: vi.fn() }))
vi.mock('../lib/toast', () => ({
  toastError: mocks.toastError,
  errorMessageFrom: () => 'Une erreur est survenue.',
}))
vi.mock('../lib/journalProblemes', () => ({ signalerErreurRequete: vi.fn() }))
vi.mock('../lib/tamponDiagnostic', () => ({ noterRequete: vi.fn() }))

import api from './axios'

const refuser = (config) => {
  const gestionnaire = api.interceptors.response.handlers.find((h) => h && h.rejected)
  return gestionnaire.rejected({ code: 'ECONNABORTED', config: { method: 'post', url: '/calepinage/x/', ...config } })
}

describe('intercepteur : expiration d’une écriture (ACAL2047)', () => {
  beforeEach(() => { mocks.toastError.mockClear() })

  it('sans option : le toast « écriture expirée » s’affiche', async () => {
    await expect(refuser({})).rejects.toBeTruthy()
    expect(mocks.toastError).toHaveBeenCalledTimes(1)
  })

  it('silencieuxExpiration : aucun toast, l’erreur est rendue à l’écran', async () => {
    await expect(refuser({ silencieuxExpiration: true })).rejects.toMatchObject({ code: 'ECONNABORTED' })
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  it('suppressErrorToast : aucun toast non plus', async () => {
    await expect(refuser({ suppressErrorToast: true })).rejects.toBeTruthy()
    expect(mocks.toastError).not.toHaveBeenCalled()
  })
})
