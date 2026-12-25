import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import savApi from '../../../api/savApi'
import { fetchAllPages } from '../../../utils/fetchAllPages'

// On récupère TOUS les tickets (toutes pages, ?ouvert=tous) puis on filtre
// côté client — comme les slices CRM/chantiers.
// VX54 — était un `while` SÉRIEL (un aller-retour réseau par page ; gèle les
// écrans TERRAIN plusieurs secondes à 250-500 ms de RTT) ; désormais
// parallèle borné.
export const fetchTickets = createAsyncThunk(
  'tickets/fetchAll',
  async (params, { rejectWithValue }) => {
    try {
      const q = { ouvert: 'tous', ...(params ?? {}) }
      const all = await fetchAllPages(
        (page, { page_size: pageSize } = {}) => savApi.getTickets({ ...q, page, page_size: pageSize }).then((r) => r.data),
        { concurrency: 20 },
      )
      return all
    } catch (err) {
      return rejectWithValue(err.response?.data ?? err.message, { statut: err.response?.status })
    }
  },
)

export const updateTicket = createAsyncThunk(
  'tickets/update',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const res = await savApi.updateTicket(id, data)
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data ?? err.message)
    }
  },
)

const slice = createSlice({
  name: 'tickets',
  // P49-03 — `refuse` : la dernière lecture a été refusée (403), ce n'est pas une panne.
  initialState: { items: [], loading: false, error: null, refuse: false },
  reducers: {
    upsertTicket(state, action) {
      const i = state.items.findIndex((x) => x.id === action.payload.id)
      if (i === -1) state.items.unshift(action.payload)
      else state.items[i] = action.payload
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTickets.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchTickets.fulfilled, (state, action) => {
        state.loading = false
        state.refuse = false
        state.items = action.payload?.results ?? action.payload ?? []
      })
      .addCase(fetchTickets.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload
        state.refuse = action.meta?.statut === 403
      })
      .addCase(updateTicket.fulfilled, (state, action) => {
        const i = state.items.findIndex((x) => x.id === action.payload.id)
        if (i !== -1) state.items[i] = action.payload
      })
  },
})

export const { upsertTicket } = slice.actions
export default slice.reducer
