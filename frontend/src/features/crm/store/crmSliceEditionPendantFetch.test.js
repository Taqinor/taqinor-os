import { describe, it, expect, vi, beforeEach } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'
import reducer, {
  fetchLeads, fetchClients, updateLead, createLead, leadsChunkReceived,
  leadPatchedFromServer, leadRelu, leadsRetires,
  archiveLead, restoreLead, deleteLead, leadStagePatched, relireLeads,
} from './crmSlice'
import crmApi from '../../../api/crmApi'
import { dedupeInFlight } from '../../../lib/thunkHelpers'
import { NEW_STAGE, CONTACTED_STAGE, COLD_STAGE, EMPTY_FILTERS, sortLeads } from '../stages'
import { filtrerLeads } from '../../../pages/crm/leads/vuesLeads'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

/* ALEA21 — `crmSlice` fusionne les pages de `fetchLeads` sans écraser un lead
   modifié localement APRÈS le départ du fetch. Réducteur RÉEL, séquence
   d'actions horodatées (les créateurs d'actions de RTK), on lit l'état produit.
   (Nommé .test.js : un .test.mjs n'est exécuté que par node:test, qui ne sait
   pas résoudre les imports sans extension du slice.) */

// LB7 / PERF-CRM — seul le transport réseau est simulé ; le thunk, la
// pagination parallèle (`fetchAllPages`) et le réducteur sont les VRAIS.
vi.mock('../../../api/crmApi', () => ({ default: { getLeads: vi.fn(), getLead: vi.fn(), archiverLead: vi.fn() } }))

const lead = (id, stage = NEW_STAGE) => ({ id, nom: `L${id}`, stage })

function etatInitial() {
  return reducer(undefined, { type: '@@init' })
}

describe('ALEA21 — édition pendant un fetch de liste', () => {
  it('un déplacement d’étape fait pendant le chargement reste affiché', () => {
    let st = etatInitial()
    // t0 : le fetch part (la liste locale a déjà X en NEW)
    st = reducer(st, fetchLeads.pending('fetch-1', {}))
    st = reducer(st, leadsChunkReceived({
      requestId: 'fetch-1', results: [lead(1), lead(2)], first: true,
    }))
    // t1 > t0 : updateLead de X (stage NEW -> CONTACTED) réussit
    st = reducer(st, updateLead.pending('upd-1', { id: 1, data: { stage: CONTACTED_STAGE } }))
    st = reducer(st, updateLead.fulfilled(lead(1, CONTACTED_STAGE), 'upd-1', { id: 1, data: {} }))
    expect(st.leads.find((l) => l.id === 1).stage).toBe(CONTACTED_STAGE)
    // la page suivante puis le fulfilled arrivent avec X encore en NEW
    st = reducer(st, leadsChunkReceived({
      requestId: 'fetch-1', results: [lead(3)], first: false,
    }))
    st = reducer(st, fetchLeads.fulfilled(
      { results: [lead(1), lead(2), lead(3)] }, 'fetch-1', {},
    ))
    expect(st.leads.find((l) => l.id === 1).stage).toBe(CONTACTED_STAGE)
    // les autres leads sont remplacés par la réponse
    expect(st.leads.map((l) => l.id).sort()).toEqual([1, 2, 3])
    expect(st.leads.find((l) => l.id === 2).stage).toBe(NEW_STAGE)
  })

  it('la première page elle-même (leadsChunkReceived) ne ramène pas X en NEW', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('fetch-2', {}))
    st = reducer(st, updateLead.pending('upd-2', { id: 1, data: {} }))
    st = reducer(st, updateLead.fulfilled(lead(1, CONTACTED_STAGE), 'upd-2', { id: 1, data: {} }))
    st = reducer(st, leadsChunkReceived({
      requestId: 'fetch-2', results: [lead(1), lead(2)], first: true,
    }))
    expect(st.leads.find((l) => l.id === 1).stage).toBe(CONTACTED_STAGE)
  })

  it('un lead créé pendant le fetch n’apparaît pas en double', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('fetch-3', {}))
    st = reducer(st, leadsChunkReceived({
      requestId: 'fetch-3', results: [lead(1)], first: true,
    }))
    st = reducer(st, createLead.fulfilled(lead(9), 'crea-1', {}))
    // le serveur renvoie 9 dans la liste finale : une seule occurrence
    st = reducer(st, fetchLeads.fulfilled(
      { results: [lead(1), lead(9)] }, 'fetch-3', {},
    ))
    expect(st.leads.filter((l) => l.id === 9)).toHaveLength(1)
    // et s’il n’y figure pas (fetch parti avant la création), il est conservé
    let st2 = etatInitial()
    st2 = reducer(st2, fetchLeads.pending('fetch-4', {}))
    st2 = reducer(st2, createLead.fulfilled(lead(9), 'crea-2', {}))
    st2 = reducer(st2, fetchLeads.fulfilled({ results: [lead(1)] }, 'fetch-4', {}))
    expect(st2.leads.map((l) => l.id).sort()).toEqual([1, 9])
  })

  it('après le fetch, une édition ultérieure suit le chemin habituel (plus d’overlay)', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('fetch-5', {}))
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(1)] }, 'fetch-5', {}))
    expect(st.fetchLeadsInFlight).toBe(false)
    st = reducer(st, updateLead.pending('upd-5', { id: 1, data: {} }))
    st = reducer(st, updateLead.fulfilled(lead(1, CONTACTED_STAGE), 'upd-5', { id: 1, data: {} }))
    expect(st.leads[0].stage).toBe(CONTACTED_STAGE)
    expect(st.leadsEditedDuringFetch).toEqual({})
  })

  it('un lead sorti de la liste pendant le chargement ne revient pas avec une page plus ancienne', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('fetch-6', {}))
    st = reducer(st, leadsChunkReceived({ requestId: 'fetch-6', results: [lead(1), lead(2)], first: true }))
    st = reducer(st, leadsRetires([2]))
    st = reducer(st, leadRelu({ ...lead(1), is_archived: true }))
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(1), lead(2), lead(3)] }, 'fetch-6', {}))
    expect(st.leads.map((l) => l.id)).toEqual([3])
  })

  it('le rejected d’un fetch annulé ne lève pas la protection du suivant', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('fetch-1', {}))
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(1)] }, 'fetch-0', {}))
    // « Archivés » basculé : fetch-2 part, fetch-1 est annulé (rejected suit le pending)
    st = reducer(st, fetchLeads.pending('fetch-2', {}))
    st = reducer(st, fetchLeads.rejected(null, 'fetch-1', {}, 'abort'))
    st = reducer(st, updateLead.pending('upd-9', { id: 1, data: {} }))
    st = reducer(st, updateLead.fulfilled(lead(1, CONTACTED_STAGE), 'upd-9', { id: 1, data: {} }))
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(1)] }, 'fetch-2', {}))
    expect(st.leads.find((l) => l.id === 1).stage).toBe(CONTACTED_STAGE)
  })
})

/* LB7 — garde d'obsolescence de `fetchLeads` (bug recon2-03 #10) : un
   `fulfilled` dont le requestId n'est plus celui du DERNIER fetch dispatché est
   ignoré (même motif que `leadUpdateSeq` pour `updateLead`). Réducteur réel,
   séquences d'actions dans l'ordre inverse de leur départ. */
describe('LB7 — fetchLeads : un résultat périmé n’écrase jamais le plus récent', () => {
  it('l’état initial n’a encore aucun fetch en référence', () => {
    expect(etatInitial().fetchLeadsRequestId).toBeNull()
  })

  it('chaque fetch dispatché devient la référence (le dernier départ gagne)', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('req-1', {}))
    expect(st.fetchLeadsRequestId).toBe('req-1')
    st = reducer(st, fetchLeads.pending('req-2', {}))
    expect(st.fetchLeadsRequestId).toBe('req-2')
  })

  it('un fulfilled OBSOLÈTE (réponse lente d’un fetch ancien) est ignoré', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('req-1', {}))
    st = reducer(st, fetchLeads.pending('req-2', {}))
    // Le fetch 2 (le plus récent) répond d’abord, puis le fetch 1, plus lent.
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(2)] }, 'req-2', {}))
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(1)] }, 'req-1', {}))
    expect(st.leads.map((l) => l.id)).toEqual([2])
  })

  it('le périmé arrivé EN PREMIER n’écrit rien non plus ; le courant s’applique ensuite', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('req-1', {}))
    st = reducer(st, fetchLeads.pending('req-2', {}))
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(1)] }, 'req-1', {}))
    expect(st.leads).toEqual([])
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(2)] }, 'req-2', {}))
    expect(st.leads.map((l) => l.id)).toEqual([2])
  })

  it('même garde que leadUpdateSeq : deux PATCH du même lead, réponses inversées', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('req-1', {}))
    st = reducer(st, fetchLeads.fulfilled({ results: [lead(1)] }, 'req-1', {}))
    st = reducer(st, updateLead.pending('upd-a', { id: 1, data: {} }))
    st = reducer(st, updateLead.pending('upd-b', { id: 1, data: {} }))
    st = reducer(st, updateLead.fulfilled(lead(1, CONTACTED_STAGE), 'upd-b', { id: 1, data: {} }))
    st = reducer(st, updateLead.fulfilled(lead(1, NEW_STAGE), 'upd-a', { id: 1, data: {} }))
    expect(st.leads[0].stage).toBe(CONTACTED_STAGE)
  })
})

/* PERF-CRM (mesuré à 930 leads en prod) — flux PROGRESSIF de `fetchLeads` : la
   1re page s'affiche dès son arrivée, pages de 200 (plafond serveur), 3 pages
   en parallèle au plus (2 vCPU de prod). Thunk RÉEL dans un store RÉEL. */
describe('PERF-CRM — fetchLeads : flux progressif, pages de 50 (K15), 3 en parallèle', () => {
  const nouveauStore = () => configureStore({ reducer: { crm: reducer } })
  const page = (n) => ({ data: { count: 16, results: [lead(n * 10 + 1), lead(n * 10 + 2)] } })
  const attendre = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

  beforeEach(() => { vi.clearAllMocks() })

  it('demande des pages de 50 (K15 : jamais 200, ~17 s par page sur un serveur chargé), 3 à la fois au plus, jusqu’à la dernière page', async () => {
    let enVol = 0
    let maxEnVol = 0
    crmApi.getLeads.mockImplementation(async (params) => {
      enVol += 1
      maxEnVol = Math.max(maxEnVol, enVol)
      await attendre(5)
      enVol -= 1
      return page(params.page)
    })
    const store = nouveauStore()
    await store.dispatch(fetchLeads({}))
    const appels = crmApi.getLeads.mock.calls.map(([params]) => params)
    expect(appels.every((p) => p.page_size === 50)).toBe(true)
    expect(appels.map((p) => p.page).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(maxEnVol).toBe(3)
    expect(store.getState().crm.leads).toHaveLength(16)
  })

  it('la 1re page est affichée (squelette levé) AVANT l’arrivée des suivantes', async () => {
    let liberer
    const suite = new Promise((resolve) => { liberer = resolve })
    crmApi.getLeads.mockImplementation(async (params) => {
      if (params.page === 1) return page(1)
      await suite
      return page(params.page)
    })
    const store = nouveauStore()
    const fin = store.dispatch(fetchLeads({}))
    await vi.waitFor(() => {
      expect(store.getState().crm.leads.map((l) => l.id)).toEqual([11, 12])
    })
    const enCours = store.getState().crm
    expect(enCours.leadsLoading).toBe(false)
    expect(enCours.fetchLeadsInFlight).toBe(true)
    liberer()
    await fin
    const ids = store.getState().crm.leads.map((l) => l.id)
    expect(ids).toHaveLength(16)
    expect(ids.slice(0, 2)).toEqual([11, 12])
    expect(store.getState().crm.fetchLeadsInFlight).toBe(false)
  })

  it('une page d’un fetch PÉRIMÉ (autre requestId) n’est pas affichée', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('req-1', {}))
    st = reducer(st, fetchLeads.pending('req-2', {}))
    st = reducer(st, leadsChunkReceived({ requestId: 'req-1', results: [lead(1)], first: true }))
    expect(st.leads).toEqual([])
    expect(st.leadsLoading).toBe(true)
    st = reducer(st, leadsChunkReceived({ requestId: 'req-2', results: [lead(2)], first: true }))
    expect(st.leads.map((l) => l.id)).toEqual([2])
    expect(st.leadsLoading).toBe(false)
  })

  it('1re page = remplace et lève le squelette ; suivantes = ajout DÉDUPLIQUÉ par id', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('req-1', {}))
    expect(st.leadsLoading).toBe(true)
    st = reducer(st, leadsChunkReceived({ requestId: 'req-1', results: [lead(1), lead(2)], first: true }))
    expect(st.leadsLoading).toBe(false)
    st = reducer(st, leadsChunkReceived({ requestId: 'req-1', results: [lead(2), lead(3)], first: false }))
    expect(st.leads.map((l) => l.id)).toEqual([1, 2, 3])
  })
})

describe('AERR100 — erreur des leads propre + autosauvegarde sans relecture', () => {
  it('fetchClients rejeté ne pose pas l’erreur des leads ; fetchLeads rejeté la pose', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('req-1', {}))
    st = reducer(st, leadsChunkReceived({ requestId: 'req-1', results: [lead(1)], first: true }))
    st = reducer(st, fetchClients.rejected(null, 'c-1', undefined, 'boom'))
    expect(st.leadsError).toBeNull()
    expect(st.leads).toHaveLength(1)
    st = reducer(st, fetchLeads.pending('req-2', {}))
    st = reducer(st, fetchLeads.rejected(null, 'req-2', {}, 'panne'))
    expect(st.leadsError).toBe('panne')
    expect(st.leads).toHaveLength(1)
  })

  it('leadPatchedFromServer change la seule ligne concernée', () => {
    let st = etatInitial()
    st = reducer(st, fetchLeads.pending('req-1', {}))
    st = reducer(st, leadsChunkReceived({ requestId: 'req-1', results: [lead(1), lead(2)], first: true }))
    st = reducer(st, leadPatchedFromServer({ ...lead(2, CONTACTED_STAGE), nom: 'Renommé' }))
    expect(st.leads.map((l) => l.nom)).toEqual(['L1', 'Renommé'])
  })
})

/* ERR-VX163-STRICTMODE — LeadsPage sous StrictMode : dispatch(fetchLeads) →
   abort() au démontage simulé → dispatch(fetchLeads). Le 2e montage recevait
   la promesse annulée du 1er : zéro GET, « Aucun lead ». Store, thunk et
   pagination RÉELS ; seul le transport est simulé (rejet si signal coupé,
   comme axios). */
describe('fetchLeads — double montage StrictMode', () => {
  beforeEach(() => { crmApi.getLeads.mockReset() })

  it('le 2e montage envoie sa requête et la liste se charge', async () => {
    crmApi.getLeads.mockImplementation((params, { signal } = {}) => (signal?.aborted
      ? Promise.reject(Object.assign(new Error('canceled'), { name: 'CanceledError', code: 'ERR_CANCELED' }))
      : Promise.resolve({ data: { count: 2, next: null, results: [lead(1), lead(2)] } })))
    const store = configureStore({ reducer: { crm: reducer } })

    const premier = store.dispatch(fetchLeads({}))
    premier.abort()
    const second = store.dispatch(fetchLeads({}))
    const [a1, a2] = await Promise.all([premier, second])

    expect(a1.meta.aborted).toBe(true)
    expect(a2.type).toBe(fetchLeads.fulfilled.type)
    expect(crmApi.getLeads).toHaveBeenCalled()
    expect(store.getState().crm.leads.map((l) => l.id).sort()).toEqual([1, 2])
  })
})

/* Même défaut, au niveau de l’outil partagé (`lib/thunkHelpers.js`) : une
   promesse dont le propriétaire est annulé ne se partage jamais. */
const annulation = () => Object.assign(new Error('canceled'), { name: 'CanceledError', code: 'ERR_CANCELED' })

// Transport simulé à la manière d'axios : rejette en `CanceledError` si le
// signal est déjà coupé à l'appel, ou dès qu'il l'est pendant le vol.
function transport(signal, valeur, { attente } = {}) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(annulation()); return }
    signal.addEventListener('abort', () => reject(annulation()))
    if (attente) attente.then(() => resolve(valeur))
    else resolve(valeur)
  })
}

describe('dedupeInFlight — promesse annulée', () => {
  it('StrictMode : 1er appel annulé AVANT son départ, le 2e relance sa propre requête', async () => {
    const c1 = new AbortController()
    const c2 = new AbortController()
    const run1 = vi.fn(() => transport(c1.signal, 'un'))
    const run2 = vi.fn(() => transport(c2.signal, 'deux'))

    const p1 = dedupeInFlight('k-strict', run1, c1.signal)
    c1.abort() // démontage simulé, synchrone
    const p2 = dedupeInFlight('k-strict', run2, c2.signal)

    await expect(p1).rejects.toMatchObject({ name: 'CanceledError' })
    await expect(p2).resolves.toBe('deux')
    expect(run2).toHaveBeenCalledTimes(1)
  })

  it('le propriétaire est annulé EN VOL : l’appelant vivant qui partageait relance', async () => {
    const c1 = new AbortController()
    const c2 = new AbortController()
    let lacher
    const attente = new Promise((r) => { lacher = r })
    const run1 = vi.fn(() => transport(c1.signal, 'un', { attente }))
    const run2 = vi.fn(() => transport(c2.signal, 'deux'))

    const p1 = dedupeInFlight('k-vol', run1, c1.signal)
    await Promise.resolve() // run1 est parti
    const p2 = dedupeInFlight('k-vol', run2, c2.signal)
    expect(run2).not.toHaveBeenCalled() // partage tant que le propriétaire vit
    c1.abort()
    lacher()

    await expect(p1).rejects.toMatchObject({ name: 'CanceledError' })
    await expect(p2).resolves.toBe('deux')
    expect(run2).toHaveBeenCalledTimes(1)
  })

  it('un appelant lui-même annulé ne relance rien', async () => {
    const c1 = new AbortController()
    const c2 = new AbortController()
    const run2 = vi.fn(() => transport(c2.signal, 'deux'))
    const p1 = dedupeInFlight('k-mort', () => transport(c1.signal, 'un'), c1.signal)
    c1.abort()
    c2.abort()
    const p2 = dedupeInFlight('k-mort', run2, c2.signal)
    await expect(p1).rejects.toMatchObject({ name: 'CanceledError' })
    await expect(p2).rejects.toMatchObject({ name: 'CanceledError' })
    expect(run2).toHaveBeenCalledTimes(1) // sa propre tentative, pas de boucle
  })

  it('deux appelants vivants partagent toujours UNE requête (contrat VX163 inchangé)', async () => {
    const c1 = new AbortController()
    const c2 = new AbortController()
    const run1 = vi.fn(() => transport(c1.signal, 'un'))
    const run2 = vi.fn(() => transport(c2.signal, 'deux'))
    const p1 = dedupeInFlight('k-partage', run1, c1.signal)
    const p2 = dedupeInFlight('k-partage', run2, c2.signal)
    await expect(p1).resolves.toBe('un')
    await expect(p2).resolves.toBe('un')
    expect(run2).not.toHaveBeenCalled()
    // entrée nettoyée : l'appel suivant relance un fetch frais
    await expect(dedupeInFlight('k-partage', run2, c2.signal)).resolves.toBe('deux')
  })
})

/* Gel de l’arrivée des pages : ordre, lead modifié ou créé pendant le
   chargement, échec d’une page. Thunk, pagination et réducteur RÉELS. */
describe('fetchLeads — arrivée des pages : comportement figé', () => {
  const nouveauStore = () => configureStore({ reducer: { crm: reducer } })
  // 16 leads annoncés, 2 par page : 8 pages, lots [2,3,4] [5,6,7] [8].
  const page = (n) => ({ data: { count: 16, results: [lead(n * 10 + 1), lead(n * 10 + 2)] } })
  const idsDesPages = (...nums) => nums.flatMap((n) => [n * 10 + 1, n * 10 + 2])
  const ids = (store) => store.getState().crm.leads.map((l) => l.id)
  const panne = (data) => Object.assign(new Error('HTTP 500'), { response: { status: 500, data } })
  const differe = () => {
    let liberer
    const promesse = new Promise((resolve) => { liberer = resolve })
    return { promesse, liberer }
  }

  beforeEach(() => { crmApi.getLeads.mockReset() })

  it('l’ordre final est celui des pages, même quand les réponses arrivent à l’envers', async () => {
    crmApi.getLeads.mockImplementation(async (params) => {
      // dans chaque lot, la page la plus haute répond la première
      await new Promise((resolve) => { setTimeout(resolve, (9 - params.page) * 3) })
      return page(params.page)
    })
    const store = nouveauStore()
    await store.dispatch(fetchLeads({ cas: 1 }))
    expect(ids(store)).toEqual(idsDesPages(1, 2, 3, 4, 5, 6, 7, 8))
  })

  it('un lead modifié pendant le chargement garde sa version locale quand sa page arrive ensuite', async () => {
    const suite = differe()
    const dernierLot = differe()
    crmApi.getLeads.mockImplementation(async (params) => {
      if (params.page === 8) await dernierLot.promesse
      else if (params.page !== 1) await suite.promesse
      return page(params.page)
    })
    const store = nouveauStore()
    const fin = store.dispatch(fetchLeads({ cas: 2 }))
    await vi.waitFor(() => { expect(ids(store)).toEqual(idsDesPages(1)) })
    // le lead 31 n’est pas encore arrivé ; sa version locale fera foi
    store.dispatch(leadPatchedFromServer(lead(31, CONTACTED_STAGE)))
    expect(ids(store)).toEqual(idsDesPages(1))
    suite.liberer()
    // la page 3 est arrivée par le flux, le chargement n’est pas fini
    await vi.waitFor(() => { expect(ids(store)).toEqual(idsDesPages(1, 2, 3, 4, 5, 6, 7)) })
    const lead31 = () => store.getState().crm.leads.find((l) => l.id === 31)
    expect(lead31().stage).toBe(CONTACTED_STAGE)
    dernierLot.liberer()
    await fin
    expect(ids(store)).toEqual(idsDesPages(1, 2, 3, 4, 5, 6, 7, 8))
    expect(lead31().stage).toBe(CONTACTED_STAGE)
  })

  it('un lead créé avant la 1re page reste en tête pendant et après le chargement', async () => {
    const premiere = differe()
    const suite = differe()
    crmApi.getLeads.mockImplementation(async (params) => {
      await (params.page === 1 ? premiere.promesse : suite.promesse)
      return page(params.page)
    })
    const store = nouveauStore()
    const fin = store.dispatch(fetchLeads({ cas: 3 }))
    store.dispatch(createLead.fulfilled(lead(999), 'crea', {}))
    premiere.liberer()
    await vi.waitFor(() => { expect(ids(store)).toEqual([999, ...idsDesPages(1)]) })
    suite.liberer()
    await fin
    expect(ids(store)).toEqual([999, ...idsDesPages(1, 2, 3, 4, 5, 6, 7, 8)])
  })

  // PREMIÈRE lecture (rien en mémoire) : la relecture est couverte plus bas.
  it('échec d’une page : la liste reste PARTIELLE (le lot entier de la page en échec manque) et l’erreur est posée', async () => {
    crmApi.getLeads.mockImplementation(async (params) => {
      if (params.page === 6) throw panne({ detail: 'panne page 6' })
      return page(params.page)
    })
    const store = nouveauStore()
    const action = await store.dispatch(fetchLeads({ cas: 4 }))
    expect(action.type).toBe(fetchLeads.rejected.type)
    const etat = store.getState().crm
    // pages 1 à 4 affichées ; 5 et 7, pourtant reçues, ne le sont pas ; 8 jamais demandée
    expect(ids(store)).toEqual(idsDesPages(1, 2, 3, 4))
    expect(crmApi.getLeads.mock.calls.map(([p]) => p.page)).not.toContain(8)
    expect(etat.leadsError).toEqual({ detail: 'panne page 6' })
    expect(etat.leadsLoading).toBe(false)
    expect(etat.fetchLeadsInFlight).toBe(false)
  })

  it('échec de la 1re page : la liste déjà chargée reste affichée, avec l’erreur', async () => {
    // Première réponse : l'exemple de contrat committé de la liste (une seule page), jamais une charge retapée.
    const premiere = reponseContrat('crm', 'lead_list')
    const dejaCharges = premiere.data.results.map((l) => l.id)
    expect(dejaCharges.length).toBeGreaterThan(0)
    crmApi.getLeads.mockResolvedValueOnce(premiere)
    const store = nouveauStore()
    await store.dispatch(fetchLeads({ cas: 5 }))
    expect(ids(store)).toEqual(dejaCharges)
    crmApi.getLeads.mockRejectedValueOnce(panne({ detail: 'panne page 1' }))
    await store.dispatch(fetchLeads({ cas: 6 }))
    const etat = store.getState().crm
    expect(ids(store)).toEqual(dejaCharges)
    expect(etat.leadsError).toEqual({ detail: 'panne page 1' })
    expect(etat.leadsLoading).toBe(false)
  })
})

/* Une relecture ne réduit jamais la liste à la première page. Thunk, pagination
   et réducteur RÉELS ; 120 leads inventés servis en 3 pages de 50, 50 et 20. */
describe('fetchLeads — relecture d’une liste déjà chargée', () => {
  const nouveauStore = () => configureStore({ reducer: { crm: reducer } })
  const suiteDe = (debut, fin) => Array.from({ length: fin - debut + 1 }, (_, i) => debut + i)
  const TOUS = suiteDe(1, 120)
  const ids = (store) => store.getState().crm.leads.map((l) => l.id)
  const servir = (liste) => async (params) => ({
    data: { count: liste.length, results: liste.slice((params.page - 1) * 50, params.page * 50) },
  })
  const charger = async (params = {}) => {
    crmApi.getLeads.mockImplementation(servir(TOUS.map((id) => lead(id))))
    const store = nouveauStore()
    await store.dispatch(fetchLeads(params))
    expect(ids(store)).toEqual(TOUS)
    return store
  }

  beforeEach(() => { crmApi.getLeads.mockReset() })

  it('120 leads restent 120 à l’arrivée de la page 1, puis 120 ; un lead ne part qu’à la fin', async () => {
    const store = await charger()
    // côté serveur : le lead 1 a disparu, le 121 est nouveau, le 2 a changé d'étape
    const nouvelle = [lead(121), lead(2, CONTACTED_STAGE), ...suiteDe(3, 120).map((id) => lead(id))]
    let liberer
    const suite = new Promise((resolve) => { liberer = resolve })
    crmApi.getLeads.mockImplementation(async (params) => {
      if (params.page !== 1) await suite
      return servir(nouvelle)(params)
    })
    const fin = store.dispatch(fetchLeads({}))
    await vi.waitFor(() => { expect(ids(store)).toContain(121) })
    // page 1 fusionnée : rien ne manque, le nouveau est en tête, le modifié à jour
    expect(ids(store)).toEqual([121, ...TOUS])
    expect(store.getState().crm.leads.find((l) => l.id === 2).stage).toBe(CONTACTED_STAGE)
    liberer()
    await fin
    expect(ids(store)).toEqual(nouvelle.map((l) => l.id))
    expect(ids(store)).toHaveLength(120)
  })

  it('page 3 en erreur 502 : la liste garde ses 120 leads et l’erreur est notée', async () => {
    const store = await charger({ cas: 502 })
    crmApi.getLeads.mockImplementation(async (params) => {
      if (params.page === 3) {
        throw Object.assign(new Error('HTTP 502'), { response: { status: 502, data: { detail: 'panne page 3' } } })
      }
      return servir(TOUS.map((id) => lead(id)))(params)
    })
    const action = await store.dispatch(fetchLeads({ cas: 502 }))
    expect(action.type).toBe(fetchLeads.rejected.type)
    expect(ids(store)).toEqual(TOUS)
    expect(store.getState().crm.leadsError).toEqual({ detail: 'panne page 3' })
  })

  it('un changement du filtre « archivés » repart d’une liste neuve, et le retour aussi', async () => {
    const store = await charger({ cas: 'filtre' })
    crmApi.getLeads.mockImplementation(servir([lead(201), lead(202)]))
    await store.dispatch(fetchLeads({ cas: 'filtre', archived: 'only' }))
    expect(ids(store)).toEqual([201, 202])
    // retour à la liste active : dès la page 1, aucun archivé ne reste
    let liberer
    const suite = new Promise((resolve) => { liberer = resolve })
    crmApi.getLeads.mockImplementation(async (params) => {
      if (params.page !== 1) await suite
      return servir(TOUS.map((id) => lead(id)))(params)
    })
    const fin = store.dispatch(fetchLeads({ cas: 'filtre' }))
    await vi.waitFor(() => { expect(ids(store)).toEqual(suiteDe(1, 50)) })
    liberer()
    await fin
    expect(ids(store)).toEqual(TOUS)
  })
})

/* La liste AFFICHÉE et la liste DEMANDÉE diffèrent tant que la première page
   n'est pas là : un lead touché entre les deux se juge pour chacune. */
describe('un geste pendant le passage d’une liste à l’autre (actifs, archivés, tous)', () => {
  const ACTIFS = {}
  const ARCHIVES = { archived: 'only' }
  const TOUS = { archived: 'all' }
  const actif = (id) => ({ ...lead(id), is_archived: false, date_creation: `2026-01-0${id}` })
  const archive = (id) => ({ ...actif(id), is_archived: true })
  const ids = (st) => st.leads.map((l) => l.id)
  const recevoir = (st, params, id, results) => reducer(st, fetchLeads.fulfilled({ results }, id, params))
  const passer = (de, affiches, vers) => {
    let st = recevoir(reducer(etatInitial(), fetchLeads.pending('f1', de)), de, 'f1', affiches)
    st = reducer(st, fetchLeads.pending('f2', vers))
    return st
  }

  it.each([
    ['actifs → archivés', ACTIFS, [actif(2), actif(1)], ARCHIVES, archive(1), [archive(3)], [3, 1]],
    ['archivés → actifs', ARCHIVES, [archive(2), archive(1)], ACTIFS, actif(1), [actif(3)], [3, 1]],
    ['actifs → tous', ACTIFS, [actif(2), actif(1)], TOUS, archive(1), [actif(2), actif(1)], [2, 1]],
    ['tous → actifs', TOUS, [actif(2), actif(1)], ACTIFS, archive(1), [actif(2), actif(1)], [2]],
  ])('%s : le lead relu suit la liste demandée', (_, de, affiches, vers, relu, servis, attendus) => {
    // la page servie peut dater d'avant le geste : le lead relu fait foi
    let st = reducer(passer(de, affiches, vers), leadRelu(relu))
    st = recevoir(st, vers, 'f2', servis)
    expect(ids(st)).toEqual(attendus)
    if (attendus.includes(1)) expect(st.leads.find((l) => l.id === 1).is_archived).toBe(relu.is_archived)
  })

  it('archiver ou restaurer une seule ligne : même règle', () => {
    let st = reducer(passer(ACTIFS, [actif(1)], ARCHIVES), archiveLead.fulfilled(archive(1), 'a', 1))
    expect(ids(recevoir(st, ARCHIVES, 'f2', []))).toEqual([1])
    st = reducer(passer(ARCHIVES, [archive(1)], ARCHIVES), restoreLead.fulfilled(actif(1), 'r', 1))
    expect(ids(recevoir(st, ARCHIVES, 'f2', [archive(1)]))).toEqual([])
  })

  it('un lead supprimé pendant le chargement ne revient pas', () => {
    let st = reducer(passer(ACTIFS, [actif(2), actif(1)], TOUS), deleteLead.fulfilled({ id: 1 }, 'd', 1))
    st = recevoir(st, TOUS, 'f2', [actif(2), actif(1)])
    expect(ids(st)).toEqual([2])
  })
})

/* Une réponse plus ancienne que le dernier changement connu ne s'applique pas. */
describe('relecture d’un lead dépassée par un changement plus récent', () => {
  const nouveauStore = () => {
    const store = configureStore({ reducer: { crm: reducer } })
    store.dispatch(fetchLeads.pending('f', {}))
    store.dispatch(fetchLeads.fulfilled({ results: [lead(1), lead(2)] }, 'f', {}))
    return store
  }
  const etape = (store) => store.getState().crm.leads.find((l) => l.id === 1)?.stage
  const lectures = () => {
    const reponses = []
    crmApi.getLead.mockImplementation(() => new Promise((resolve, reject) => {
      reponses.push({ rendre: (l) => resolve({ data: l }), refuser: (status) => reject({ response: { status } }) })
    }))
    return reponses
  }
  const ecriture = { id: 1, data: { stage: CONTACTED_STAGE } }
  const partie = (store, n) => vi.waitFor(() => { expect(crmApi.getLead).toHaveBeenCalledTimes(n) })

  beforeEach(() => { crmApi.getLead.mockReset() })

  it('un changement arrivé pendant la lecture : le lead est relu une fois de plus', async () => {
    const store = nouveauStore()
    const reponses = lectures()
    const fin = store.dispatch(relireLeads([1]))
    store.dispatch(updateLead.pending('u', ecriture))
    store.dispatch(updateLead.fulfilled(lead(1, CONTACTED_STAGE), 'u', ecriture))
    reponses[0].rendre(lead(1))
    await partie(store, 2)
    expect(etape(store)).toBe(CONTACTED_STAGE)
    reponses[1].rendre({ ...lead(1, CONTACTED_STAGE), nom: 'Relu' })
    await fin
    expect(store.getState().crm.leads[0]).toMatchObject({ nom: 'Relu', stage: CONTACTED_STAGE })
    expect(crmApi.getLead).toHaveBeenCalledTimes(2)
  })

  it('étape glissée, écriture en cours : aucune lecture avant sa fin, puis le lead est relu', async () => {
    const store = nouveauStore()
    const reponses = lectures()
    store.dispatch(leadStagePatched({ id: 1, stage: CONTACTED_STAGE }))
    store.dispatch(updateLead.pending('u', ecriture))
    await store.dispatch(relireLeads([1]))
    expect(crmApi.getLead).not.toHaveBeenCalled()
    expect(etape(store)).toBe(CONTACTED_STAGE)
    store.dispatch(updateLead.rejected(null, 'u', ecriture, 'refus'))
    const fin = store.dispatch(relireLeads([1]))
    reponses[0].rendre({ ...lead(1), nom: 'Relu' })
    await fin
    expect(store.getState().crm.leads[0]).toMatchObject({ nom: 'Relu', stage: NEW_STAGE })
  })

  it('deux relectures du même lead : la première, plus lente, est jetée', async () => {
    const store = nouveauStore()
    const reponses = lectures()
    const lente = store.dispatch(relireLeads([1]))
    const rapide = store.dispatch(relireLeads([1]))
    reponses[1].rendre(lead(1, CONTACTED_STAGE))
    await rapide
    reponses[0].rendre(lead(1))
    await lente
    expect(etape(store)).toBe(CONTACTED_STAGE)
    expect(crmApi.getLead).toHaveBeenCalledTimes(2)
  })

  it('écriture appliquée sans réponse, puis la même liste redemandée : une page partie avant ne sert pas', async () => {
    const store = configureStore({ reducer: { crm: reducer } })
    const pages = []
    crmApi.getLeads.mockImplementation(() => new Promise((resolve) => {
      pages.push((...results) => resolve({ data: { count: results.length, results } }))
    }))
    lectures()
    store.dispatch(fetchLeads({ cas: 'sans-reponse' }))
    await vi.waitFor(() => { expect(pages).toHaveLength(1) })
    // La fiche a écrit sans réponse : le lead est relu, puis la liste redemandée avant la fin de cette lecture.
    store.dispatch(relireLeads([1]))
    const fin = store.dispatch(fetchLeads({ cas: 'sans-reponse' }))
    await vi.waitFor(() => { expect(pages).toHaveLength(2) })
    pages[0](lead(1))
    pages[1](lead(1, CONTACTED_STAGE))
    await fin
    expect(etape(store)).toBe(CONTACTED_STAGE)
  })

  it('archiver pendant un chargement décale les pages : la liste est relue ensuite', async () => {
    const store = configureStore({ reducer: { crm: reducer } })
    const pages = []
    crmApi.getLeads.mockImplementation(() => new Promise((resolve) => {
      pages.push((...results) => resolve({ data: { count: results.length, results } }))
    }))
    crmApi.archiverLead.mockResolvedValue({ data: { ...lead(1), is_archived: true } })
    crmApi.getLead.mockResolvedValue({ data: { ...lead(1), is_archived: true } })
    const fin = store.dispatch(fetchLeads({ cas: 'archivage' }))
    await vi.waitFor(() => { expect(pages).toHaveLength(1) })
    store.dispatch(archiveLead(1))
    await vi.waitFor(() => { expect(crmApi.archiverLead).toHaveBeenCalledWith(1) })
    // Le lead 3 a glissé d'une page à l'autre entre deux lectures : cette réponse l'a manqué.
    pages[0](lead(1), lead(2))
    await fin
    await vi.waitFor(() => { expect(pages).toHaveLength(2) })
    pages[1](lead(2), lead(3))
    await vi.waitFor(() => { expect(store.getState().crm.leads.map((l) => l.id)).toEqual([2, 3]) })
  })

  it('introuvable : le lead sort de la liste', async () => {
    const store = nouveauStore()
    const reponses = lectures()
    const fin = store.dispatch(relireLeads([1]))
    reponses[0].refuser(404)
    await fin
    expect(store.getState().crm.leads.map((l) => l.id)).toEqual([2])
  })
})

describe('L5F-311 — la lecture complète sous « la plus urgente d’abord »', () => {
  const fiche = (id, cree, plus = {}) => ({ ...lead(id), date_creation: cree, ...plus })
  // L'ordre du serveur par défaut : ['-date_creation', 'id'] (ex æquo et microsecondes compris).
  const PAR_DEFAUT = [
    fiche(6, '2026-03-01T10:00:00.000500Z'),
    fiche(2, '2026-03-01T10:00:00Z'),
    fiche(5, '2026-03-01T10:00:00Z'),
    fiche(1, '2026-02-01T10:00:00Z', { relance_date: '2020-01-01' }),
    fiche(3, '2026-02-01T10:00:00Z', { relance_date: '2020-01-01' }),
    fiche(4, '2026-01-01T10:00:00Z', { stage: COLD_STAGE }),
  ]
  const EN_URGENCE = [3, 1, 5, 6, 2, 4].map((id) => PAR_DEFAUT.find((l) => l.id === id))
  const page = (liste, p) => ({ data: {
    results: liste.slice((p - 1) * 2, p * 2), count: 6, next: p < 3 ? 'suite' : null,
  } })
  const servir = (urgence = EN_URGENCE) => crmApi.getLeads.mockImplementation(
    async ({ page: p, ordering }) => page(ordering === 'urgence' ? urgence : PAR_DEFAUT, p))
  const ids = (liste) => liste.map((l) => l.id)
  const demandes = () => crmApi.getLeads.mock.calls.map(([p]) => [p.page, p.ordering ?? null])
  const lire = async (urgent) => {
    const store = configureStore({ reducer: { crm: reducer } })
    store.dispatch({ type: 'crm/leadsUrgenceDAbord', payload: urgent })
    await store.dispatch(fetchLeads())
    return store
  }
  const affichages = (leads) => [
    ids(sortLeads(leads, 'recent')), ids(sortLeads(leads, 'score')),
    ids(filtrerLeads(leads, { ...EMPTY_FILTERS, tri: 'urgence' }, {})),
  ]

  beforeEach(() => { crmApi.getLeads.mockReset() })

  it('mêmes fiches dans les deux ordres : même magasin, même affichage, même nombre d’appels', async () => {
    servir()
    const parDefaut = (await lire(false)).getState().crm.leads
    expect(demandes()).toEqual([[1, null], [2, null], [3, null]])
    crmApi.getLeads.mockClear()
    const urgent = (await lire(true)).getState().crm.leads
    expect(demandes()).toEqual([[1, 'urgence'], [2, 'urgence'], [3, 'urgence']])
    expect(ids(parDefaut)).toEqual([6, 2, 5, 1, 3, 4])
    expect(ids(urgent)).toEqual(ids(parDefaut))
    expect(affichages(urgent)).toEqual(affichages(parDefaut))
  })

  it('L5F-188 : « Par étape » lit les retards d’abord, même magasin à la fin', async () => {
    servir()
    const store = await lire('retard')
    expect(demandes()).toEqual([[1, 'retard'], [2, 'retard'], [3, 'retard']])
    expect(ids(store.getState().crm.leads)).toEqual([6, 2, 5, 1, 3, 4])
  })

  it('une fiche reçue deux fois (l’ordre a bougé pendant la lecture) : relue dans l’ordre par défaut', async () => {
    servir([3, 1, 1, 6, 2, 4].map((id) => PAR_DEFAUT.find((l) => l.id === id)))
    const store = await lire(true)
    expect(ids(store.getState().crm.leads)).toEqual([6, 2, 5, 1, 3, 4])
    expect(demandes().slice(3)).toEqual([[1, null], [2, null], [3, null]])
  })

  it('une page en échec : la liste partielle repasse dans l’ordre par défaut', async () => {
    crmApi.getLeads.mockImplementation(async ({ page: p }) => {
      if (p > 1) throw Object.assign(new Error('panne'), { response: { status: 500, data: {} } })
      return page(EN_URGENCE, p)
    })
    const store = await lire(true)
    expect(ids(store.getState().crm.leads)).toEqual([1, 3])
  })
})

describe('« Dernier contact » d’une ligne relue seule', () => {
  const relue = async (connu, champs) => {
    const { default: reducer, leadRelu } = await import('./crmSlice')
    const avant = { ...reducer(undefined, { type: '@@init' }), leads: [{ id: 1, dernier_contact_le: connu }], leadsParams: '{}' }
    return reducer(avant, leadRelu({ id: 1, stage: 'X', ...champs })).leads[0].dernier_contact_le
  }
  const ligne = (kind, created_at, outcome = '') => ({ kind, created_at, outcome })

  it('la réponse ne le porte pas : la valeur connue reste', async () => {
    expect(await relue(null, {})).toBeNull()
    expect(await relue('2026-12-01T10:00:00Z', {})).toBe('2026-12-01T10:00:00Z')
    expect(await relue(undefined, {})).toBeUndefined()
  })

  it('un contact réel vient d’être noté : « Jamais » ne reste pas écrit', async () => {
    const appel = ligne('appel', '2026-12-30T10:00:00Z', 'joint')
    expect(await relue(null, { chatter_recent: [ligne('note', '2026-12-31T10:00:00Z'), appel] })).toBe(appel.created_at)
  })

  it('ni une note ni un appel non joint ne comptent', async () => {
    expect(await relue(null, {
      chatter_recent: [ligne('note', '2026-12-31T10:00:00Z'), ligne('appel', '2026-12-30T10:00:00Z', 'non_joint')],
    })).toBeNull()
  })

  it('la réponse le porte : elle fait foi', async () => {
    expect(await relue('2026-12-01T10:00:00Z', { dernier_contact_le: null })).toBeNull()
  })
})
