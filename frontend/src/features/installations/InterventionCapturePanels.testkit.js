import { vi } from 'vitest'

/* Fabriques de mocks partagées par les tests d'InterventionCapturePanels
   (check_duplicats_litteraux). Les `vi.mock(...)` restent dans chaque test
   (hoistage) ; le contenu vient d'ici par import dynamique. */

export const fieldOutboxMock = (outbox) => ({
  withOfflineFallback: outbox.withOfflineFallback,
  queuePhoto: outbox.queuePhoto,
  FIELD_OPS: outbox.FIELD_OPS,
  // PEM38 — l'aide du scan regarde les deux files : ici, rien en attente.
  fieldOutbox: { pending: () => Promise.resolve([]) },
  binaryOutbox: { pending: () => Promise.resolve([]) },
})

export const prefsMock = () => ({
  compressPhotoForUpload: vi.fn((f) => Promise.resolve(f)),
})

/* `../../ui` réel, seuls les deux toasts sont espionnés. */
export const uiMock = async (importOriginal, toasts) => {
  const actual = await importOriginal()
  return { ...actual, toast: { ...actual.toast, success: toasts.success, error: toasts.error } }
}
