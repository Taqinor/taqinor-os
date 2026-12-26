/* Les écrans disent eux-mêmes ces refus : le message global ne s'y ajoute pas. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import api from '../../../api/axios'
import { lireSuivi, poserAccord } from './directeurApi'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

describe('Prises en main — appels sans message global', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('lire le suivi (403 du référent) et poser un accord', async () => {
    api.get.mockResolvedValue({ data: { employes: [] } })
    api.post.mockResolvedValue({ data: { accorde: true } })
    expect(await lireSuivi()).toEqual({ employes: [] })
    expect(api.get).toHaveBeenCalledWith('/onboarding/prise-en-main/suivi/', { suppressErrorToast: true })
    expect(await poserAccord(31, { accorde: true })).toEqual({ accorde: true })
    expect(api.post).toHaveBeenCalledWith('/onboarding/prise-en-main/employes/31/accord/', { accorde: true }, { suppressErrorToast: true })
  })
})
