import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./axios', () => ({ default: { post: vi.fn(() => Promise.resolve({ data: {} })), patch: vi.fn(() => Promise.resolve({ data: {} })) } }))

import api from './axios'
import crmApi from './crmApi'

const URL = '/crm/relance-etapes/7/reporter/'
const SILENCE = { suppressErrorToast: true }
const BASE = { rappel_le: '2026-10-01', rappel_heure: '10:30' }

beforeEach(() => vi.clearAllMocks())

// L5F-297 — la note du report part au serveur ; sans note, corps inchangé.
describe('reporterRelanceEtape — la note', () => {
  it.each([
    ['sans mode, sans note', BASE, BASE],
    ['avec mode, sans note', { ...BASE, mode: 'veille' }, { ...BASE, mode: 'veille' }],
    ['note vide : corps inchangé', { ...BASE, note: '' }, BASE],
    ['sans mode, avec note', { ...BASE, note: 'Après la récolte' }, { ...BASE, note: 'Après la récolte' }],
    ['avec mode, avec note', { ...BASE, mode: 'veille', note: 'Voyage' }, { ...BASE, mode: 'veille', note: 'Voyage' }],
  ])('%s', (_cas, envoi, corps) => {
    crmApi.reporterRelanceEtape(7, envoi)
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post.mock.calls[0]).toStrictEqual([URL, corps, SILENCE])
  })
})

describe('updateLead — configuration de requête facultative', () => {
  it('transmet la configuration au PATCH', () => {
    crmApi.updateLead(5, { ville: 'Safi' }, SILENCE)
    expect(api.patch.mock.calls[0]).toStrictEqual(['/crm/leads/5/', { ville: 'Safi' }, SILENCE])
  })
  it('sans configuration, l’appel reste à deux arguments', () => {
    crmApi.updateLead(5, { ville: 'Safi' })
    expect(api.patch.mock.calls[0]).toStrictEqual(['/crm/leads/5/', { ville: 'Safi' }])
  })
})
