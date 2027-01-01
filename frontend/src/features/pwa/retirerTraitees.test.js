import { afterEach, expect, it, vi } from 'vitest'

vi.mock('../../api/notificationsApi', () => ({ default: { encoreDues: vi.fn() } }))
import notificationsApi from '../../api/notificationsApi'
import { retirerTraitees } from './retirerTraitees'

const affiche = (id) => ({ data: { id }, close: vi.fn() })
const poser = (liste) => vi.stubGlobal('navigator', {
  serviceWorker: { getRegistration: () => Promise.resolve({ getNotifications: () => Promise.resolve(liste) }) },
})
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

it('retire de l’appareil ce qui est traité, garde ce qui attend', async () => {
  const [traitee, due] = [affiche(1), affiche(2)]
  poser([traitee, due])
  notificationsApi.encoreDues.mockResolvedValue({ data: { ids: [2] } })
  await retirerTraitees()
  expect(traitee.close).toHaveBeenCalled()
  expect(due.close).not.toHaveBeenCalled()
})

it('sans notification affichée, aucune requête ; sur une panne, rien ne part', async () => {
  poser([])
  await retirerTraitees()
  expect(notificationsApi.encoreDues).not.toHaveBeenCalled()
  const reste = affiche(3)
  poser([reste])
  notificationsApi.encoreDues.mockRejectedValue(new Error('réseau'))
  await retirerTraitees()
  expect(reste.close).not.toHaveBeenCalled()
})
