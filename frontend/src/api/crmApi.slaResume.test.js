/* Nouveau fichier car : aucun test de `crmApi.js` n'observe les paramètres
   envoyés au serveur pour les dépassements de délai de premier contact. */
import { describe, it, expect, vi } from 'vitest'

vi.mock('./axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: {} })) } }))

import api from './axios'
import crmApi from './crmApi'

describe('crmApi.getSlaBreach', () => {
  it('demande le résumé (resume=1), jamais les fiches entières', async () => {
    await crmApi.getSlaBreach()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(api.get).toHaveBeenCalledWith('/crm/leads/sla-breach/', { params: { resume: 1 } })
  })
})
