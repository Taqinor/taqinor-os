// VX203 — Contrat d'erreur UNIQUE : point d'extraction CANONIQUE pour les
// erreurs axios/DRF, promu hors de `lib/toast.js` (qui délègue désormais
// ici). Avant : 259 sites re-implémentaient chacun une version PARTIELLE de
// cette extraction (souvent juste `err?.response?.data?.detail`), ratant les
// formes `non_field_errors`/erreurs par champ/429/500 HTML/timeout — chacune
// avec son propre message générique divergent. `getApiError()` couvre TOUTES
// ces formes en un seul endroit ; les nouveaux appels doivent l'importer au
// lieu de ré-extraire `.response?.data?.detail` à la main.
//
// Code en anglais, textes utilisateur en français. Aucun import React ici :
// appelable depuis n'importe où (handlers, thunks, axios, formulaires).
//
// VX156 — le moment « erreur réseau » porte la voix Taqinor (honnête,
// rassurante) au lieu d'un message générique.
import { voice } from './voice.js'
// AERR52 — la seule carte de libellés de champ du dépôt (lecture seule).
import fieldLabels from '../features/crm/workspace/fieldLabels.js'

/**
 * getApiError(error, fallback?) → { message, fieldErrors? }
 *   message     : chaîne FR lisible, JAMAIS du JSON/HTML brut.
 *   fieldErrors : { [champ]: premier message } si le payload DRF porte des
 *                 erreurs PAR CHAMP (hors `detail`/`non_field_errors`) —
 *                 `undefined` sinon, pour que les formulaires puissent
 *                 mapper un message par champ sans re-parser la réponse.
 */
export function getApiError(error, fallback = 'Une erreur est survenue.') {
  // VX55 — timeout (axios ECONNABORTED) : distinct d'une annulation
  // volontaire (gérée séparément par l'appelant via AbortController).
  // ACNC52 — une ÉCRITURE expirée a peut-être abouti côté serveur : ne pas inviter à rejouer.
  if (estEcritureExpiree(error)) return { message: MESSAGE_ECRITURE_EXPIREE }
  if (error?.code === 'ECONNABORTED') {
    return { message: MESSAGE_DELAI_DEPASSE }
  }
  if (error?.message === 'Network Error') {
    return { message: voice.networkError }
  }
  // T4-U1-011 / T4-U2-018 / T4-U3-014 — un message TECHNIQUE d'axios (« timeout of 20000ms exceeded », « Network
  // Error », « Request failed with status code 502 ») rangé par un slice (`err.response?.data ?? err.message`) puis relu
  // comme donnée : jamais affiché tel quel. Corrigé ICI, une fois, pour toutes les listes.
  const technique = [error?.response?.data, error?.message].find((t) => typeof t === 'string' && MESSAGE_AXIOS.test(t))
  if (technique && (typeof error?.response?.data === 'string' || !error?.response)) {
    if (/^timeout of \d+ms exceeded$/.test(technique)) {
      return { message: MESSAGE_DELAI_DEPASSE }
    }
    if (technique === 'Network Error') return { message: voice.networkError }
    return { message: Number(technique.match(/\d+$/)?.[0]) >= 500
      ? 'Erreur serveur. Réessayez ou contactez le support si le problème persiste.' : fallback }
  }

  const status = error?.response?.status
  if (status === 429) {
    return { message: 'Trop de requêtes — patientez un instant avant de réessayer.' }
  }

  const data = error?.response?.data
  const contentType = error?.response?.headers?.['content-type'] ?? ''
  // 500 (ou autre) renvoyé en HTML brut (page d'erreur Django DEBUG, proxy,
  // gateway timeout) — ne JAMAIS l'afficher tel quel dans un toast.
  if (typeof data === 'string' && (contentType.includes('text/html') || /^\s*<!DOCTYPE/i.test(data))) {
    return {
      message: status >= 500
        ? 'Erreur serveur. Réessayez ou contactez le support si le problème persiste.'
        : fallback,
    }
  }
  if (typeof data === 'string' && data.trim()) {
    return { message: data }
  }

  if (data && typeof data === 'object') {
    if (typeof data.detail === 'string' && data.detail.trim()) {
      return { message: phraseDuRefus(data), fieldErrors: fieldErrorsFrom(data) }
    }
    if (Array.isArray(data.non_field_errors) && data.non_field_errors.length) {
      return { message: String(data.non_field_errors[0]), fieldErrors: fieldErrorsFrom(data) }
    }
    const fieldErrors = fieldErrorsFrom(data)
    if (fieldErrors) {
      // AERR52 — le message NOMME le champ (« Nom : Ce champ est requis »).
      const firstKey = Object.keys(fieldErrors)[0]
      return { message: messageDeChamp(firstKey, fieldErrors[firstKey], error?.config), fieldErrors }
    }
  }

  if (status >= 500) {
    return { message: 'Erreur serveur. Réessayez ou contactez le support si le problème persiste.' }
  }
  return { message: fallback }
}

// Le nom technique du champ que le serveur met parfois en tête (« date_pose_prevue : … »,
// avec `field`) ne se lit pas. UNE règle, pour toute phrase de refus de l'application.
export const sansNomDeChamp = (phrase, champ) => (
  typeof champ === 'string' && champ && phrase.startsWith(`${champ} : `) ? phrase.slice(champ.length + 3) : phrase)

function phraseDuRefus({ detail, field }) {
  const phrase = sansNomDeChamp(detail, field)
  return phrase === detail ? detail : phrase.charAt(0).toUpperCase() + phrase.slice(1)
}

// Libellés d'ÉCRAN des champs de texte libre du raccordement (mêmes mots que
// `electrique/Raccordement.helpers.js::CHAMPS` et que le refus serveur, qui commence par eux) :
// sans cette table la clé serait humanisée (« Dispositif limitation injection »).
const LIBELLES_ECRAN = {
  source_limite: 'La source de la limite',
  source_cos_phi: 'La source du cos φ',
  plafond_injection_justification: 'La justification du plafond',
  plafond_soutirage_justification: 'La justification du soutirage',
  dispositif_limitation_injection: 'Le dispositif qui limite l’injection',
  // ZB-1 — clé d'un référentiel (étape de chantier, checklist…) : « Clé », pas « Cle ».
  cle: 'Clé',
  // API et webhooks, exports planifiés.
  scopes: 'Droits',
  events: 'Évènements',
  target_url: 'Adresse',
  dataset: 'Données',
}

// Libellé de la carte, sinon la clé lisible (« date_echeance » → « Date echeance »).
function libelleChamp(cle) {
  if (Object.hasOwn(LIBELLES_ECRAN, cle)) return LIBELLES_ECRAN[cle]
  const connu = Object.hasOwn(fieldLabels, cle) ? fieldLabels[cle]?.label : null
  return connu || (cle.charAt(0).toUpperCase() + cle.slice(1)).replace(/_/g, ' ')
}

// ACAL2062 (D-ACAL-228) — une requête du calepinage (`/calepinage/…`) ne fabrique JAMAIS de préfixe depuis la clé
// (« Plages plafond injection[0] : ») : le libellé de métier que l'écran fournit par requête (`config.libelleDeChamp`,
// ex. `Raccordement.helpers.js::libelleDuRefus`), sinon la phrase servie seule. Hors calepinage : inchangé.
const URL_CALEPINAGE = /(^|\/)calepinage\//

// « Champ : message » — sauf quand le serveur a déjà écrit la phrase en nommant le champ
// comme l'écran (« Le dispositif qui limite l’injection doit être un texte… ») : on la rend telle quelle.
function messageDeChamp(cle, message, config) {
  if (URL_CALEPINAGE.test(String(config?.url ?? ''))) {
    const metier = typeof config.libelleDeChamp === 'function' ? config.libelleDeChamp(cle) : null
    return metier && !String(message).startsWith(metier) ? `${metier} : ${message}` : String(message)
  }
  const libelle = libelleChamp(cle)
  const nommeDeja = Object.hasOwn(LIBELLES_ECRAN, cle) && String(message).startsWith(libelle)
  return nommeDeja ? String(message) : `${libelle} : ${message}`
}

/** ACNC52 — texte UNIQUE d'une écriture (POST/PUT/PATCH/DELETE) dont la réponse a expiré. */
/** Les messages techniques anglais d'axios (jamais montrés à l'utilisateur). */
const MESSAGE_AXIOS = /^(timeout of \d+ms exceeded|Network Error|Request failed with status code \d+)$/

/** Délai dépassé en LECTURE : le serveur est lent, le réseau et la session sont bons. Texte unique. */
export const MESSAGE_DELAI_DEPASSE = 'Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant.'

export const MESSAGE_ECRITURE_EXPIREE =
  "La réponse n'est pas arrivée : l'action a peut-être abouti. Vérifiez avant de recommencer."

/** ACNC52 — vrai pour un délai dépassé (ECONNABORTED) sur un verbe d'écriture. */
export function estEcritureExpiree(error) {
  const verbe = (error?.config?.method || 'get').toLowerCase()
  return error?.code === 'ECONNABORTED' && !['get', 'head', 'options'].includes(verbe)
}

// AVIS342 — « Connexion perdue » est dit UNE fois par coupure (avant : un toast par requête échouée,
// en plus du bandeau « Hors ligne »). Toute réponse du serveur clôt la coupure : la suivante est redite.
let coupureSignalee = false

/** Vrai pour la première requête sans réponse d'une coupure, faux pour les suivantes. */
export function premiereErreurDeLaCoupure() {
  if (coupureSignalee) return false
  coupureSignalee = true
  return true
}

/** Le serveur a répondu (succès ou erreur HTTP) : la coupure est finie. */
export function finDeCoupure() { coupureSignalee = false }

// Construit `{champ: premier message}` depuis un payload DRF `{champ: [...]}`
// — ignore `detail`/`non_field_errors` (déjà traités comme message global).
function fieldErrorsFrom(data) {
  const out = {}
  let found = false
  for (const [key, v] of Object.entries(data)) {
    if (key === 'detail' || key === 'non_field_errors') continue
    if (Array.isArray(v) && v.length) { out[key] = String(v[0]); found = true }
    else if (typeof v === 'string' && v.trim()) { out[key] = v; found = true }
  }
  return found ? out : undefined
}

/** ACVI44 — le texte serveur d'un 409 nommé (refus d'état), sinon le repli de l'écran. */
export function refusConflit(error, repli) {
  const detail = error?.response?.status === 409 ? error.response.data?.detail : null
  return typeof detail === 'string' && detail ? detail : repli
}

/** Compat message-seul — utilisé par le contrat toast global (`lib/toast.js`). */
export function apiErrorMessage(error, fallback) {
  return getApiError(error, fallback).message
}

// ADEV112 — premier texte d'un `erreurs` servi : chaîne, liste (de chaînes ou de
// `{message}`) ou dictionnaire `{champ: [..]}` ; `null` sinon.
function premierMessage(v) {
  if (typeof v === 'string') return v.trim() || null
  const valeurs = Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])
  for (const x of valeurs) {
    const m = premierMessage(x && typeof x === 'object' && !Array.isArray(x) && 'message' in x ? x.message : x)
    if (m) return m
  }
  return null
}

/**
 * ADEV112 — le message d'une erreur dont le corps arrive en Blob (`responseType:
 * 'blob'`, ex. `/proposal`) ou sous `{erreurs: …}` : le Blob est relu (JSON), son
 * `detail` ou le premier message d'`erreurs` est rendu ; sinon le contrat habituel
 * d'`apiErrorMessage`. Ne lève jamais.
 */
export async function apiErrorMessageServi(error, fallback) {
  let data = error?.response?.data
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try { data = JSON.parse(await data.text()) } catch { data = null }
  }
  const erreurs = data && typeof data === 'object' && !data.detail ? premierMessage(data.erreurs) : null
  return erreurs || apiErrorMessage(
    { code: error?.code, message: error?.message, config: error?.config, response: { ...error?.response, data } }, fallback)
}
