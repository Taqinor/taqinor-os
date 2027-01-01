import { describe, it, expect, vi, beforeEach } from 'vitest'
import axios from 'axios'

/* NOUVEAU FICHIER DE TEST : `iaApi.js` n'a aucun test d'intercepteur (les autres
   tests de l'assistant mockent tout le client). Ici le VRAI client tourne sur un
   adaptateur axios simulé, pour prouver que chaque appel de l'assistant — succès
   ou échec — est noté dans le tampon de diagnostic (COP-F7), sans corps. */

vi.mock('../lib/tamponDiagnostic', () => ({ noterRequete: vi.fn() }))
vi.mock('../lib/journalProblemes', () => ({ signalerErreurRequete: vi.fn() }))
vi.mock('../lib/toast', () => ({ toastError: vi.fn(), errorMessageFrom: () => 'Une erreur est survenue.' }))

import { noterRequete } from '../lib/tamponDiagnostic'

async function chargerClient(adaptateur) {
  // `axios.create` hérite des défauts au moment de la création : l'adaptateur
  // simulé doit être posé AVANT l'import du client.
  axios.defaults.adapter = adaptateur
  vi.resetModules()
  return (await import('./iaApi')).default
}

beforeEach(() => { vi.clearAllMocks() })

describe('iaApi — tampon de diagnostic (COP-F7)', () => {
  it('un appel réussi est noté : méthode, route, statut, durée, request_id — jamais de corps', async () => {
    const iaApi = await chargerClient((config) => Promise.resolve({
      data: { answer: 'secret client' }, status: 200, statusText: 'OK',
      headers: { 'x-request-id': '0123456789abcdef0123456789abcdef' }, config,
    }))
    await iaApi.queryAgent('Quel est le téléphone de M. Benali ?', { ecran: '/crm' })
    expect(noterRequete).toHaveBeenCalledTimes(1)
    const note = noterRequete.mock.calls[0][0]
    expect(note).toMatchObject({
      methode: 'POST', url: '/api/fastapi/sql-agent/query', statut: 200,
      requestId: '0123456789abcdef0123456789abcdef',
    })
    expect(typeof note.dureeMs).toBe('number')
    expect(JSON.stringify(note)).not.toMatch(/Benali|secret client/)
  })

  it('un échec (5xx) est noté, et la panne de l\'assistant se voit', async () => {
    const iaApi = await chargerClient((config) => Promise.reject(new axios.AxiosError(
      'boom', 'ERR_BAD_RESPONSE', config, null,
      { status: 502, data: {}, headers: {}, config },
    )))
    await expect(iaApi.confirmAction('jeton')).rejects.toBeTruthy()
    expect(noterRequete).toHaveBeenCalledWith(expect.objectContaining({
      methode: 'POST', url: '/api/fastapi/sql-agent/confirm', statut: 502, code: 'ERR_BAD_RESPONSE',
    }))
  })

  it('une coupure réseau (aucune réponse) est notée avec le statut 0', async () => {
    const iaApi = await chargerClient((config) => Promise.reject(
      new axios.AxiosError('Network Error', 'ERR_NETWORK', config)))
    await expect(iaApi.getChatHistory()).rejects.toBeTruthy()
    expect(noterRequete).toHaveBeenCalledWith(expect.objectContaining({ statut: 0, code: 'ERR_NETWORK' }))
  })

  it('les lectures Django de l\'assistant (touche, file) sont notées aussi', async () => {
    const iaApi = await chargerClient((config) => Promise.resolve({ data: {}, status: 200, statusText: 'OK', headers: {}, config }))
    await iaApi.getToucheAssistant(412)
    await iaApi.getFileTouchesAssistant()
    expect(noterRequete.mock.calls.map((c) => c[0].url)).toEqual([
      '/api/django/crm/assistant/touches/412/', '/api/django/crm/assistant/a-relancer/',
    ])
  })

  it('l\'OCR (hors assistant) n\'est pas noté', async () => {
    const iaApi = await chargerClient((config) => Promise.resolve({ data: {}, status: 200, statusText: 'OK', headers: {}, config }))
    await iaApi.getOcrDocuments()
    expect(noterRequete).not.toHaveBeenCalled()
  })
})

/* ACAL2047 — même vrai client, côté ERP (`axios.js`) : une écriture dont la réponse expire ne toaste pas quand
   l'appel est marqué `silencieuxExpiration` (l'écran dit lui-même « trop tard mais créé »). On joue le refus dans
   l'intercepteur de réponse de l'instance. */
describe('axios — expiration d’une écriture (ACAL2047)', () => {
  const refuser = async (config) => {
    vi.resetModules()
    const api = (await import('./axios')).default
    const { toastError } = await import('../lib/toast')
    const gestionnaire = api.interceptors.response.handlers.find((h) => h && h.rejected)
    const issue = gestionnaire.rejected({ code: 'ECONNABORTED', config: { method: 'post', url: '/calepinage/x/', ...config } })
    return { issue, toastError }
  }

  it('sans option : le toast « écriture expirée » s’affiche', async () => {
    const { issue, toastError } = await refuser({})
    await expect(issue).rejects.toBeTruthy()
    expect(toastError).toHaveBeenCalledTimes(1)
  })

  it('silencieuxExpiration : aucun toast, l’erreur est rendue à l’écran', async () => {
    const { issue, toastError } = await refuser({ silencieuxExpiration: true })
    await expect(issue).rejects.toMatchObject({ code: 'ECONNABORTED' })
    expect(toastError).not.toHaveBeenCalled()
  })

  it('suppressErrorToast : aucun toast non plus', async () => {
    const { issue, toastError } = await refuser({ suppressErrorToast: true })
    await expect(issue).rejects.toBeTruthy()
    expect(toastError).not.toHaveBeenCalled()
  })
})

/* ACAL1351 — une LECTURE (GET) dont la réponse expire : sans option, le toast global « délai dépassé » s'affiche ;
   marquée `silencieuxExpiration`, l'écran dit lui-même l'attente et AUCUN toast ne s'y ajoute (rejet rendu intact). */
describe('axios — expiration d’une lecture GET (ACAL1351)', () => {
  const lire = async (config, panne = { code: 'ECONNABORTED' }) => {
    vi.resetModules()
    const api = (await import('./axios')).default
    const { toastError } = await import('../lib/toast')
    const gestionnaire = api.interceptors.response.handlers.find((h) => h && h.rejected)
    const issue = gestionnaire.rejected({ ...panne, config: { method: 'get', url: '/calepinage/calepinages/1/pret-a-envoyer/', ...config } })
    return { issue, toastError }
  }

  it('ACAL1351 — lecture GET sans option : le toast « délai dépassé » s’affiche', async () => {
    const { MESSAGE_DELAI_DEPASSE } = await import('../lib/apiError')
    const { issue, toastError } = await lire({})
    await expect(issue).rejects.toMatchObject({ code: 'ECONNABORTED' })
    expect(toastError).toHaveBeenCalledTimes(1)
    expect(toastError).toHaveBeenCalledWith(MESSAGE_DELAI_DEPASSE, expect.anything())
  })

  it.each([['délai dépassé', { code: 'ECONNABORTED' }], ['serveur en erreur', { response: { status: 500, data: {} } }]])(
    'L93 — écran montré au client, lecture ratée (%s) : aucun avis technique ; un geste raté se dit toujours', async (_cas, panne) => {
      window.history.replaceState({}, '', '/calepinage/751/client')
      try {
        const { issue, toastError } = await lire({}, panne)
        await expect(issue).rejects.toBeTruthy()
        expect(toastError).not.toHaveBeenCalled()
        const geste = await lire({ method: 'post' }, panne)
        await expect(geste.issue).rejects.toBeTruthy()
        expect(geste.toastError).toHaveBeenCalledTimes(1)
      } finally { window.history.replaceState({}, '', '/') }
    })

  it('ACAL1351 — lecture GET avec `silencieuxExpiration` : aucun toast, l’erreur est rendue telle quelle', async () => {
    const { issue, toastError } = await lire({ silencieuxExpiration: true })
    await expect(issue).rejects.toMatchObject({ code: 'ECONNABORTED' })
    expect(toastError).not.toHaveBeenCalled()
  })
})

/* ACAL1351 — les deux lectures lourdes du calepinage (`pretAEnvoyer`, `designContext`) partent avec l'option et un délai
   de 60 s : on joue le VRAI client sur un adaptateur simulé, qui fait expirer la lecture. Aucun toast ne doit paraître,
   alors que la même lecture sans l'option en fait paraître un (témoin). */
describe('calepinageApi — lectures lourdes qui expirent (ACAL1351)', () => {
  const expirer = async (appel) => {
    let vue = null
    axios.defaults.adapter = (config) => {
      vue = config
      return Promise.reject(new axios.AxiosError('timeout of 60000ms exceeded', 'ECONNABORTED', config))
    }
    vi.resetModules()
    const { default: calepinageApi } = await import('./calepinageApi')
    const { default: api } = await import('./axios')
    const { toastError } = await import('../lib/toast')
    await expect(appel(calepinageApi, api)).rejects.toMatchObject({ code: 'ECONNABORTED' })
    return { config: vue, toastError }
  }

  it.each([
    ['pretAEnvoyer', (c) => c.calepinages.pretAEnvoyer(1), 'pret-a-envoyer/'],
    ['designContext', (c) => c.calepinages.designContext(1, {}), 'design-context/'],
  ])('ACAL1351 — %s : délai de 60 s et aucun toast quand la lecture expire (le témoin sans option, lui, toaste)', async (_nom, appel, fin) => {
    const { config, toastError } = await expirer(appel)
    expect(config.url).toContain(fin)
    expect(config.timeout).toBe(60000)
    expect(toastError).not.toHaveBeenCalled()
    const temoin = await expirer((c, api) => api.get('/calepinage/calepinages/1/lecture-sans-option/'))
    expect(temoin.toastError).toHaveBeenCalledTimes(1)
  })
})

/* ACAL2075 — les lectures de l'ouverture d'Expert (`resultat/`, lecture partagée des onglets ; `modules-disponibles/`, avec
   `LECTURE_LENTE` comme `ComparerModules.jsx` la passe) : VRAI client sur un adaptateur qui fait expirer la lecture. Délai
   de 60 s, aucun toast « La connexion a expiré », et le journal des problèmes reçoit l'échec avec SA route. */
describe('calepinageApi — lectures de l’ouverture d’Expert qui expirent (ACAL2075)', () => {
  it.each([
    ['resultat', (c) => c.calepinages.resultat(1), '/calepinage/calepinages/1/resultat/'],
    ['modulesDisponibles', (c, lente) => c.calepinages.modulesDisponibles(1, lente), '/calepinage/calepinages/1/modules-disponibles/'],
  ])('ACAL2075 — %s : délai lent, aucun toast d’expiration, route nommée au journal', async (_nom, appel, route) => {
    let vue = null
    axios.defaults.adapter = (config) => {
      vue = config
      return Promise.reject(new axios.AxiosError('timeout of 60000ms exceeded', 'ECONNABORTED', config))
    }
    vi.resetModules()
    const { default: calepinageApi } = await import('./calepinageApi')
    const { LECTURE_LENTE } = await import('./calepinage/simulation')
    const { toastError } = await import('../lib/toast')
    const { signalerErreurRequete } = await import('../lib/journalProblemes')
    await expect(appel(calepinageApi, LECTURE_LENTE)).rejects.toMatchObject({ code: 'ECONNABORTED' })
    expect(vue.url).toMatch(new RegExp(`${route}$`))
    expect(vue.timeout).toBe(60000)
    expect(toastError).not.toHaveBeenCalled()
    expect(signalerErreurRequete).toHaveBeenCalledTimes(1)
    expect(signalerErreurRequete.mock.calls[0][0].config.url).toMatch(new RegExp(`${route}$`))
  })
})

/* ACAL767 — le DERNIER maillon, sur le VRAI client : la lecture automatique de la série horaire (`exportCsv` avec
   `{ suppressErrorToast: true }`, comme `TapisHoraire` la passe) refusée en 409 ou 400 ne lève AUCUN toast global ; la même
   lecture sans l'option (l'export demandé par un clic) garde le sien (témoin). */
describe('calepinageApi — série horaire refusée à la lecture automatique (ACAL767)', () => {
  const refuserSerie = async (status, options) => {
    axios.defaults.adapter = (config) => Promise.reject(new axios.AxiosError(
      'Request failed', 'ERR_BAD_REQUEST', config, null,
      { status, data: { detail: 'Simulation périmée.' }, headers: {}, config }))
    vi.resetModules()
    const { default: calepinageApi } = await import('./calepinageApi')
    const { toastError } = await import('../lib/toast')
    await expect(calepinageApi.calepinages.exportCsv(1, 'horaire', undefined, options))
      .rejects.toMatchObject({ response: { status } })
    return toastError
  }

  it.each([409, 400])('ACAL767 — refus %i de la lecture automatique : aucun toast ; sans l’option, le toast paraît', async (status) => {
    expect(await refuserSerie(status, { suppressErrorToast: true })).not.toHaveBeenCalled()
    expect(await refuserSerie(status, undefined)).toHaveBeenCalledTimes(1)
  })
})
