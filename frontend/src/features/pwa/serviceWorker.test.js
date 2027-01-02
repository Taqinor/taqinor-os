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

async function recevoir(...corps) {
  const attentes = []
  corps.forEach((c) => ecouteurs.push({ data: { json: () => c }, waitUntil: (p) => attentes.push(p) }))
  await Promise.all(attentes)
}

describe('sw.js — une rafale d’alertes pareilles (SEM-09)', () => {
  const body = 'Ouvrez la notification pour voir le dossier.'
  const alerte = (id) => ({ title: 'Lead non contacté', body, id, link: `/crm/leads?lead=${id}` })
  let affichees
  beforeEach(() => {
    affichees = []
    self.registration.getNotifications = () => Promise.resolve([...affichees])
    showNotification.mockImplementation((title, { body: texte, data, tag }) => {
      affichees = affichees.filter((n) => n.tag !== tag)
      const n = { title, body: texte, data, tag, close: () => { affichees = affichees.filter((x) => x !== n) } }
      affichees.push(n)
      return Promise.resolve()
    })
  })
  afterEach(() => {
    delete self.registration.getNotifications
    showNotification.mockImplementation(() => Promise.resolve())
  })

  it('cinq reçues ensemble tiennent en une, qui les compte, ouvre la liste et ne sonne plus', async () => {
    await recevoir(...[1, 2, 3, 4, 5].map(alerte))
    expect(affichees).toHaveLength(1)
    expect(affichees[0].title).toBe('Lead non contacté · 5')
    expect(affichees[0].data).toMatchObject({ link: '/notifications', ids: [1, 2, 3, 4, 5] })
    expect(showNotification.mock.calls.map(([, o]) => Boolean(o.silent))).toEqual([false, true, true, true, true])
    // Le même dossier revient : il n'est pas compté deux fois.
    await recevoir(alerte(3))
    expect(affichees[0].title).toBe('Lead non contacté · 5')
  })

  it('quatre citations sur le même prospect sonnent une fois et ouvrent ce prospect (SEM-20)', async () => {
    const citee = (id) => ({ ...alerte(id), title: 'Votre nom est cité', link: '/crm/leads?lead=35' })
    await recevoir(...[1, 2, 3, 4].map(citee))
    expect(affichees.map((n) => n.title)).toEqual(['Votre nom est cité · 4'])
    expect(affichees[0].data).toMatchObject({ link: '/crm/leads?lead=35', ids: [1, 2, 3, 4] })
    expect(showNotification.mock.calls.filter(([, o]) => !o.silent)).toHaveLength(1)
  })

  it('un autre type et une approbation à boutons restent à part', async () => {
    const approbation = { ...alerte(7), approval: { approveToken: 'a', rejectToken: 'r' } }
    await recevoir(alerte(1), { ...alerte(2), title: 'Ticket confié' }, approbation)
    expect(affichees).toHaveLength(3)
  })
})

describe('sw.js — essai depuis les réglages (NT-43)', () => {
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

  it('une notification qui en réunit plusieurs reste tant qu’une seule attend (SEM-09)', async () => {
    const groupe = { data: { ids: [1, 2] }, close: vi.fn() }
    poser([groupe])
    notificationsApi.encoreDues.mockResolvedValue({ data: { ids: [2] } })
    await retirerTraitees()
    expect(notificationsApi.encoreDues).toHaveBeenCalledWith([1, 2])
    expect(groupe.close).not.toHaveBeenCalled()
    notificationsApi.encoreDues.mockResolvedValue({ data: { ids: [] } })
    await retirerTraitees()
    expect(groupe.close).toHaveBeenCalled()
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

describe('sw.js — le toucher dit quelle notification s’ouvre', () => {
  async function toucher(data) {
    const openWindow = vi.fn()
    vi.stubGlobal('self', { clients: { matchAll: () => Promise.resolve([]), openWindow } })
    const attentes = []
    ecouteurs.notificationclick({ action: '', notification: { data, close: vi.fn() }, waitUntil: (p) => attentes.push(p) })
    await Promise.all(attentes)
    return openWindow.mock.calls[0][0]
  }

  it('marque l’adresse ; une alerte de plusieurs dossiers ouvre la liste sans rien marquer', async () => {
    expect(await toucher({ link: '/crm/leads?lead=4#notes', id: 12 })).toBe('/crm/leads?lead=4&notif=12.push#notes')
    expect(await toucher({ link: '/chantiers/3', liens: ['/chantiers/3'], ids: [5, 6] })).toBe('/chantiers/3?notif=5-6.push')
    expect(await toucher({ link: '/notifications', liens: ['/a', '/b'], ids: [1, 2] })).toBe('/notifications')
    expect(await toucher({ link: '/taches' })).toBe('/taches')
  })
})
