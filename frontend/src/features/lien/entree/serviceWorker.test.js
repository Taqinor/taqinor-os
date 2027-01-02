import { beforeAll, afterAll, expect, it, vi } from 'vitest'

/* POI-2 — un téléphone où l'application hors ligne est déjà installée : en ligne, l'ouverture d'un lien va
   au serveur (donc à client.html), jamais à la coquille gardée ; hors ligne, la coquille sert de repli.
   Le vrai `src/sw.js` est chargé, modules workbox bouchonnés. */
const gardes = { 'index.html': { page: 'coquille gardée' } }
const routes = []
vi.mock('workbox-precaching', () => ({
  precacheAndRoute: vi.fn(), cleanupOutdatedCaches: vi.fn(), matchPrecache: (nom) => Promise.resolve(gardes[nom]),
}))
vi.mock('workbox-routing', () => ({
  NavigationRoute: class { constructor(repondre) { this.repondre = repondre } }, registerRoute: (r) => routes.push(r),
}))
vi.mock('workbox-strategies', () => ({ StaleWhileRevalidate: class {} }))
vi.mock('workbox-expiration', () => ({ ExpirationPlugin: class {} }))

const reseau = vi.fn()
beforeAll(async () => {
  vi.stubGlobal('self', { addEventListener: vi.fn(), clients: {}, registration: {}, location: { origin: 'https://erp.test' }, __WB_MANIFEST: [] })
  vi.stubGlobal('fetch', reseau)
  await import('../../../sw.js')
})
afterAll(() => vi.unstubAllGlobals())

it('ancienne coquille en cache : le lien client va d’abord au serveur', async () => {
  const navigation = routes.find((r) => r?.repondre)
  const request = { url: 'https://erp.test/dossier/jeton' }
  reseau.mockResolvedValueOnce({ page: 'client.html' })
  expect(await navigation.repondre({ request })).toEqual({ page: 'client.html' })
  expect(reseau).toHaveBeenCalledWith(request)
  reseau.mockRejectedValueOnce(new Error('hors ligne'))
  expect(await navigation.repondre({ request })).toEqual({ page: 'coquille gardée' })
})
