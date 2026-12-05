// T5/V3 (AVIS301) — le rejeu de la file des visites ne toaste pas : un envoi mis en file n'est pas
// une erreur, l'état par élément (« Enregistré sur l'appareil » / « Échec ») le dit déjà.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { post } = vi.hoisted(() => ({ post: vi.fn() }))
vi.mock('./axios', () => ({ default: { post: (...a) => post(...a), get: vi.fn() } }))

import offlinesyncApi from './offlinesyncApi'

beforeEach(() => { vi.clearAllMocks(); post.mockResolvedValue({ data: { results: [] } }) })

describe('offlinesyncApi.envoyerLot — T5/V3', () => {
  it('un lot de visites part sans toast global (503 de passerelle : pas d’alerte au détail brut)', async () => {
    await offlinesyncApi.envoyerLot([{ client_op_id: 'a', op_type: 'visite.jalon' }])
    expect(post).toHaveBeenCalledWith(
      '/offlinesync/operations/batch/',
      { ops: [{ client_op_id: 'a', op_type: 'visite.jalon' }] },
      expect.objectContaining({ suppressErrorToast: true }),
    )
  })

  it('un lot d’un autre module garde le toast global', async () => {
    await offlinesyncApi.envoyerLot([{ client_op_id: 'b', op_type: 'crm.note' }])
    expect(post.mock.calls[0][2]).toBeUndefined()
  })
})
