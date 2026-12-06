// ADEP19 (C-ADEP-021) — au démarrage, un `fetchMe` qui échoue SANS refus
// d'authentification (réseau, 503) ne redirige plus vers /login : les loaders
// rendent l'état « hors ligne » (écran HorsLigneDemarrage). Seul 401/403 redirige.
//
// node:test (la couche *.test.mjs de la CI ne sait pas charger du JSX) : le code
// RÉEL des loaders est extrait de `index.jsx` (de `bootstrapPromise` à la garde de
// module) et exécuté ; seule la frontière `store.dispatch(fetchMe())` est bouchonnée
// avec la forme de rejet posée par ADEP33 ({ status, reseau }).
// Test-du-test : remettre `return buildLoginRedirect(request)` sur tout échec ⇒ les
// cas réseau et 503 échouent.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const src = readFileSync(path.join(__dirname, 'index.jsx'), 'utf8')
const debut = src.indexOf('let bootstrapPromise = null')
const fin = src.indexOf('// ODX6 — Garde de MODULE')
assert.ok(debut > 0 && fin > debut, 'bloc des loaders introuvable dans index.jsx')
const bloc = src.slice(debut, fin)

function monter(rejet, { enLigne = true, garde = null } = {}) {
  const etat = { isAuthenticated: false, user: null, role: null, permissions: [], depuisProfilGarde: false }
  const fetchMe = () => ({ type: 'fetchMe' })
  fetchMe.fulfilled = { match: (r) => r.fulfilled === true }
  // AVIS340 — thunk réel bouchonné : ouvre avec le profil gardé s'il existe (rend vrai), sinon faux.
  const ouvrirDepuisProfilGarde = () => () => {
    if (!garde) return false
    Object.assign(etat, { isAuthenticated: true, user: garde, depuisProfilGarde: true })
    return true
  }
  const store = {
    appels: 0,
    getState: () => ({ auth: etat }),
    dispatch: (action) => {
      if (typeof action === 'function') return action(store.dispatch)
      store.appels += 1
      if (rejet) return Promise.resolve({ fulfilled: false, payload: rejet })
      etat.isAuthenticated = true
      etat.user = { portee: 'interne' }
      return Promise.resolve({ fulfilled: true, payload: etat.user })
    },
  }
  const redirect = (to) => ({ redirectTo: to })
  const fabrique = new Function(
    'store', 'fetchMe', 'redirect', 'portalHomePath', 'peutEntrerDansPortail',
    'cheminMotDePassePortail', 'estAutoriseEntree', 'resolveLandingFromAuth', 'URL', 'navigator',
    'ouvrirDepuisProfilGarde',
    `${bloc}\nreturn { authLoader, rootLoader, relireProfilGarde }`,
  )
  const loaders = fabrique(
    store, fetchMe, redirect, () => null, () => true, () => null, () => true,
    () => '/dashboard', URL, { onLine: enLigne }, ouvrirDepuisProfilGarde,
  )
  return { ...loaders, etat, store }
}

const requete = { request: { url: 'http://localhost/dashboard' } }

test('échec réseau : pas de redirection, état hors ligne', async () => {
  const { authLoader } = monter({ status: null, reseau: true })
  const res = await authLoader(requete)
  assert.deepEqual(res, { horsLigne: true })
})

// J3 — un serveur qui RÉPOND (5xx) ou qui répond LENTEMENT (délai dépassé) n'est pas « hors ligne ».
test('503 : pas de redirection, état « serveur lent » (le serveur a répondu)', async () => {
  const { authLoader, rootLoader } = monter({ status: 503, reseau: false, expire: false })
  assert.deepEqual(await authLoader(requete), { horsLigne: true, lent: true })
  assert.deepEqual(await rootLoader(), { horsLigne: true, lent: true })
})

test('J3 — délai dépassé, navigateur en ligne : « serveur lent », jamais « Hors ligne »', async () => {
  const { authLoader } = monter({ status: null, reseau: true, expire: true })
  assert.deepEqual(await authLoader(requete), { horsLigne: true, lent: true })
})

test('J3 — délai dépassé, navigateur HORS LIGNE : état hors ligne (vrai hors ligne inchangé)', async () => {
  const { authLoader } = monter({ status: null, reseau: true, expire: true }, { enLigne: false })
  assert.deepEqual(await authLoader(requete), { horsLigne: true })
})

test('401 et 403 : redirection vers /login avec ?next= comme avant', async () => {
  for (const status of [401, 403]) {
    const { authLoader } = monter({ status, reseau: false })
    const res = await authLoader(requete)
    assert.equal(res.redirectTo, `/login?next=${encodeURIComponent('/dashboard')}`)
  }
})

test('session valide : le loader laisse passer (null)', async () => {
  const { authLoader } = monter(null)
  assert.equal(await authLoader(requete), null)
})

// AVIS340 — appli rouverte SANS réseau sur un appareil qui a déjà une session : elle s'ouvre avec le
// profil gardé ; l'écran « Hors ligne » ne reste que pour un appareil sans session connue.
// Test-du-test : retirer l'appel à `ouvrirDepuisProfilGarde` dans `ensureSession` ⇒ le 1er cas échoue.
const PROFIL_GARDE = { username: 'tech', portee: 'interne' }

test('AVIS340 — échec réseau + profil gardé : la route s’ouvre (aucun écran bloquant)', async () => {
  const { authLoader, etat } = monter({ status: null, reseau: true }, { enLigne: false, garde: PROFIL_GARDE })
  assert.equal(await authLoader(requete), null)
  assert.equal(etat.depuisProfilGarde, true)
})

test('AVIS340 — échec réseau sans profil gardé : écran « Hors ligne » comme avant', async () => {
  const { authLoader } = monter({ status: null, reseau: true }, { enLigne: false })
  assert.deepEqual(await authLoader(requete), { horsLigne: true })
})

test('AVIS340 — 401/403 ou serveur lent : jamais ouvert depuis le profil gardé', async () => {
  for (const status of [401, 403]) {
    const { authLoader } = monter({ status, reseau: false }, { garde: PROFIL_GARDE })
    assert.equal((await authLoader(requete)).redirectTo, `/login?next=${encodeURIComponent('/dashboard')}`)
  }
  const { authLoader } = monter({ status: 503, reseau: false }, { garde: PROFIL_GARDE })
  assert.deepEqual(await authLoader(requete), { horsLigne: true, lent: true })
})

test('AVIS340 — retour du réseau : profil relu pour de bon, un 401 rend « session refusée »', async () => {
  const refuse = monter({ status: 401, reseau: false }, { garde: PROFIL_GARDE })
  refuse.etat.depuisProfilGarde = true
  assert.equal(await refuse.relireProfilGarde(), true)
  const accepte = monter(null)
  accepte.etat.depuisProfilGarde = true
  assert.equal(await accepte.relireProfilGarde(), false)
  assert.equal(accepte.store.appels, 1)
  const ouverteEnLigne = monter(null)
  assert.equal(await ouverteEnLigne.relireProfilGarde(), false)
  assert.equal(ouverteEnLigne.store.appels, 0)
})
