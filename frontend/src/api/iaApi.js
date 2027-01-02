import axios from 'axios'

// Même origine que la page par défaut (chemins relatifs via nginx) —
// fonctionne depuis localhost ET depuis l'adresse privée Tailscale.
import { originFrom } from './origin'
// Ré-authentification gracieuse partagée avec le client principal (axios.js) :
// on émet l'événement « session expirée » plutôt que de recharger durement la
// page, ce qui préserve l'état des formulaires OCR/agent en cours.
import { emitSessionExpired, sessionEstActive } from '../providers/session-bridge'
import { signalerArret } from '../providers/session-bridge'
// VX161 — refresh 401 partagé avec axios.js (une seule promesse en vol,
// jamais un POST /token/refresh/ par requête en échec).
import {
  MESSAGE_PANNE_REFRESH, estPanneDeRefresh, refreshSession, reprendreApresPanne,
} from './refreshCoordinator'
// YJPB1 — journal des problèmes vécus (module pur, transport `fetch`).
import { signalerErreurRequete } from '../lib/journalProblemes'
// VX203 — même contrat d'erreur UNIQUE que `axios.js` : jusqu'ici cette
// instance ne toastait RIEN hors 401 (un 403 du catalogue d'actions
// agentiques ou un 500 FastAPI était INVISIBLE). `getApiError` couvre déjà
// toutes les formes DRF/FastAPI ; `suppressErrorToast` reste l'opt-out pour
// les dégradations volontaires (ex. `{available:false}` — le catalogue de
// transcription vocale gère déjà son cas localement).
import { getApiError } from '../lib/apiError'
import { toastError } from '../lib/toast'
// COP-F7 — tampon de diagnostic du navigateur : l'instance `api` d'axios.js le
// nourrit, MAIS les appels de l'assistant passent par CETTE instance-ci : une
// panne de l'assistant lui-même doit se voir dans le tampon (sans corps).
import { noterRequete } from '../lib/tamponDiagnostic'

const ORIGIN = originFrom(import.meta.env.VITE_IA_API_URL)

// ERR-JPB-IAAPI-SANS-JOURNAL — sans délai, un service IA muet gelait l'écran sans
// erreur. Délais égaux à nginx : `proxy_read_timeout` 120 s sur /api/fastapi/,
// 300 s sur /api/fastapi/sql-agent/ (une question à l'agent peut durer).
const DELAI_IA_MS = 120000
const DELAI_AGENT_SQL_MS = 300000

const iaApi_instance = axios.create({
  baseURL: ORIGIN,
  withCredentials: true, // envoie les cookies httpOnly automatiquement
  timeout: DELAI_IA_MS,
})

// ── Requete : prefixe /api/fastapi uniquement ─────────────────
// Plus d'injection manuelle du token — le cookie est envoye automatiquement
iaApi_instance.interceptors.request.use((config) => {
  if (config.url && !config.url.startsWith('/api/')) {
    config.url = '/api/fastapi' + config.url
  }
  return config
})

// ── Tampon de diagnostic : chaque appel de l'assistant, succès ou échec ───────
// Enregistré AVANT l'intercepteur de refresh (il voit donc chaque tentative,
// 401 compris). Jamais de corps, jamais de chaîne de requête ; ne lève jamais.
const APPEL_ASSISTANT = /\/sql-agent|\/agent\/|\/crm\/assistant\//
iaApi_instance.interceptors.request.use((config) => {
  config.metadata = { debut: Date.now() }
  return config
})

function noterAppelAssistant(config, reponse, erreur) {
  try {
    const url = String(config?.url || '').split('?')[0]
    // AIC91 — le sondage de progression (toutes les 1,5 s) ne chasse pas du
    // tampon (15 requêtes) les appels qui expliquent une panne.
    if (!APPEL_ASSISTANT.test(url) || url.includes('/sql-agent/progression/')) return
    const debut = config?.metadata?.debut ?? Date.now()
    noterRequete({
      methode: String(config?.method || 'get').toUpperCase(),
      url,
      statut: reponse?.status ?? 0,
      dureeMs: Date.now() - debut,
      requestId: reponse?.headers?.['x-request-id'] ?? '',
      code: erreur?.code ?? '',
    })
  } catch {
    // Le tampon est best-effort : il ne doit jamais casser un appel.
  }
}

iaApi_instance.interceptors.response.use(
  (response) => { noterAppelAssistant(response.config, response); return response },
  (error) => {
    noterAppelAssistant(error.config, error.response, error)
    return Promise.reject(error)
  },
)

// ── Reponse : refresh silencieux sur 401 ──────────────────────
iaApi_instance.interceptors.response.use(
  (response) => response,
  async (error) => {
    // `error.config` est absent sur les erreurs de configuration/setup : on le
    // garde optionnel pour ne jamais lever depuis l'intercepteur lui-même.
    const originalRequest = error.config || {}
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true
      // Course pré-auth → post-auth (cf. axios.js, e2e auth.setup du
      // 12/09/2026) : si une session est APPARUE pendant le refresh (login
      // abouti entre le 401 pré-auth et l'échec du refresh), on rejoue avec
      // les cookies frais au lieu d'expirer la session naissante.
      const sessionAvantRefresh = sessionEstActive()
      try {
        // VX161 — promesse de refresh PARTAGÉE (avec axios.js) : N 401
        // simultanés (mix des deux instances) n'émettent qu'UN SEUL POST refresh.
        await refreshSession(ORIGIN)
        return iaApi_instance(originalRequest)
      } catch (errRefresh) {
        // ERR-JPB-REFRESH-MUET-SESSION-EXPIREE — jumeau d'axios.js : une panne
        // du refresh n'expire jamais la session.
        if (estPanneDeRefresh(errRefresh) && sessionEstActive()) {
          signalerErreurRequete(errRefresh, { sessionEstActive })
          const silencieux = originalRequest.suppressErrorToast
          return reprendreApresPanne(ORIGIN, {
            rejouer: () => iaApi_instance(originalRequest),
            expirer: emitSessionExpired,
            signaler: (err) => {
              signalerErreurRequete(err, { sessionEstActive })
              if (!silencieux) toastError(MESSAGE_PANNE_REFRESH)
            },
          })
        }
        if (signalerArret(errRefresh)) return Promise.reject(error)
        // Sinon : un vrai refus, la session est réellement expirée.
      }
      if (!sessionAvantRefresh && sessionEstActive()) {
        return iaApi_instance(originalRequest)
      }
      // Ré-authentification gracieuse EN PLACE (pas de rechargement dur) —
      // identique au client principal : le SessionProvider affiche un modal de
      // reconnexion et les formulaires OCR/agent ouverts sont préservés.
      emitSessionExpired()
      return Promise.reject(error)
    }

    // ERR-JPB-IAAPI-SANS-JOURNAL — même journal qu'`axios.js`, au même endroit :
    // un 5xx ou une coupure sur ces flux ne laissait aucune trace, nulle part.
    signalerErreurRequete(error, { sessionEstActive })

    // VX203 — aligné sur le contrat (a) d'`axios.js` : toute erreur ≠401
    // surface un toast FR par défaut, sauf annulation ou opt-out explicite
    // (`suppressErrorToast` — préserve les dégradations volontaires du genre
    // `{available:false}` gérées localement par l'appelant).
    if (
      error.response?.status !== 401 &&
      !originalRequest.suppressErrorToast &&
      !axios.isCancel?.(error)
    ) {
      toastError(getApiError(error).message)
    }
    return Promise.reject(error)
  }
)

// COP2-W2 — capacités de l'assistant pour CE compte (`limite_question`, `images_acceptees`). L'adresse vit ICI,
// à UN seul endroit : la rapprocher du service si celui-ci la sert ailleurs.
export const URL_CAPACITES_ASSISTANT = '/sql-agent/capacites'

const iaApi = {
  // AIC9 — `contexte` {ecran, lead_id} facultatif (écran d'où part la question).
  // AIC91 — `progressionId` facultatif : identifiant aléatoire sondé par `getProgression`.
  // COP2-W2 — `images` facultatif : `[{media_type: 'image/jpeg', data: <base64 SANS préfixe data:>}]`,
  // déjà réduites par l'écran ; la clé est OMISE quand il n'y en a pas (corps identique à l'ancien).
  queryAgent: (question, contexte = null, progressionId = null, images = null) =>
    iaApi_instance.post('/sql-agent/query', {
      question, ...(contexte ? { contexte } : {}), ...(progressionId ? { progression_id: progressionId } : {}),
      ...(Array.isArray(images) && images.length ? { images } : {}),
    }, { timeout: DELAI_AGENT_SQL_MS }),

  // COP2-W2 — lecture seule, à l'ouverture de l'assistant ; l'appelant retombe sur les valeurs par défaut
  // (2000 caractères, pas d'image) si elle échoue.
  getCapacitesAssistant: () =>
    iaApi_instance.get(URL_CAPACITES_ASSISTANT, { suppressErrorToast: true }),

  // AIC91 — étapes du tour en cours `{etapes: [{libelle, t}], fini}`
  // (contrat assistant_reponse.json → `progression`), sondées toutes les 1,5 s.
  getProgression: (progressionId) =>
    iaApi_instance.get(`/sql-agent/progression/${progressionId}`, { suppressErrorToast: true }),

  // COP-F2/F3 — lectures Django de l'assistant (zéro appel au modèle) : une
  // touche prête (`assistant_touche.json`) et la file de suivi
  // (`assistant_a_relancer.json`). Chemins absolus : pas de préfixe fastapi.
  getToucheAssistant: (id, params = {}) =>
    iaApi_instance.get(`/api/django/crm/assistant/touches/${id}/`, { params, suppressErrorToast: true }),
  getFileTouchesAssistant: (params = {}) =>
    iaApi_instance.get('/api/django/crm/assistant/a-relancer/', { params, suppressErrorToast: true }),

  // AIC9 — trois questions suggérées pour l'écran (manifeste `capacites.yml`).
  getSuggestions: (ecran) =>
    iaApi_instance.get('/sql-agent/suggestions', { params: { ecran }, suppressErrorToast: true }),

  // AG3 — exécute une action SENSIBLE précédemment PROPOSÉE par l'agent, via le
  // jeton opaque (`confirm_token`) renvoyé dans la proposition. Miroir frontend
  // de POST /sql-agent/confirm (AG2). Le bouton « Confirmer » de la carte de
  // proposition l'appelle ; « Annuler » se contente d'écarter la carte.
  confirmAction: (token) =>
    iaApi_instance.post('/sql-agent/confirm', { token }, { timeout: DELAI_AGENT_SQL_MS }),

  // AG10/AG11 — transcrit un court clip vocal de l'assistant en texte via Groq
  // Whisper (POST /sql-agent/transcribe, multipart). Réponse : { text, language }
  // ou { available:false, detail } quand GROQ_API_KEY manque (dégradation
  // gracieuse, pas une erreur). Le micro de l'assistant (useVoiceChat) l'appelle.
  transcribeVoice: (blob) => {
    const formData = new FormData()
    const filename = (blob && blob.name) || 'audio.webm'
    formData.append('file', blob, filename)
    return iaApi_instance.post('/sql-agent/transcribe', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },

  // AG1 — catalogue des actions agentiques exécutables par l'utilisateur
  // courant (filtré par permission côté serveur). C'est un endpoint DJANGO
  // (apps/agent) : on passe le chemin absolu `/api/django/...` pour que
  // l'intercepteur NE préfixe PAS `/api/fastapi`. Métadonnées seules — aucune
  // exécution ici. Réponse : { count, actions: [{ key, label, description,
  // inputs, endpoint, method, required_permission, risk, confirm_summary }] }.
  getAgentActions: () =>
    iaApi_instance.get('/api/django/agent/actions/'),

  // YHARD2 — journal des actions IA confirmées (admin/Directeur) + annulation
  // d'une action réversible. Mêmes endpoints DJANGO absolus (apps/agent).
  getAgentActionLogs: () =>
    iaApi_instance.get('/api/django/agent/logs/'),
  undoAgentAction: (id) =>
    iaApi_instance.post(`/api/django/agent/logs/${id}/annuler/`),

  getSchema: () =>
    iaApi_instance.get('/sql-agent/schema'),
  getChatHistory: () =>
    iaApi_instance.get('/sql-agent/history'),

  clearChatHistory: () =>
    iaApi_instance.delete('/sql-agent/history'),

  processDocument: (file) => {
    const formData = new FormData()
    formData.append('file', file)
    return iaApi_instance.post('/ocr/process_document', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },

  processStockDocument: ({ file, docType = '' }) => {
    const formData = new FormData()
    formData.append('file', file)
    if (docType) formData.append('doc_type', docType)
    return iaApi_instance.post('/ocr/process_stock_document', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },

  saveOcrDocument: (data) =>
    iaApi_instance.post('/ocr/save_document', data),

  getOcrDocuments: (limit = 50, offset = 0) =>
    iaApi_instance.get(`/ocr/documents?limit=${limit}&offset=${offset}`),

  deleteOcrDocument: (id) =>
    iaApi_instance.delete(`/ocr/documents/${id}`),

  // AIC8 — le commercial note SA réponse (contrat assistant_evenement.json,
  // clé `ecriture_commercial`) : note −1/0/1 + commentaire ≤ 200 car. Endpoint
  // DJANGO absolu (apps/agent) ; seuls `note` et `commentaire` sont envoyés.
  noterEvenement: (id, note, commentaire = null) =>
    iaApi_instance.patch(`/api/django/agent/evenements/${id}/note/`, { note, commentaire }),

  // AIC12 — mesure de l'assistant (contrat assistant_stats.json), admin seul :
  // chiffres CALCULÉS côté serveur (coût estimé compris), jamais ici.
  statsAssistant: (semaines = 4) =>
    iaApi_instance.get('/api/django/agent/evenements/stats/', { params: { semaines } }),
}

export default iaApi
