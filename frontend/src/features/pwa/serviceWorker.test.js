import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest'
import notificationsApi from '../../api/notificationsApi'
import { retirerTraitees } from './retirerTraitees'

/* AERR123 — une décision d'approbation prise depuis la notification push
   (`decider-push`) qui échoue (401 jeton expiré, réseau) n'était JAMAIS dite :
   `postApprovalToken` faisait `.catch(() => undefined)` sans lire `res.ok`, et
   la notification était déjà fermée. Le vrai `src/sw.js` est chargé avec les
   modules workbox bouchonnés et un `self` simulé. */

vi.mock('../../api/notificationsApi', () => ({ default: { encoreDues: vi.fn() } }))
vi.mock('workbox-precaching', () => ({
  precacheAndRoute: vi.fn(), cleanupOutdatedCaches: vi.fn(), matchPrecache: vi.fn(),
}))
vi.mock('workbox-routing', () => ({ NavigationRoute: class {}, registerRoute: vi.fn() }))
vi.mock('workbox-strategies', () => ({ StaleWhileRevalidate: class {} }))
vi.mock('workbox-expiration', () => ({ ExpirationPlugin: class {} }))

const ecouteurs = {}
const showNotification = vi.fn(() => Promise.resolve())
const fetchMock = vi.fn()

beforeAll(async () => {
  vi.stubGlobal('self', {
    addEventListener: (type, fn) => { ecouteurs[type] = fn },
    registration: { showNotification },
    clients: { matchAll: vi.fn(() => Promise.resolve([])), claim: vi.fn() },
    location: { origin: 'https://erp.test' },
    __WB_MANIFEST: [],
  })
  vi.stubGlobal('fetch', fetchMock)
  await import('../../sw.js')
})
afterAll(() => { vi.unstubAllGlobals() })
beforeEach(() => { showNotification.mockClear(); fetchMock.mockReset() })

async function approuver() {
  const attentes = []
  ecouteurs.notificationclick({
    action: 'approve',
    notification: { data: { approval: { approveToken: 'jeton', rejectToken: 'r' } }, close: vi.fn() },
    waitUntil: (p) => attentes.push(p),
  })
  await Promise.all(attentes)
}

describe('sw.js — essai depuis les réglages (NT-43)', () => {
  const recevoir = async (corps) => {
    const attentes = []
    ecouteurs.push({ data: { json: () => corps }, waitUntil: (p) => attentes.push(p) })
    await Promise.all(attentes)
  }
  it('dit à la page qu’il est arrivé, une fois affiché ; une vraie notification ne dit rien', async () => {
    const page = { postMessage: vi.fn() }
    self.clients.matchAll.mockResolvedValue([page])
    await recevoir({ title: 'Ticket confié' })
    expect(page.postMessage).not.toHaveBeenCalled()
    await recevoir({ title: 'Essai de notification', essai: true })
    expect(showNotification).toHaveBeenCalledTimes(2)
    expect(page.postMessage).toHaveBeenCalledWith({ type: 'ESSAI_ARRIVE' })
    self.clients.matchAll.mockResolvedValue([])
  })
})

describe('sw.js — decider-push (AERR123)', () => {
  it('decider-push 401 : notification d’échec vers /approbations', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 401 })
    await approuver()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ token: 'jeton' })
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification.mock.calls[0][0]).toBe('Décision non enregistrée')
    expect(showNotification.mock.calls[0][1].data.link).toBe('/approbations')
  })

  it('réponse 2xx : aucune notification', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200 })
    await approuver()
    expect(showNotification).not.toHaveBeenCalled()
  })

  it('rejet réseau : même notification d’échec', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await approuver()
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification.mock.calls[0][0]).toBe('Décision non enregistrée')
  })
})

describe('retirer du téléphone ce qui est traité', () => {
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
})
