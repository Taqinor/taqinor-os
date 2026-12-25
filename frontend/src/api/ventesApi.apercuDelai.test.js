// La lecture de l'aperçu de conception porte la constante `LECTURE_LENTE`, jamais un nombre en dur.
import { describe, it, expect, vi } from 'vitest'

vi.mock('./axios', () => ({ default: { post: vi.fn(), get: vi.fn() } }))
vi.mock('./calepinage/simulation', () => ({ LECTURE_LENTE: { timeout: 123456 } }))

import api from './axios'
import ventesApi from './ventesApi'

describe('ventesApi.apercuConception', () => {
  it('prend son délai de LECTURE_LENTE', () => {
    ventesApi.apercuConception({ lead: 1 })
    expect(api.post.mock.calls[0][2].timeout).toBe(123456)
  })
})
