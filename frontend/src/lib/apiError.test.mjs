import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getApiError, apiErrorMessage, apiErrorMessageServi, finDeCoupure, premiereErreurDeLaCoupure,
} from './apiError.js'

/* VX203 — Contrat d'erreur UNIQUE : `getApiError` couvre les formes DRF
   réelles (detail/non_field_errors/champ/429/500 HTML/timeout/réseau). */

test('getApiError: detail simple', () => {
  const err = { response: { status: 400, data: { detail: 'Client requis' } } }
  assert.deepEqual(getApiError(err), { message: 'Client requis', fieldErrors: undefined })
})

test('getApiError: non_field_errors', () => {
  const err = { response: { status: 400, data: { non_field_errors: ['Combinaison déjà utilisée'] } } }
  assert.equal(getApiError(err).message, 'Combinaison déjà utilisée')
})

test('getApiError: erreurs par champ → fieldErrors + message nomme le champ (AERR52)', () => {
  const err = { response: { status: 400, data: { nom: ['Ce champ est requis'], email: ['Email invalide'] } } }
  const { message, fieldErrors } = getApiError(err)
  assert.equal(message, 'Nom : Ce champ est requis')
  assert.deepEqual(fieldErrors, { nom: 'Ce champ est requis', email: 'Email invalide' })
  // Clé hors carte : clé humanisée.
  const autre = { response: { status: 400, data: { date_echeance: ['Date invalide'] } } }
  assert.equal(getApiError(autre).message, 'Date echeance : Date invalide')
})

test('getApiError: 429 throttle', () => {
  const err = { response: { status: 429, data: { detail: 'Throttled' } } }
  assert.match(getApiError(err).message, /Trop de requêtes/)
})

test('getApiError: 500 HTML brut → message générique, jamais le HTML', () => {
  const err = {
    response: {
      status: 500,
      data: '<!DOCTYPE html><html><body>Server Error</body></html>',
      headers: { 'content-type': 'text/html; charset=utf-8' },
    },
  }
  const { message } = getApiError(err)
  assert.ok(!message.includes('<'))
  assert.match(message, /Erreur serveur/)
})

test('getApiError: timeout (ECONNABORTED)', () => {
  const err = { code: 'ECONNABORTED' }
  assert.match(getApiError(err).message, /expiré/)
})

test('getApiError: écriture expirée (ECONNABORTED, post) — ACNC52', () => {
  const ecriture = { code: 'ECONNABORTED', config: { method: 'post' } }
  assert.equal(getApiError(ecriture).message,
    "La réponse n'est pas arrivée : l'action a peut-être abouti. Vérifiez avant de recommencer.")
  for (const method of ['put', 'PATCH', 'delete']) {
    assert.match(getApiError({ code: 'ECONNABORTED', config: { method } }).message, /peut-être abouti/)
  }
  const lecture = { code: 'ECONNABORTED', config: { method: 'get' } }
  assert.equal(getApiError(lecture).message, 'La connexion a expiré. Vérifiez votre connexion et réessayez.')
})

// T4-U1-011 / T4-U2-018 / T4-U3-014 — les listes (leads, devis…) rangent `err.message` d'axios quand le serveur n'a
// pas répondu, puis l'écran le relit comme `response.data` : le texte technique anglais ne doit JAMAIS passer.
test('getApiError: message technique axios rangé comme donnée → phrase française', () => {
  const expire = getApiError({ response: { data: 'timeout of 20000ms exceeded' } }).message
  assert.equal(expire, 'La connexion a expiré. Vérifiez votre connexion et réessayez.')
  assert.match(getApiError({ response: { data: 'Network Error' } }).message, /[Cc]onnexion/)
  assert.doesNotMatch(getApiError({ response: { data: 'Request failed with status code 502' } }).message, /Request failed/)
  assert.doesNotMatch(getApiError({ message: 'timeout of 60000ms exceeded' }, 'Repli.').message, /timeout of/)
})

test('getApiError: Network Error', () => {
  // VX156 — le moment « erreur réseau » porte désormais la voix Taqinor
  // (honnête, rassurante : la saisie n'est pas perdue).
  const err = { message: 'Network Error' }
  assert.match(getApiError(err).message, /[Cc]onnexion/)
})

test('getApiError: fallback si aucune forme reconnue', () => {
  const err = { response: { status: 400, data: {} } }
  assert.equal(getApiError(err, 'Repli FR').message, 'Repli FR')
})

test('getApiError: chaîne brute (non-JSON, non-HTML)', () => {
  const err = { response: { status: 400, data: 'Erreur texte simple' } }
  assert.equal(getApiError(err).message, 'Erreur texte simple')
})

test('apiErrorMessage: raccourci message-seul (compat lib/toast.js)', () => {
  const err = { response: { status: 400, data: { detail: 'X' } } }
  assert.equal(apiErrorMessage(err), 'X')
})

// ADEV112 — corps d'erreur en Blob (/proposal, responseType blob) ou `{erreurs: …}` :
// le message SERVI, jamais « Une erreur est survenue. ».
test('apiErrorMessageServi: detail d’un 409 en Blob', async () => {
  const detail = 'Devis commercial incomplet : nomenclature trop longue'
  const data = new Blob([JSON.stringify({ detail })], { type: 'application/json' })
  assert.equal(await apiErrorMessageServi({ response: { status: 409, data } }), detail)
  // Sans décodage, le contrat synchrone tombait sur le générique (cause racine).
  assert.equal(apiErrorMessage({ response: { status: 409, data } }), 'Une erreur est survenue.')
})

test('apiErrorMessageServi: premier message d’`erreurs` (dict, liste de {message}, Blob)', async () => {
  assert.equal(await apiErrorMessageServi(
    { response: { status: 400, data: { erreurs: { langue: ['Langue inconnue'] } } } }), 'Langue inconnue')
  assert.equal(await apiErrorMessageServi(
    { response: { status: 409, data: { erreurs: [{ champ: 'x', message: 'Pièce manquante' }] } } }), 'Pièce manquante')
  const blob = new Blob([JSON.stringify({ erreurs: ['Canal absent'] })])
  assert.equal(await apiErrorMessageServi({ response: { status: 409, data: blob } }), 'Canal absent')
})

test('apiErrorMessageServi: Blob illisible ou corps ordinaire → contrat habituel', async () => {
  assert.equal(await apiErrorMessageServi({ response: { status: 400, data: new Blob(['%PDF']) } }),
    'Une erreur est survenue.')
  assert.equal(await apiErrorMessageServi({ response: { status: 400, data: { detail: 'X' } } }), 'X')
})

// AVIS342 — « Connexion perdue » une fois par coupure : seule la 1re requête sans réponse le dit ; une
// réponse du serveur clôt la coupure et la suivante est redite.
test('premiereErreurDeLaCoupure : vrai une fois par coupure, rouvert par finDeCoupure', () => {
  finDeCoupure()
  assert.equal(premiereErreurDeLaCoupure(), true)
  assert.equal(premiereErreurDeLaCoupure(), false)
  assert.equal(premiereErreurDeLaCoupure(), false)
  finDeCoupure()
  assert.equal(premiereErreurDeLaCoupure(), true)
})
