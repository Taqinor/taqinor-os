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

test('getApiError: le nom technique du champ en tête du refus ne se lit pas', () => {
  const err = { response: { status: 409, data: { detail: "date_pose_prevue : la date est passée ; choisissez aujourd'hui ou plus tard.", field: 'date_pose_prevue', code: 'date_passee' } } }
  assert.equal(getApiError(err).message, "La date est passée ; choisissez aujourd'hui ou plus tard.")
  // Une phrase qui ne commence pas par CE champ reste telle quelle.
  const autre = { response: { status: 409, data: { detail: 'Acompte : pas encore encaissé.', field: 'date_prevue' } } }
  assert.equal(getApiError(autre).message, 'Acompte : pas encore encaissé.')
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

// Raccordement (lot 22) : le serveur refuse un texte avec une phrase qui nomme déjà le champ
// comme l'écran (« Le dispositif qui limite l’injection … ») ; le toast ne doit pas la
// précéder d'une clé humanisée (« Dispositif limitation injection : … »).
test('getApiError: un champ texte du raccordement est nommé comme l’écran, jamais par sa clé', () => {
  const phrase = 'Le dispositif qui limite l’injection doit être un texte : nommez l\'appareil qui tient le plafond.'
  const err = { response: { status: 400, data: { dispositif_limitation_injection: phrase } } }
  const { message, fieldErrors } = getApiError(err)
  assert.equal(message, phrase)
  assert.deepEqual(fieldErrors, { dispositif_limitation_injection: phrase })
  assert.ok(!/Dispositif limitation/.test(message))

  // Un refus dont la phrase ne nomme pas le champ reçoit le libellé de l'écran.
  const sans = { response: { status: 409, data: { source_limite: 'Une limite sans sa source ne peut pas être enregistrée.' } } }
  assert.equal(getApiError(sans).message, 'La source de la limite : Une limite sans sa source ne peut pas être enregistrée.')
  const defaut = { response: { status: 400, data: { dispositif_limitation_injection: ['Ce champ est requis.'] } } }
  assert.equal(getApiError(defaut).message, 'Le dispositif qui limite l’injection : Ce champ est requis.')

  // Les cinq champs texte ont leur libellé d'écran.
  const attendus = {
    source_limite: 'La source de la limite',
    source_cos_phi: 'La source du cos φ',
    plafond_injection_justification: 'La justification du plafond',
    plafond_soutirage_justification: 'La justification du soutirage',
    dispositif_limitation_injection: 'Le dispositif qui limite l’injection',
  }
  for (const [cle, libelle] of Object.entries(attendus)) {
    const m = getApiError({ response: { status: 400, data: { [cle]: ['Valeur refusée.'] } } }).message
    assert.equal(m, `${libelle} : Valeur refusée.`, cle)
  }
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
  assert.match(getApiError(err).message, /plus de temps que prévu/)
})

test('getApiError: écriture expirée (ECONNABORTED, post) — ACNC52', () => {
  const ecriture = { code: 'ECONNABORTED', config: { method: 'post' } }
  assert.equal(getApiError(ecriture).message,
    "La réponse n'est pas arrivée : l'action a peut-être abouti. Vérifiez avant de recommencer.")
  for (const method of ['put', 'PATCH', 'delete']) {
    assert.match(getApiError({ code: 'ECONNABORTED', config: { method } }).message, /peut-être abouti/)
  }
  const lecture = { code: 'ECONNABORTED', config: { method: 'get' } }
  assert.equal(getApiError(lecture).message, 'Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant.')
})

// T4-U1-011 / T4-U2-018 / T4-U3-014 — les listes (leads, devis…) rangent `err.message` d'axios quand le serveur n'a
// pas répondu, puis l'écran le relit comme `response.data` : le texte technique anglais ne doit JAMAIS passer.
test('getApiError: message technique axios rangé comme donnée → phrase française', () => {
  const expire = getApiError({ response: { data: 'timeout of 20000ms exceeded' } }).message
  assert.equal(expire, 'Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant.')
  assert.match(getApiError({ response: { data: 'Network Error' } }).message, /[Cc]onnexion/)
  assert.doesNotMatch(getApiError({ response: { data: 'Request failed with status code 502' } }).message, /Request failed/)
  assert.doesNotMatch(getApiError({ message: 'timeout of 60000ms exceeded' }, 'Repli.').message, /timeout of/)
})

test('getApiError: Network Error', () => {
  // VX156 — le moment « erreur réseau » porte désormais la voix Taqinor
  // (honnête : elle dit de réessayer et ne promet aucun renvoi).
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

test('getApiError: les champs des clés, webhooks et exports planifiés sont nommés en français', () => {
  for (const [champ, libelle] of [['scopes', 'Droits'], ['events', 'Évènements'], ['target_url', 'Adresse'], ['dataset', 'Données']]) {
    assert.equal(getApiError({ response: { status: 400, data: { [champ]: ['Refusé.'] } } }).message, `${libelle} : Refusé.`)
  }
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

// ACAL2062 (D-ACAL-228) — CLASSE : un refus du calepinage ne montre jamais une clé technique dans l'alerte flottante.
// Avant : le préfixe était fabriqué depuis la clé (« Plages plafond injection[0] : », « Saisies.onduleur repris.prix : »).
test('getApiError: calepinage — aucun crochet, aucun point entre deux mots, aucun soulignement (clés de toutes formes)', () => {
  const refusServis = [
    { tension_nominale_v: ['Saisissez la tension du compteur, en volts.'] },
    { format_version: ['Ce fichier n’est pas une conception exportée par l’atelier.'] },
    { dni_w_m2: ['Le rayonnement direct normal manque dans le fichier.'] },
    { 'saisies.onduleur_repris.prix': ['Le prix de l’onduleur repris doit être un nombre positif.'] },
    { 'plages_plafond_injection[0]': ['Cette plage chevauche une autre plage.'] },
    { 'zones.0.obstacles.0.x': ['La position de l’obstacle sort du toit.'] },
    { non_field_errors: ['Le calepinage est verrouillé.'] },
    { detail: 'Vous n’avez pas le droit de modifier ce calepinage.' },
  ]
  for (const data of refusServis) {
    const erreur = { config: { url: '/calepinage/calepinages/7/projet/' }, response: { status: 400, data } }
    const texte = getApiError(erreur).message
    assert.ok(texte.trim(), JSON.stringify(data))
    assert.doesNotMatch(texte, /[[\]_]|\w\.\w/, `clé technique affichée : « ${texte} »`)
    // Sans libellé de métier connu : la phrase servie SEULE (« Tension nominale v : … » était une clé humanisée).
    assert.equal(texte, data.detail ?? Object.values(data)[0][0])
  }
})
