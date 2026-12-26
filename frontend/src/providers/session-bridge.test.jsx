import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  AUTH_LOGOUT_EVENT, PREFIXES_VIDES_A_LA_DECONNEXION, SESSION_EXPIRED_EVENT, SW_MEDIA_CACHE, brancherSourceDeSession,
  emitAuthLogout, emitSessionExpired, sessionEstActive,
} from './session-bridge'

// LW45 (suite) — `emitAuthLogout` est le point d'émission PARTAGÉ appelé par
// le thunk `logoutUser` (logout local, cf. `authSlice.logoutEvent.test.jsx`)
// et par le gestionnaire cross-onglet de `SessionProvider.jsx`. Sans lui, le
// listener `leadPrefetch.js` (LW45) reste inerte en production — aucun code
// ne dispatchait l'événement avant ce fix.

describe('session-bridge — emitAuthLogout', () => {
  it('dispatche AUTH_LOGOUT_EVENT sur window', () => {
    const listener = vi.fn()
    window.addEventListener(AUTH_LOGOUT_EVENT, listener)
    try {
      emitAuthLogout()
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener(AUTH_LOGOUT_EVENT, listener)
    }
  })

  it('AUTH_LOGOUT_EVENT correspond au LOGOUT_EVENT écouté par leadPrefetch.js', async () => {
    const { LOGOUT_EVENT } = await import('../features/crm/workspace/leadPrefetch')
    expect(AUTH_LOGOUT_EVENT).toBe(LOGOUT_EVENT)
  })

  // ADCG52 — poste partagé : les aperçus authentifiés ne survivent pas à la déconnexion.
  it('emitAuthLogout vide le cache média du service worker', async () => {
    const stock = new Map([[SW_MEDIA_CACHE, ['/api/django/ged/versions/1/apercu/']], ['workbox-precache-v2', []]])
    const caches = {
      delete: vi.fn(async (nom) => stock.delete(nom)),
      keys: async () => [...stock.keys()],
      has: async (nom) => stock.has(nom),
    }
    vi.stubGlobal('caches', caches)
    try {
      emitAuthLogout()
      await Promise.resolve()
      expect(caches.delete).toHaveBeenCalledWith(SW_MEDIA_CACHE)
      expect(await caches.has(SW_MEDIA_CACHE)).toBe(false)
      expect(await caches.keys()).toEqual(['workbox-precache-v2'])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('emitAuthLogout sans Cache API ne lève rien', () => {
    vi.stubGlobal('caches', undefined)
    try {
      expect(() => emitAuthLogout()).not.toThrow()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  // Revue F2 #4 — aucun écran /taches/* monté (le module n'est même pas importé ici) : la journée en cache,
  // les brouillons et la file hors ligne du module Tâches partent quand même à la déconnexion.
  it('emitAuthLogout hors des écrans Tâches vide les clés taches:* et la file taches', async () => {
    const { createModuleOutboxStore } = await import('../lib/offlineStore')
    const magasin = window.localStorage
    magasin.clear()
    magasin.setItem('taches:aujourdhui:7:2026-11-17', '{"donnees":{"titre":"Canari confidentiel"}}')
    magasin.setItem('taches:brouillon:1:7', '{"texte":"Relancer"}')
    magasin.setItem('taqinor:draft:taches:plan-projet:3', '{}')
    magasin.setItem('taqinor:draft:devis:9', '{}')
    await createModuleOutboxStore('taches').save([{ client_op_id: 'op-1', op_type: 'ajouter', payload: { userId: 7 } }])
    try {
      emitAuthLogout()
      await vi.waitFor(async () => expect(await createModuleOutboxStore('taches').load()).toEqual([]))
      const restantes = Array.from({ length: magasin.length }, (_, i) => magasin.key(i))
      expect(restantes.filter((c) => c.startsWith('taches:') || c.startsWith('taqinor:draft:taches:'))).toEqual([])
      expect(magasin.getItem('taqinor:draft:devis:9')).toBe('{}')
    } finally {
      magasin.clear()
    }
  })

  // ACAL1949 (revue) — le module calepinage n'est JAMAIS importé ici : après un rechargement, une déconnexion faite
  // avant d'ouvrir un écran du calepinage vide quand même ses photos et relevés gardés, et rien d'autre.
  it('emitAuthLogout sans le module calepinage chargé vide ses photos et relevés gardés', async () => {
    const { createBinaryOutboxStore } = await import('../lib/offlineStore')
    const { store } = createBinaryOutboxStore()
    const etrangere = { client_op_id: 'op-3', op_type: 'photo_intervention', meta: { intervention: 4 } }
    await store.save([
      { client_op_id: 'op-1', op_type: 'calepinage.releve', meta: { calepinageId: 1, utilisateurId: 7, corps: {} } },
      { client_op_id: 'op-2', op_type: 'calepinage.photo', meta: { calepinageId: 1, utilisateurId: 7, genre: 'drone' } },
      etrangere,
    ])
    emitAuthLogout()
    await vi.waitFor(async () => expect(await createBinaryOutboxStore().store.load()).toEqual([etrangere]))
    await store.save([])
  })

  it('les préfixes vidés couvrent ceux du module Tâches (cache de journée, brouillon)', async () => {
    const { PREFIXE_CACHE } = await import('../features/taches/horsligne/cacheJournee')
    const { PREFIXE_BROUILLON } = await import('../features/taches/saisie/FeuilleSaisie')
    for (const prefixe of [PREFIXE_CACHE, PREFIXE_BROUILLON]) {
      expect(PREFIXES_VIDES_A_LA_DECONNEXION.some((p) => prefixe.startsWith(p))).toBe(true)
    }
  })

  it('SW_MEDIA_CACHE correspond au MEDIA_CACHE de sw.js', () => {
    const source = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../sw.js'), 'utf8')
    expect(source).toMatch(new RegExp(`const MEDIA_CACHE = '${SW_MEDIA_CACHE}'`))
  })
})

// Correctif « modale Session expirée sur page publique » — une session ne peut
// EXPIRER que si elle a EXISTÉ. `emitSessionExpired` interroge la source de
// vérité branchée par `store/index.js` (`auth.isAuthenticated`) avant d'émettre.
describe('session-bridge — Stock L5 achats', () => {
  it('la déconnexion vide les clés stock-l5.achats.*', () => {
    window.localStorage.setItem('stock-l5.achats.brouillons', '{"7":{"reference":"CF-0090"}}')
    emitAuthLogout()
    expect(window.localStorage.getItem('stock-l5.achats.brouillons')).toBeNull()
  })
})

describe('session-bridge — emitSessionExpired exige une session préalable', () => {
  afterEach(() => { brancherSourceDeSession(null) })

  const capturer = (fn) => {
    const listener = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, listener)
    try {
      fn()
    } finally {
      window.removeEventListener(SESSION_EXPIRED_EVENT, listener)
    }
    return listener
  }

  it('sans source branchée, aucune session n\'est supposée', () => {
    brancherSourceDeSession(null)
    expect(sessionEstActive()).toBe(false)
    expect(capturer(emitSessionExpired)).not.toHaveBeenCalled()
  })

  it('n\'émet rien quand la source dit « pas connecté »', () => {
    brancherSourceDeSession(() => false)
    expect(capturer(emitSessionExpired)).not.toHaveBeenCalled()
  })

  it('émet quand la source dit « connecté »', () => {
    brancherSourceDeSession(() => true)
    expect(capturer(emitSessionExpired)).toHaveBeenCalledTimes(1)
  })

  it('relit la source à CHAQUE appel (jamais figée au démarrage)', () => {
    let connecte = false
    brancherSourceDeSession(() => connecte)
    expect(capturer(emitSessionExpired)).not.toHaveBeenCalled()
    connecte = true
    expect(capturer(emitSessionExpired)).toHaveBeenCalledTimes(1)
  })

  it('une source qui lève est traitée comme « pas de session »', () => {
    brancherSourceDeSession(() => { throw new Error('store pas prêt') })
    expect(sessionEstActive()).toBe(false)
    expect(capturer(emitSessionExpired)).not.toHaveBeenCalled()
  })
})
