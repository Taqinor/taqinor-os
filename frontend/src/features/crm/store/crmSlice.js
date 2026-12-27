import { createSlice, createAsyncThunk, createAction } from '@reduxjs/toolkit'
import crmApi from '../../../api/crmApi'
import { fetchAllPages } from '../../../utils/fetchAllPages'
import { createCancellableThunk, dedupeInFlight, isCancelledError } from '../../../lib/thunkHelpers'
import { pending, settleLoading, rejected } from '../../../lib/reducersChargement'

// VX164 — garde anti-course PAR RESSOURCE sur les `update*.fulfilled` :
// deux PATCH rapides du MÊME enregistrement, résolus dans l'ordre INVERSE
// (le second dispatché répond avant le premier), ne doivent plus faire
// régresser l'écran vers le payload le plus ANCIEN. `seqMap[id]` retient le
// `requestId` (RTK) de la DERNIÈRE requête DISPATCHÉE pour cet id ; un
// `.fulfilled` dont le `requestId` ne correspond plus (une requête plus
// récente pour ce même id a déjà été lancée) est un no-op silencieux — le
// payload le plus récemment DEMANDÉ gagne toujours, quel que soit l'ordre de
// résolution réseau.
function isStaleResourceUpdate(seqMap, id, requestId) {
  return seqMap[id] != null && seqMap[id] !== requestId
}

// ALEA21 — un lead MODIFIÉ localement (updateLead réussi) PENDANT un fetchLeads
// en vol ne doit pas être écrasé par la page du fetch partie avant la
// modification (étape déplacée pendant le chargement = revenue en arrière).
// `leadsEditedDuringFetch[id]` retient la dernière version locale (écrite par
// updateLead.fulfilled non périmé, donc cohérente avec `leadUpdateSeq`) ;
// `leadsCreatedDuringFetch` les ids créés, restaurés ou archivés pendant le
// chargement (toujours avec leur version dans `leadsEditedDuringFetch`) ;
// `leadsRemovedDuringFetch` les ids sortis de la liste pendant ce même vol.
function surLesLocaux(state, results) {
  const edites = state.leadsEditedDuringFetch
  const partis = new Set(state.leadsRemovedDuringFetch)
  return results.filter((l) => !partis.has(l.id)).map((l) => edites[l.id] ?? l)
}

// L5F-111/112 — même filtre « archivés » que la lecture serveur de ces paramètres.
function dansLaVue(params, lead) {
  const vue = JSON.parse(params ?? '{}').archived
  return vue === 'all' || (vue === 'only') === Boolean(lead.is_archived)
}

// À sa place dans la liste : les plus récents d'abord, sans date en tête.
function inserer(liste, lead) {
  const i = liste.findIndex((l) => (l.date_creation ?? '') <= (lead.date_creation ?? ''))
  liste.splice(i === -1 ? liste.length : i, 0, lead)
}

// La liste AFFICHÉE et la liste EN CHARGEMENT peuvent différer (« Actifs »
// puis « Archivés ») : ce que le vol en cours doit retenir se juge selon SES
// paramètres. `ajouter` : sa réponse peut dater d'avant le geste et ignorer ce
// lead, on l'y remet.
function noterPourLeVol(state, lead, ajouter) {
  if (!state.fetchLeadsInFlight) return
  if (!dansLaVue(state.fetchLeadsParams, lead)) {
    oublierDansLeVol(state, [lead.id])
    return
  }
  state.leadsRemovedDuringFetch = state.leadsRemovedDuringFetch.filter((id) => id !== lead.id)
  state.leadsEditedDuringFetch[lead.id] = lead
  if (ajouter && !state.leadsCreatedDuringFetch.includes(lead.id)) state.leadsCreatedDuringFetch.push(lead.id)
}

function oublierDansLeVol(state, ids) {
  for (const id of ids) delete state.leadsEditedDuringFetch[id]
  state.leadsCreatedDuringFetch = state.leadsCreatedDuringFetch.filter((id) => !ids.includes(id))
  state.leadsRemovedDuringFetch.push(...ids)
}

// AERR100 — une réponse d'écriture remplace SA ligne, sur place.
function fusionnerLead(state, lead, ajouter = false) {
  const idx = state.leads.findIndex(l => l.id === lead.id)
  if (idx !== -1) state.leads[idx] = lead
  noterPourLeVol(state, lead, ajouter)
}

function retirerLeads(state, ids) {
  state.leads = state.leads.filter((l) => !ids.includes(l.id))
  if (state.fetchLeadsInFlight) oublierDansLeVol(state, ids)
}

// Tout changement local d'un lead compte : une lecture partie avant lui est dépassée.
function compterChangement(state, ids) {
  for (const id of ids) state.leadsChangements[id] = (state.leadsChangements[id] ?? 0) + 1
}

function etapeEnEcriture(state, arg, pas) {
  if (arg?.data?.stage == null) return
  state.leadsEtapesEnEcriture[arg.id] = Math.max(0, (state.leadsEtapesEnEcriture[arg.id] ?? 0) + pas)
}

// Une lecture plus ancienne que la version connue ne s'applique pas ; pendant
// l'écriture d'une étape, l'étape affichée reste (la carte ne revient pas).
function relireLigne(state, lead) {
  const connu = state.leads.find((l) => l.id === lead?.id) ?? state.leadsEditedDuringFetch[lead?.id]
  if (!connu) placerLead(state, lead)
  else if (!(Date.parse(lead.date_modification) < Date.parse(connu.date_modification))) {
    placerLead(state, state.leadsEtapesEnEcriture[lead.id] ? { ...lead, stage: connu.stage } : lead)
  }
}

// Un lead relu seul entre dans la liste affichée, y change ou en sort.
function placerLead(state, lead) {
  if (lead?.id == null) return
  const connu = state.leads.some((l) => l.id === lead.id)
  if (!dansLaVue(state.leadsParams ?? state.fetchLeadsParams, lead)) {
    state.leads = state.leads.filter((l) => l.id !== lead.id)
  } else if (!connu) inserer(state.leads, lead)
  fusionnerLead(state, lead, true)
}

function avecLesCreesLocaux(state, liste) {
  const presents = new Set(liste.map((l) => l.id))
  const complete = [...liste]
  for (const id of state.leadsCreatedDuringFetch) {
    if (!presents.has(id)) inserer(complete, state.leadsEditedDuringFetch[id])
  }
  return complete
}

// L5F-105 — relecture de la MÊME liste : la page fusionne dans ce qui est
// affiché (mise à jour sur place, nouveaux en tête pour la 1re page, en queue
// pour les suivantes). Un lead absent ne part qu'au `fulfilled` (lecture
// complète) : une page qui échoue laisse la liste entière (L5F-106).
function fusionnerPage(state, results, first) {
  const position = new Map(state.leads.map((l, i) => [l.id, i]))
  const nouveaux = []
  for (const lead of results) {
    const i = position.get(lead.id)
    if (i === undefined) nouveaux.push(lead)
    else state.leads[i] = lead
  }
  if (first) state.leads.unshift(...nouveaux)
  else state.leads.push(...nouveaux)
}

// VX54 — la page 1 DRF (PAGE_SIZE=100) ne renvoyait que les 100 premiers
// clients : FAUX dès 101 clients. Toutes les pages sont désormais lues, en
// parallèle borné.
// VX55 — `signal` natif de createAsyncThunk : câblé jusqu'à l'appel axios pour
// que `thunk.abort()` (cleanup d'effet au démontage) annule réellement les
// pages en vol, au lieu de laisser une réponse tardive écraser l'état d'un
// AUTRE écran après navigation.
export const fetchClients = createAsyncThunk('crm/fetchClients', async (_, { rejectWithValue, signal }) => {
  try {
    const results = await fetchAllPages((page, { page_size: pageSize } = {}) => crmApi.getClients({ page, page_size: pageSize }, { signal }).then((r) => r.data), { concurrency: 20 })
    return { results }
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const createClient = createAsyncThunk('crm/createClient', async (data, { rejectWithValue }) => {
  try {
    const res = await crmApi.createClient(data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const updateClient = createAsyncThunk('crm/updateClient', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = await crmApi.updateClient(id, data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const deleteClient = createAsyncThunk('crm/deleteClient', async (id, { rejectWithValue }) => {
  try {
    await crmApi.deleteClient(id)
    return id
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// VX163 — enrobé par `createCancellableThunk` (annulation propre →
// `meta.aborted === true`) + dé-duplication en vol PAR JEU DE PARAMÈTRES (deux
// montages simultanés avec les MÊMES filtres partagent la même pagination ;
// des filtres différents restent des requêtes distinctes).
// PERF-CRM (2026-09-01, mesuré à 930 leads en prod) — flux PROGRESSIF :
// chaque page dispatche `leadsChunkReceived` dès son arrivée, la PREMIÈRE
// page s'affiche donc tout de suite (« à la Odoo ») au lieu d'attendre la
// totalité. `page_size=200` (le plafond serveur StandardPagination) ramène
// 19 requêtes de 50 à 5 requêtes de 200, et `concurrency: 3` cesse d'assommer
// les 2 vCPU de prod avec ~19 sérialisations simultanées (l'ancien réglage
// `concurrency: 20` datait d'un pipeline à ~100 leads).
// K15 (T4-U1-030, T4-U3-014, mesuré 24/11/2026) — une page de 200 leads coûte ~17 s de sérialisation sur un serveur
// chargé (686 leads : squelette 45 s, délai de 20 s dépassé 5 fois sur 6) ; la pile de revue sert 50 leads en 2,5 s
// contre 5,4 s pour 64 leads à 200. Pages de 50 : la première ligne arrive vite et AUCUNE page n'approche le délai.
export const LEADS_PAGE_SIZE = 50
export const leadsChunkReceived = createAction('crm/leadsChunkReceived')

export const fetchLeads = createCancellableThunk('crm/fetchLeads', (params, thunkAPI) =>
  dedupeInFlight(`crm/fetchLeads:${JSON.stringify(params ?? {})}`, () =>
    // Le kanban doit voir TOUS les leads : on suit la pagination DRF
    // jusqu'au bout au lieu de s'arrêter à la première page (VX54).
    // VX55 — `signal` transmis à chaque page : `thunk.abort()` annule les
    // requêtes en vol (démontage LeadsPage / changement de filtre serveur).
    fetchAllPages(
      (page) => crmApi.getLeads(
        { ...(params ?? {}), page, page_size: LEADS_PAGE_SIZE },
        { signal: thunkAPI.signal },
      ).then((r) => r.data),
      {
        concurrency: 3,
        onPage: (results, { first }) => thunkAPI.dispatch(
          leadsChunkReceived({
            requestId: thunkAPI.requestId, results, first,
          }),
        ),
      },
    ),
  thunkAPI.signal).catch((err) => {
    if (isCancelledError(err)) throw err
    // L5F-107 — le code HTTP suit le rejet : l'écran écrit sa phrase avec, sans montrer le corps servi.
    // Corps vide : le message technique tient lieu d'erreur, une panne n'est jamais « aucune erreur ».
    return thunkAPI.rejectWithValue(err.response?.data || err.message, { status: err.response?.status ?? null })
  }),
)

export const createLead = createAsyncThunk('crm/createLead', async (data, { rejectWithValue }) => {
  try {
    const res = await crmApi.createLead(data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const updateLead = createAsyncThunk('crm/updateLead', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = await crmApi.updateLead(id, data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const archiveLead = createAsyncThunk('crm/archiveLead', async (id, { rejectWithValue }) => {
  try {
    const res = await crmApi.archiverLead(id)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const restoreLead = createAsyncThunk('crm/restoreLead', async (id, { rejectWithValue }) => {
  try {
    const res = await crmApi.restaurerLead(id)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const deleteLead = createAsyncThunk('crm/deleteLead', async (id, { rejectWithValue }) => {
  try {
    // VX96 — la suppression est désormais un SOFT-DELETE réversible : la
    // réponse porte `corbeille_id`, l'entrée de corbeille à restaurer si
    // l'utilisateur clique « Annuler » (fenêtre 30 min, TrashViewSet).
    const res = await crmApi.deleteLead(id)
    return { id, corbeille_id: res?.data?.corbeille_id ?? null }
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

const crmSlice = createSlice({
  name: 'crm',
  initialState: {
    clients: [],
    leads: [],
    leadsLoading: false,
    loading: false,
    // VX165 — compteur de sondages EN VOL partagés sur `state.loading`
    // (`loading` reste dérivé de ce compteur — rétrocompatible avec les
    // sélecteurs existants) : le premier résolu n'éteint plus le spinner
    // pendant qu'une requête sœur charge encore.
    pendingCount: 0,
    error: null,
    // AERR100 — erreur PROPRE à fetchLeads (fetchClients garde `error`) : un
    // rejet tardif d'un autre écran ne démonte plus la liste des leads.
    leadsError: null,
    leadsErrorStatus: null,
    selectedClient: null,
    // VX164 — requestId (RTK) de la DERNIÈRE update dispatchée, par id — deux
    // maps séparées (clients/leads sont des tables distinctes, leurs ids
    // peuvent coïncider numériquement sans rapport entre eux).
    clientUpdateSeq: {},
    leadUpdateSeq: {},
    // LB7 — requestId (RTK) du DERNIER `fetchLeads` dispatché (bug recon2-03
    // #10, même motif que `leadUpdateSeq` ci-dessus) : un `fulfilled` dont le
    // requestId ne correspond plus (un fetch plus récent a déjà été
    // dispatché) est ignoré — fin du flicker de retour où un refetch lent
    // remplaçait `state.leads` au complet avec un snapshot périmé.
    fetchLeadsRequestId: null,
    // L5F-105 — paramètres serveur (« archivés ») du fetch en cours, et ceux
    // de la liste actuellement en mémoire : différents = liste neuve.
    fetchLeadsParams: null,
    leadsParams: null,
    // ALEA21 — fetchLeads en vol + modifications/créations locales faites
    // pendant ce vol (réinitialisées à chaque `fetchLeads.pending`).
    fetchLeadsInFlight: false,
    leadsEditedDuringFetch: {},
    leadsCreatedDuringFetch: [],
    leadsRemovedDuringFetch: [],
    // Par lead : nombre de changements locaux, et d'étapes en cours d'écriture.
    leadsChangements: {},
    leadsEtapesEnEcriture: {},
  },
  reducers: {
    setSelectedClient(state, action) { state.selectedClient = action.payload },
    clearError(state) { state.error = null },
    // AERR100 — une autosauvegarde réussie change SA seule ligne (aucun
    // GET /leads) : même fusion que updateLead.fulfilled.
    leadPatchedFromServer(state, action) {
      compterChangement(state, [action.payload.id])
      fusionnerLead(state, action.payload)
    },
    leadRelu(state, action) { relireLigne(state, action.payload) },
    leadsTouches(state, action) { compterChangement(state, action.payload) },
    leadsRetires(state, action) {
      compterChangement(state, action.payload)
      retirerLeads(state, action.payload)
    },
    // Fusion : les fiches absorbées sont archivées par le serveur, sans relecture.
    leadsAbsorbes(state, action) {
      compterChangement(state, action.payload)
      for (const id of action.payload) {
        const connu = state.leads.find((l) => l.id === id) ?? state.leadsEditedDuringFetch[id]
        if (connu) placerLead(state, { ...connu, is_archived: true })
        else if (!dansLaVue(state.fetchLeadsParams, { is_archived: true })) retirerLeads(state, [id])
      }
    },
    // Changement d'étape optimiste (drag-and-drop kanban) : l'UI bouge tout de
    // suite, le conteneur redéclenche cette action avec l'ancienne étape si le
    // PATCH échoue (retour-arrière).
    leadStagePatched(state, action) {
      const { id, stage } = action.payload
      compterChangement(state, [id])
      for (const lead of [state.leads.find(l => l.id === id), state.leadsEditedDuringFetch[id]]) {
        if (lead) lead.stage = stage
      }
    },
  },
  extraReducers: (builder) => {
    // VX165 — compteur `pendingCount` partagé : voir lib/reducersChargement.js.

    builder
      .addCase(fetchClients.pending, pending)
      .addCase(fetchClients.fulfilled, (state, action) => {
        settleLoading(state)
        state.clients = action.payload.results ?? action.payload
      })
      .addCase(fetchClients.rejected, rejected)
      .addCase(createClient.fulfilled, (state, action) => { state.clients.push(action.payload) })
      .addCase(updateClient.pending, (state, action) => {
        state.clientUpdateSeq[action.meta.arg.id] = action.meta.requestId
      })
      .addCase(updateClient.fulfilled, (state, action) => {
        if (isStaleResourceUpdate(state.clientUpdateSeq, action.payload.id, action.meta.requestId)) return
        const idx = state.clients.findIndex(c => c.id === action.payload.id)
        if (idx !== -1) state.clients[idx] = action.payload
      })
      .addCase(deleteClient.fulfilled, (state, action) => {
        state.clients = state.clients.filter(c => c.id !== action.payload)
      })
      .addCase(fetchLeads.pending, (state, action) => {
        state.leadsLoading = true
        state.leadsError = null
        state.leadsErrorStatus = null
        state.fetchLeadsRequestId = action.meta.requestId
        state.fetchLeadsParams = JSON.stringify(action.meta.arg ?? {})
        state.fetchLeadsInFlight = true
        state.leadsEditedDuringFetch = {}
        state.leadsCreatedDuringFetch = []
        state.leadsRemovedDuringFetch = []
      })
      // PERF-CRM — une page arrive (flux progressif) et la 1re lève le
      // squelette. 1re page d'une liste NEUVE (autres paramètres serveur) : elle
      // remplace. Sinon la page fusionne (dédup par id). Même garde
      // anti-obsolescence LB7 que le fulfilled ; le fulfilled final repose
      // ensuite le tableau COMPLET dans l'ordre des pages.
      .addCase(leadsChunkReceived, (state, action) => {
        const { requestId, results, first } = action.payload ?? {}
        if (requestId !== state.fetchLeadsRequestId) return
        if (!Array.isArray(results)) return
        if (first) {
          state.leadsLoading = false
          if (state.leadsParams !== state.fetchLeadsParams) {
            state.leadsParams = state.fetchLeadsParams
            state.leads = avecLesCreesLocaux(state, surLesLocaux(state, results))
            return
          }
        }
        fusionnerPage(state, surLesLocaux(state, results), first)
      })
      .addCase(fetchLeads.fulfilled, (state, action) => {
        state.leadsLoading = false
        // LB7 — bug #10 : ignore un fulfilled OBSOLÈTE (un fetchLeads plus
        // récent a déjà été dispatché — même motif que isStaleResourceUpdate
        // ci-dessus, appliqué au fetch de liste plutôt qu'à une update).
        if (action.meta.requestId !== state.fetchLeadsRequestId) return
        const liste = action.payload.results ?? action.payload
        state.leads = avecLesCreesLocaux(state, surLesLocaux(state, liste))
        state.leadsParams = state.fetchLeadsParams
        state.fetchLeadsInFlight = false
        state.leadsEditedDuringFetch = {}
        state.leadsCreatedDuringFetch = []
        state.leadsRemovedDuringFetch = []
      })
      .addCase(fetchLeads.rejected, (state, action) => {
        // ALEA62 — le rejected d'un fetch annulé suit le pending du suivant : même garde que fulfilled
        if (action.meta.requestId !== state.fetchLeadsRequestId) return
        state.leadsLoading = false
        state.fetchLeadsInFlight = false
        state.leadsError = action.payload
        state.leadsErrorStatus = action.meta.status ?? null
      })
      .addCase(createLead.fulfilled, (state, action) => {
        state.leads.unshift(action.payload)
        noterPourLeVol(state, action.payload, true)
      })
      .addCase(updateLead.pending, (state, action) => {
        state.leadUpdateSeq[action.meta.arg.id] = action.meta.requestId
        etapeEnEcriture(state, action.meta.arg, 1)
      })
      .addCase(updateLead.rejected, (state, action) => { etapeEnEcriture(state, action.meta.arg, -1) })
      .addCase(updateLead.fulfilled, (state, action) => {
        etapeEnEcriture(state, action.meta.arg, -1)
        if (isStaleResourceUpdate(state.leadUpdateSeq, action.payload.id, action.meta.requestId)) return
        compterChangement(state, [action.payload.id])
        fusionnerLead(state, action.payload)
      })
      .addCase(archiveLead.fulfilled, (state, action) => {
        compterChangement(state, [action.payload.id])
        fusionnerLead(state, action.payload, true)
      })
      .addCase(restoreLead.fulfilled, (state, action) => {
        compterChangement(state, [action.payload.id])
        fusionnerLead(state, action.payload, true)
      })
      .addCase(deleteLead.fulfilled, (state, action) => {
        // VX96 — payload = { id, corbeille_id } (soft-delete réversible).
        const id = action.payload?.id ?? action.payload
        compterChangement(state, [id])
        retirerLeads(state, [id])
      })
  },
})

export const {
  setSelectedClient, clearError, leadStagePatched, leadPatchedFromServer,
  leadRelu, leadsTouches, leadsRetires, leadsAbsorbes,
} = crmSlice.actions

// L5F-111/112 — après un geste, seuls les leads touchés sont relus (3 à la
// fois). Introuvable (404) = il sort de la liste. Rend `false` si une lecture
// a échoué autrement : à l'écran de relire alors la liste. Un lead changé
// PENDANT sa lecture est relu une fois de plus : la réponse est dépassée.
export const relireLeads = (ids) => async (dispatch, getState) => {
  const file = [...ids]
  const changements = (id) => getState().crm.leadsChangements[id]
  let complet = true
  const relireUn = async (id) => {
    const avant = changements(id)
    let suite
    try {
      suite = leadRelu((await crmApi.getLead(id, { suppressErrorToast: true })).data)
    } catch (err) {
      if (err?.response?.status !== 404) { complet = false; return }
      suite = leadsRetires([id])
    }
    if (changements(id) === avant) dispatch(suite)
    else file.push(id)
  }
  const suivant = async () => {
    while (file.length) await relireUn(file.shift())
  }
  dispatch(leadsTouches(ids))
  await Promise.all(Array.from({ length: Math.min(3, file.length) }, suivant))
  return complet
}

// La liste DEMANDÉE en dernier, pas celle du geste : on a pu changer de filtre.
export const relireListe = () => (dispatch, getState) => dispatch(
  fetchLeads(JSON.parse(getState().crm.fetchLeadsParams ?? '{}')))

export default crmSlice.reducer
