import { createSlice, createAsyncThunk, createAction } from '@reduxjs/toolkit'
import crmApi from '../../../api/crmApi'
import { fetchAllPages } from '../../../utils/fetchAllPages'
import { createCancellableThunk, dedupeInFlight, isCancelledError } from '../../../lib/thunkHelpers'
import { pending, settleLoading, rejected } from '../../../lib/reducersChargement'
import { LEADS_PAGE_SIZE, avecOrdre, prendreAmorce } from './premiereLecture'
import { plusRecentContact } from '../contactReel'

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

// ALEA21, L5F-111/112 — LA RÈGLE des lignes de la liste des leads.
// La vérité d'une ligne vient d'une LECTURE du lead partie APRÈS la fin de
// l'écriture ; la réponse de l'écriture n'est qu'un affichage immédiat. Tout
// chemin d'écriture, réussi ou refusé, finit par `relireLeads` ci-dessous (les
// thunks le font seuls, les autres passent par `ecrireLeads` ou l'appellent).
// `leadsHorloge` numérote les départs, `leadsDeparts[id]` garde le dernier de
// chaque lead (lecture, début ou fin d'écriture) et `fetchLeadsDepart` celui de
// la liste : une lecture ne s'applique que si rien n'est parti depuis elle.
// `leadsARelire[id]` : écrit depuis sa dernière lecture partie.
function noterEcriture(state, ids, pas = 0) {
  state.leadsHorloge += 1
  state.leadsGestes = state.leadsHorloge
  for (const id of ids) {
    state.leadsDeparts[id] = state.leadsHorloge
    state.leadsARelire[id] = true
    if (pas) state.leadsEcritures[id] = Math.max(0, (state.leadsEcritures[id] ?? 0) + pas)
  }
}

// Même filtre « archivés » que la lecture serveur de ces paramètres.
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
// puis « Archivés »). `leadsEditedDuringFetch[id]` retient la version connue
// depuis le départ du chargement, `null` = hors de la liste demandée : ses
// pages peuvent dater d'avant.
function noterPourLeVol(state, id, lead) {
  if (!state.fetchLeadsInFlight) return
  state.leadsEditedDuringFetch[id] = lead && dansLaVue(state.fetchLeadsParams, lead) ? lead : null
}

// Ligne servie par une page : la version connue l'emporte ; à défaut, tant
// qu'une écriture ou une lecture du lead est en route, la ligne affichée reste.
function surLesLocaux(state, results) {
  const lignes = results.map((servi) => {
    const { id } = servi
    if (id in state.leadsEditedDuringFetch) return state.leadsEditedDuringFetch[id]
    if (!state.leadsEcritures[id] && !(state.leadsDeparts[id] > state.fetchLeadsDepart)) return servi
    const affiche = state.leads.find((l) => l.id === id)
    return affiche && dansLaVue(state.fetchLeadsParams, affiche) ? affiche : servi
  })
  return lignes.filter(Boolean)
}

function avecLesLocaux(state, results) {
  const complete = surLesLocaux(state, results)
  const presents = new Set(complete.map((l) => l.id))
  for (const lead of Object.values(state.leadsEditedDuringFetch)) {
    if (lead && !presents.has(lead.id)) inserer(complete, lead)
  }
  return complete
}

// AERR100 — une réponse d'écriture remplace SA ligne, sur place.
// `dernier_contact_le` n'est servi que par la liste : la ligne garde le sien,
// avancé au contact plus récent que porte le journal de la fiche relue.
function fusionnerLead(state, recu) {
  const idx = state.leads.findIndex(l => l.id === recu.id)
  const connu = state.leads[idx]?.dernier_contact_le
  const lead = recu.dernier_contact_le === undefined && connu !== undefined
    ? { ...recu, dernier_contact_le: plusRecentContact(recu.chatter_recent, connu) } : recu
  if (idx !== -1) state.leads[idx] = lead
  noterPourLeVol(state, lead.id, lead)
}

// Un lead créé entre dans la liste dès la réponse, sans attendre une lecture.
function ajouterCree(state, lead) {
  if (!state.leads.some((l) => l.id === lead.id)) state.leads.unshift(lead)
  state.leadsCrees = [...(state.leadsCrees ?? []).filter((id) => id !== lead.id), lead.id]
  noterPourLeVol(state, lead.id, lead)
}

function retirerLeads(state, ids) {
  state.leads = state.leads.filter((l) => !ids.includes(l.id))
  for (const id of ids) {
    noterPourLeVol(state, id, null)
    delete state.leadsNonRelus[id]
  }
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
export { LEADS_PAGE_SIZE }
export const leadsChunkReceived = createAction('crm/leadsChunkReceived')

// L5F-311 — l'ordre par défaut du serveur : `['-date_creation', 'id']`.
// L'instant se lit à la microseconde, comme en base (`Date` s'arrête à la ms).
const instantDe = (date) => {
  const fraction = /\.(\d+)/.exec(date ?? '')?.[1] ?? ''
  return (Date.parse(String(date).replace(/\.\d+/, '')) || 0) * 1000 + Number(fraction.padEnd(6, '0'))
}
const ordreParDefaut = (a, b) =>
  instantDe(b.date_creation) - instantDe(a.date_creation) || a.id - b.id

export const fetchLeads = createCancellableThunk('crm/fetchLeads', (params, thunkAPI) =>
  // Une lecture partie avant le dernier geste ne se partage pas : elle peut l'ignorer.
  // Une lecture d'urgence ne se partage pas non plus avec une lecture par défaut.
  dedupeInFlight(`crm/fetchLeads:${JSON.stringify(params ?? {})}:${thunkAPI.getState()?.crm?.leadsGestes ?? 0}:${thunkAPI.getState()?.crm?.fetchLeadsUrgence || ''}`,
    () => lireTout(params, thunkAPI),
  thunkAPI.signal).catch((err) => {
    if (isCancelledError(err)) throw err
    // L5F-107 — le code HTTP suit le rejet : l'écran écrit sa phrase avec, sans montrer le corps servi.
    // Corps vide : le message technique tient lieu d'erreur, une panne n'est jamais « aucune erreur ».
    return thunkAPI.rejectWithValue(err.response?.data || err.message, { status: err.response?.status ?? null })
  }),
)

// Le kanban doit voir TOUS les leads : on suit la pagination DRF jusqu'au bout
// au lieu de s'arrêter à la première page (VX54). VX55 — `signal` transmis à
// chaque page : `thunk.abort()` annule les requêtes en vol (démontage
// LeadsPage / changement de filtre serveur).
function lireLaListe(params, thunkAPI, onPage) {
  return fetchAllPages(
    // parametres-requete: archived, ordering, page, page_size
    (page) => ((page === 1 && prendreAmorce(params)) || crmApi.getLeads(
      { ...params, page, page_size: LEADS_PAGE_SIZE },
      { signal: thunkAPI.signal },
    )).then((r) => r.data),
    { concurrency: 3, onPage },
  )
}

// L5F-311 — sous « la plus urgente d'abord », la même lecture demande cet ordre :
// sa 1re page porte les retards. Elle rend la liste dans l'ordre par défaut, que
// les vues et les autres écrans supposent. Un lead reçu deux fois dit que l'ordre
// a bougé pendant la lecture (un autre a pu être sauté) : elle est alors refaite
// dans l'ordre par défaut, sans toucher à l'écran avant la fin.
async function lireTout(params, thunkAPI) {
  const urgence = thunkAPI.getState()?.crm?.fetchLeadsUrgence
  const liste = await lireLaListe(
    avecOrdre(params, urgence),
    thunkAPI,
    (results, { first }) => thunkAPI.dispatch(
      leadsChunkReceived({ requestId: thunkAPI.requestId, results, first }),
    ),
  )
  if (!urgence || !Array.isArray(liste)) return liste
  if (new Set(liste.map((l) => l.id)).size < liste.length) return lireLaListe(params, thunkAPI)
  return [...liste].sort(ordreParDefaut)
}

export const createLead = createAsyncThunk('crm/createLead', async (data, { rejectWithValue }) => {
  try {
    const res = await crmApi.createLead(data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// Le thunk d'écriture d'un lead, suivi de la relecture : réussi ou refusé.
// `deplace` : le geste change l'appartenance à la liste (voir `relireApres`).
const suiviDeLecture = (thunk, idDe, deplace = false) => Object.assign((arg) => (dispatch, getState) => {
  const croise = deplace && guetterLaListe(getState)
  const envoi = dispatch(thunk(arg))
  envoi.then((fin) => {
    const supprime = fin.type === 'crm/deleteLead/fulfilled'
    dispatch(relireApres(supprime ? [] : [idDe(arg)], croise))
  })
  return envoi
}, thunk)

export const updateLead = suiviDeLecture(createAsyncThunk('crm/updateLead', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = await crmApi.updateLead(id, data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
}), ({ id }) => id)

export const archiveLead = suiviDeLecture(createAsyncThunk('crm/archiveLead', async (id, { rejectWithValue }) => {
  try {
    const res = await crmApi.archiverLead(id)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
}), (id) => id, true)

export const restoreLead = suiviDeLecture(createAsyncThunk('crm/restoreLead', async (id, { rejectWithValue }) => {
  try {
    const res = await crmApi.restaurerLead(id)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
}), (id) => id, true)

export const deleteLead = suiviDeLecture(createAsyncThunk('crm/deleteLead', async (id, { rejectWithValue }) => {
  try {
    // VX96 — la suppression est désormais un SOFT-DELETE réversible : la
    // réponse porte `corbeille_id`, l'entrée de corbeille à restaurer si
    // l'utilisateur clique « Annuler » (fenêtre 30 min, TrashViewSet).
    const res = await crmApi.deleteLead(id)
    return { id, corbeille_id: res?.data?.corbeille_id ?? null }
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
}), (id) => id, true)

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
    // L5F-311 — l'ordre de lecture : `true` (tri « urgence »), 'retard' (« Par étape ») ou false ; `fetchLeadsUrgence` le
    // fige pour la lecture en cours (hors paramètres : il ne choisit pas les leads).
    leadsUrgenceDAbord: false,
    fetchLeadsUrgence: false,
    // ALEA21 — fetchLeads en vol + modifications/créations locales faites
    // pendant ce vol (réinitialisées à chaque `fetchLeads.pending`).
    fetchLeadsInFlight: false,
    leadsEditedDuringFetch: {},
    // La règle des lignes (voir `noterEcriture`) ; `leadsEcritures` : en vol, par lead.
    leadsHorloge: 0,
    leadsGestes: 0,
    leadsDeparts: {},
    leadsEcritures: {},
    leadsARelire: {},
    fetchLeadsDepart: 0,
    // Leads dont la dernière relecture a échoué (id → code HTTP) : liste « pas à jour ».
    leadsNonRelus: {},
    // Leads créés depuis l'ouverture, le dernier en queue : les vues les montent toujours.
    leadsCrees: [],
  },
  reducers: {
    setSelectedClient(state, action) { state.selectedClient = action.payload },
    leadsUrgenceDAbord(state, action) { state.leadsUrgenceDAbord = action.payload },
    clearError(state) { state.error = null },
    // AERR100 — une autosauvegarde réussie change SA seule ligne (aucun
    // GET /leads) : même fusion que updateLead.fulfilled.
    leadPatchedFromServer(state, action) {
      noterEcriture(state, [action.payload.id])
      if (!state.leadsEcritures[action.payload.id]) fusionnerLead(state, action.payload)
    },
    leadsEcrits(state, action) { noterEcriture(state, action.payload.ids, action.payload.pas) },
    listeARelire(state) { noterEcriture(state, []) },
    lectureDuLead(state, action) {
      state.leadsHorloge += 1
      state.leadsGestes = state.leadsHorloge  // elle peut suivre une écriture non déclarée (fiche)
      state.leadsDeparts[action.payload] = state.leadsHorloge
      delete state.leadsARelire[action.payload]
    },
    // Un lead relu seul entre dans la liste affichée, y change ou en sort.
    leadRelu(state, action) {
      const lead = action.payload
      delete state.leadsNonRelus[lead.id]
      if (!dansLaVue(state.leadsParams ?? state.fetchLeadsParams, lead)) {
        state.leads = state.leads.filter((l) => l.id !== lead.id)
      } else if (!state.leads.some((l) => l.id === lead.id)) inserer(state.leads, lead)
      fusionnerLead(state, lead)
    },
    leadCree(state, action) { ajouterCree(state, action.payload) },
    leadNonRelu(state, action) { state.leadsNonRelus[action.payload.id] = action.payload.status },
    leadsRetires(state, action) { retirerLeads(state, action.payload) },
    // Changement d'étape optimiste (drag-and-drop kanban) : l'UI bouge tout de
    // suite, le conteneur redéclenche cette action avec l'ancienne étape si le
    // PATCH échoue (retour-arrière).
    leadStagePatched(state, action) {
      const { id, stage } = action.payload
      noterEcriture(state, [id])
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
        state.fetchLeadsUrgence = state.leadsUrgenceDAbord
        state.fetchLeadsInFlight = true
        state.leadsEditedDuringFetch = {}
        state.leadsHorloge += 1
        state.fetchLeadsDepart = state.leadsHorloge
        state.leadsNonRelus = {}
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
            state.leads = avecLesLocaux(state, results)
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
        state.leads = avecLesLocaux(state, liste)
        state.leadsParams = state.fetchLeadsParams
        state.fetchLeadsInFlight = false
        state.leadsEditedDuringFetch = {}
      })
      .addCase(fetchLeads.rejected, (state, action) => {
        // ALEA62 — le rejected d'un fetch annulé suit le pending du suivant : même garde que fulfilled
        if (action.meta.requestId !== state.fetchLeadsRequestId) return
        state.leadsLoading = false
        state.fetchLeadsInFlight = false
        state.leadsError = action.payload
        state.leadsErrorStatus = action.meta.status ?? null
        // L5F-311 — une lecture d'urgence interrompue laisse une liste partielle.
        if (state.fetchLeadsUrgence) state.leads.sort(ordreParDefaut)
      })
      .addCase(createLead.fulfilled, (state, action) => {
        ajouterCree(state, action.payload)
      })
      .addCase(updateLead.pending, (state, action) => {
        state.leadUpdateSeq[action.meta.arg.id] = action.meta.requestId
        noterEcriture(state, [action.meta.arg.id], 1)
      })
      .addCase(updateLead.rejected, (state, action) => { noterEcriture(state, [action.meta.arg.id], -1) })
      .addCase(updateLead.fulfilled, (state, action) => {
        noterEcriture(state, [action.meta.arg.id], -1)
        if (isStaleResourceUpdate(state.leadUpdateSeq, action.payload.id, action.meta.requestId)) return
        fusionnerLead(state, action.payload)
      })
      .addCase(deleteLead.fulfilled, (state, action) => {
        // VX96 — payload = { id, corbeille_id } (soft-delete réversible).
        const id = action.payload?.id ?? action.payload
        noterEcriture(state, [id], -1)
        retirerLeads(state, [id])
      })
    for (const thunk of [archiveLead, restoreLead]) {
      builder.addCase(thunk.fulfilled, (state, action) => {
        noterEcriture(state, [action.payload.id], -1)
        fusionnerLead(state, action.payload)
      })
    }
    for (const thunk of [archiveLead, restoreLead, deleteLead]) {
      builder.addCase(thunk.pending, (state, action) => { noterEcriture(state, [action.meta.arg], 1) })
      builder.addCase(thunk.rejected, (state, action) => { noterEcriture(state, [action.meta.arg], -1) })
    }
  },
})

export const {
  setSelectedClient, clearError, leadStagePatched, leadPatchedFromServer,
  leadRelu, leadsRetires, leadsUrgenceDAbord,
} = crmSlice.actions
const { leadsEcrits, listeARelire, lectureDuLead, leadNonRelu, leadCree } = crmSlice.actions

// Au-delà, une lecture par lead dépasserait la limite de requêtes du serveur.
export const LEADS_RELUS_UN_A_UN = 25

// L5F-247 — la recherche du serveur, pendant que la liste arrive : les leads
// trouvés rejoignent la liste affichée, comme une page de plus. Une panne se
// tait : la lecture de la liste continue et finira par les apporter.
export const chercherLeadsServeur = (search, signal) => async (dispatch, getState) => {
  const requestId = getState().crm.fetchLeadsRequestId
  // parametres-requete: archived
  const params = JSON.parse(getState().crm.fetchLeadsParams ?? '{}')
  try {
    for (let page = 1, suite = true; suite; page += 1) {
      // parametres-requete: archived, search, page, page_size
      const { data } = await crmApi.getLeads(
        { ...params, search, page, page_size: LEADS_PAGE_SIZE }, { signal, suppressErrorToast: true })
      // Autre recherche, ou liste finie entre-temps : elle les porte déjà.
      if (signal.aborted || !getState().crm.fetchLeadsInFlight) return
      dispatch(leadsChunkReceived({ requestId, results: data.results, first: false }))
      suite = Boolean(data.next)
    }
  } catch (err) {
    return err // rendue à l'appelant, sans message : voir plus haut
  }
}

const relireLead = (id) => async (dispatch, getState) => {
  // La fin de l'écriture en vol le relira.
  if (getState().crm.leadsEcritures[id]) return
  dispatch(lectureDuLead(id))
  const depart = getState().crm.leadsDeparts[id]
  let suite
  try {
    const { data } = await crmApi.getLead(id, { suppressErrorToast: true })
    if (data?.id != null) suite = leadRelu(data)
  } catch (err) {
    const status = err?.response?.status ?? null
    suite = status === 404 ? leadsRetires([id]) : leadNonRelu({ id, status })
  }
  const { leadsDeparts, fetchLeadsDepart, leadsARelire, leadsEcritures } = getState().crm
  if (leadsDeparts[id] === depart && depart > fetchLeadsDepart) {
    if (suite) dispatch(suite)
  } else if (leadsARelire[id] && !leadsEcritures[id]) await dispatch(relireLead(id))
}

// LE point d'entrée à la fin d'une écriture : les leads touchés sont relus, 3 à
// la fois. Introuvable (404) = il sort ; autre échec = la ligne reste et la
// liste est dite « pas à jour ». Sans liste demandée (fiche seule), rien à relire.
export const relireLeads = (ids) => async (dispatch, getState) => {
  if (getState().crm?.fetchLeadsParams == null) return
  if (ids.length > LEADS_RELUS_UN_A_UN) {
    await dispatch(relireListe())
    return
  }
  const file = [...ids]
  const suivant = async () => {
    while (file.length) await dispatch(relireLead(file.shift()))
  }
  await Promise.all(Array.from({ length: Math.min(3, file.length) }, suivant))
}

// Un geste qui change aussi d'autres leads ou leurs devis (fusion, import,
// création, corbeille) relit la liste DEMANDÉE en dernier, pas celle du geste.
export const relireListe = () => async (dispatch, getState) => {
  const params = getState().crm?.fetchLeadsParams
  if (params == null) return
  dispatch(listeARelire())
  // Les paramètres relus sont ceux du dernier appel de la page (`archivedParam`).
  // parametres-requete: archived
  await dispatch(fetchLeads(JSON.parse(params)))
}

// Un lead sorti PENDANT le chargement décale les pages suivantes : un autre
// lead, que personne n'a touché, y manquerait. La liste est alors relue.
function guetterLaListe(getState) {
  const avant = getState().crm
  return () => {
    const { fetchLeadsInFlight, fetchLeadsDepart } = getState().crm ?? {}
    return avant?.fetchLeadsInFlight || fetchLeadsInFlight || fetchLeadsDepart !== avant?.fetchLeadsDepart
  }
}
const relireApres = (ids, croise) => (croise && croise() ? relireListe() : relireLeads(ids))

// Une écriture hors thunk (action de masse) : déclarée, puis relue, réussie ou
// refusée. `aRelire(reponse)` : les leads encore à lire (tous par défaut).
export const ecrireLeads = (ids, appel, { deplace = false, aRelire = () => ids } = {}) => async (dispatch, getState) => {
  const croise = deplace && guetterLaListe(getState)
  let suite = ids
  dispatch(leadsEcrits({ ids, pas: 1 }))
  try {
    const reponse = await appel()
    suite = aRelire(reponse)
    return reponse
  } finally {
    dispatch(leadsEcrits({ ids, pas: -1 }))
    dispatch(relireApres(suite, croise))
  }
}

// Une création hors thunk (saisie express) : le lead créé est lu seul. Il décale
// les pages d'une liste EN CHARGEMENT, qui est alors relue ; sans réponse aussi,
// car il a pu naître quand même. Un refus du serveur n'a rien créé.
export const creerLeadPuisRelire = (donnees) => async (dispatch, getState) => {
  const croise = guetterLaListe(getState)
  try {
    const reponse = await crmApi.createLead(donnees)
    dispatch(leadCree(reponse.data))
    dispatch(relireApres([reponse.data.id], croise))
    return reponse
  } catch (err) {
    if (!err?.response) dispatch(relireListe())
    throw err
  }
}

export default crmSlice.reducer
