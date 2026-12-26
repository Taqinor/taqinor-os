import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import installationsApi from '../../../api/installationsApi'
import { fetchAllPages } from '../../../utils/fetchAllPages'

// Récupère TOUTES les pages (DRF pagine à 100), comme le slice CRM.
// VX54 — était un `while` SÉRIEL (un aller-retour réseau par page ; gèle les
// écrans TERRAIN plusieurs secondes à 250-500 ms de RTT) ; désormais
// parallèle borné.
export const fetchInstallations = createAsyncThunk(
  'installations/fetchAll',
  async (params, { rejectWithValue }) => {
    try {
      // ACHT1427 — `vue` SERVIE en tête de liste (« etat » pour le lecteur de
      // l'état) : gardée pour l'écran, qui ne lit jamais le rôle.
      let vue = null
      const all = await fetchAllPages(
        (page, { page_size: pageSize } = {}) => installationsApi.getInstallations({ ...(params ?? {}), page, page_size: pageSize })
          .then((r) => { if (r.data?.vue) vue = r.data.vue; return r.data }),
        { concurrency: 20 },
      )
      return { results: all, vue }
    } catch (err) {
      return rejectWithValue(err.response?.data ?? err.message)
    }
  },
)

export const updateInstallation = createAsyncThunk(
  'installations/update',
  // `config` (facultatif) : réglages de la requête, pour l'écran qui dit lui-même le refus.
  async ({ id, data, config }, { rejectWithValue }) => {
    try {
      // parametres-requete: (aucun — `config` est la config axios : toast coupé ; jamais des paramètres de requête)
      const res = await (config ? installationsApi.updateInstallation(id, data, config) : installationsApi.updateInstallation(id, data))
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data ?? err.message)
    }
  },
)

// Tour 5 (C5-6) — « Mes chantiers » puis « Tous » : seule la dernière lecture demandée compte.
const perimee = (state, action) => Boolean(state.demande) && action.meta?.requestId !== state.demande

const slice = createSlice({
  name: 'installations',
  initialState: { items: [], loading: false, error: null, vue: null, vueLue: false },
  reducers: {
    upsertInstallation(state, action) {
      const i = state.items.findIndex((x) => x.id === action.payload.id)
      if (i === -1) state.items.unshift(action.payload)
      else state.items[i] = action.payload
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchInstallations.pending, (state, action) => {
        state.loading = true
        state.error = null
        state.demande = action.meta?.requestId
      })
      .addCase(fetchInstallations.fulfilled, (state, action) => {
        if (perimee(state, action)) return
        state.loading = false
        state.items = action.payload?.results ?? action.payload ?? []
        state.vue = action.payload?.vue ?? null
        state.vueLue = true
      })
      .addCase(fetchInstallations.rejected, (state, action) => {
        if (perimee(state, action)) return
        state.loading = false
        state.error = action.payload
      })
      .addCase(updateInstallation.fulfilled, (state, action) => {
        const i = state.items.findIndex((x) => x.id === action.payload.id)
        if (i !== -1) state.items[i] = action.payload
      })
  },
})

export const { upsertInstallation } = slice.actions
export default slice.reducer
