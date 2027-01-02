import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import ventesApi from '../../../api/ventesApi'
import { fetchAllPages } from '../../../utils/fetchAllPages'
import { createCancellableThunk, dedupeInFlight, isCancelledError } from '../../../lib/thunkHelpers'
import { pending, settleLoading, rejected } from '../../../lib/reducersChargement'

// VX164 — garde anti-course PAR RESSOURCE sur les `update*/patch*.fulfilled` :
// deux PATCH rapides du MÊME devis/BC/facture, résolus dans l'ordre INVERSE
// (le second dispatché répond avant le premier), ne doivent plus faire
// régresser l'écran vers le payload le plus ANCIEN. `seqMap[id]` retient le
// `requestId` (RTK) de la DERNIÈRE requête DISPATCHÉE pour cet id ; un
// `.fulfilled` dont le `requestId` ne correspond plus est un no-op silencieux
// — le payload le plus récemment DEMANDÉ gagne toujours, quel que soit
// l'ordre de résolution réseau.
function isStaleResourceUpdate(seqMap, id, requestId) {
  return seqMap[id] != null && seqMap[id] !== requestId
}

// ── Devis ──────────────────────────────────────────────
// VX54 — la page 1 DRF (PAGE_SIZE=100) ne renvoyait que les 100 premiers
// devis : DevisList et les KPI du Dashboard étaient FAUX dès 101 devis. On lit
// désormais TOUTES les pages, en parallèle mais borné à ~3-5 MAX (au lieu du
// ~20 par défaut) tant que QPERF1 (N+1 backend : ~38-109 requêtes SQL PAR
// page de devis) n'est pas corrigé — sinon ~20 pages parallèles = ~2 000
// requêtes SQL quasi simultanées auto-infligées au Postgres à chaque montage
// de DevisList. Relever cette borne quand QPERF1 atterrit (@coord QPERF1).
const DEVIS_PAGE_CONCURRENCY = 5

// VX55 — `signal` natif de createAsyncThunk câblé jusqu'à l'appel axios :
// `thunk.abort()` (cleanup d'effet au démontage de DevisList) annule les pages
// en vol au lieu de laisser une réponse tardive écraser l'état après navigation.
// VX163 — enrobé par `createCancellableThunk` (annulation → `meta.aborted ===
// true`, propre plutôt qu'un `rejectWithValue`) + dé-duplication en vol (deux
// montages simultanés de DevisList ne déclenchent qu'UNE seule pagination).
// T4-X4-005 — `fetchDevis(requete)` avec une `requete` (`page`, `page_size`,
// `q`, `statut_effectif`, `actifs`, `auteurs`) : l'écran Devis demande UNE page
// filtrée par le serveur, plus la synthèse de son en-tête (`devis/synthese/`,
// contrat `devis_synthese.json`) — sur les données de la production, charger
// TOUS les devis par pages de 200 (≈ 48 Mo) n'ouvrait jamais l'écran. Une
// synthèse en échec n'empêche pas la page (`syntheseEchec`). Sans `requete`
// (tableau de bord, cockpit Ventes) : toutes les pages, comme avant.
// Lot 7 — les filtres de la vue, sans ce qui ne change aucun nombre (page, tri).
const SANS_EFFET_SUR_LES_NOMBRES = new Set(['page', 'page_size', 'tri', 'avec_exemple'])
function filtresDeLaVue(requete) {
  // parametres-requete: onglet, statut_effectif, q, client, auteurs, actifs, brouillons, corriges_non_relus
  return Object.fromEntries(Object.entries(requete ?? {}).filter(([cle]) => !SANS_EFFET_SUR_LES_NOMBRES.has(cle)))
}

// Lot 8 — « cette réponse répond-elle à cette demande ? » : la seule question que se posent le store et la liste.
export const memeRequete = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

// Lot 7 — `GET devis/onglets/` : une réponse n'est posée que si elle répond aux filtres ENCORE demandés ; un
// échec laisse les nombres absents, jamais ceux de la vue d'avant. Changer de page ou de tri ne relit rien ; un geste
// (`relecture`) relit toujours.
function lireOngletsDevis(requete, { dispatch, getState, signal, relecture = false } = {}) {
  const filtres = filtresDeLaVue(requete)
  const cle = JSON.stringify(filtres)
  const { devisOngletsCle, devisOnglets, devisRequete } = getState?.()?.ventes ?? {}
  const memeVue = devisOngletsCle === cle && !!devisOnglets?.vue
  if (!relecture && memeVue && devisRequete && !memeRequete(devisRequete, requete)) return
  dispatch(ongletsDemandes({ cle }))
  ventesApi.getDevisOnglets(filtres, { signal }).then(
    (r) => dispatch(ongletsPoses({ cle, donnees: r.data })),
    (err) => { if (!isCancelledError(err)) dispatch(ongletsEchoues({ cle })) },
  )
}

// Revue du 02/01/2027 (M3) — la synthèse porte sur TOUTE la portée : aucun filtre ne la change. Elle est lue une fois,
// puis relue quand la même vue est redemandée (après un geste, au retour sur l'écran), après un geste sur une ligne, ou
// au bout d'une minute ; plus à chaque clic sur un filtre, où chaque lecture annulée continuait de tourner au serveur.
const AGE_SYNTHESE_MS = 60_000
function syntheseALire(requete, ventes = {}) {
  if (ventes.devisSyntheseChargement) return false
  return !ventes.devisSynthese || ventes.devisSynthesePerimee || memeRequete(ventes.devisRequete, requete)
    || Date.now() - (ventes.devisSyntheseLueA ?? 0) > AGE_SYNTHESE_MS
}

async function chargerPageDevis(requete, signal, { dispatch, getState } = {}) {
  // La synthèse (≈ 11 s à froid sur 583 devis) ne RETARDE PAS la page : elle est
  // lancée à part (une seule à la fois) et range son résultat quand elle arrive ;
  // l'écran dit « Calcul des totaux… » en attendant (limite propre : 60 s).
  // Sans le signal de la page : changer de filtre ne l'abandonne pas.
  if (dispatch && syntheseALire(requete, getState?.()?.ventes)) {
    dispatch(syntheseDemandee({ a: Date.now() }))
    ventesApi.getDevisSynthese().then(
      (r) => dispatch(synthesePosee(r.data)),
      (err) => dispatch(isCancelledError(err) ? syntheseAbandonnee() : syntheseEchouee()),
    )
  }
  // Lot 7 — les onglets et le total de la vue partent à part, comme la synthèse : ils ne retardent pas la page.
  if (dispatch) lireOngletsDevis(requete, { dispatch, getState, signal })
  // L'écran pagine lui-même : il envoie `page` et lit `count` (le total du pager).
  const data = await ventesApi.getDevis({ ...requete, page: requete.page ?? 1 }, { signal }).then((r) => r.data)
  const results = Array.isArray(data) ? data : (data?.results ?? [])
  return {
    results,
    count: Array.isArray(data) ? results.length : (data?.count ?? results.length),
    requete,
  }
}

export const fetchDevis = createCancellableThunk('ventes/fetchDevis', (requete, { signal, dispatch, getState }) => {
  const charger = () => (requete && typeof requete === 'object'
    ? dedupeInFlight(`ventes/fetchDevis:${JSON.stringify(requete)}`, () => chargerPageDevis(requete, signal, { dispatch, getState }), signal)
    : dedupeInFlight('ventes/fetchDevis', () =>
      fetchAllPages((page, { page_size: pageSize } = {}) => ventesApi.getDevis({ page, page_size: pageSize }, { signal }).then((r) => r.data), { concurrency: DEVIS_PAGE_CONCURRENCY })
        .then((results) => ({ results })), signal))
  // CE2E8 — StrictMode : la promesse partagée appartient au 1er montage, annulée
  // à son démontage ; ce 2e appel (signal vivant) la relance au lieu de la subir.
  return charger().catch((err) => (isCancelledError(err) && !signal.aborted ? charger() : Promise.reject(err)))
})

// APRF8 — après une action UNITAIRE sur un devis (envoi, PDF, acceptation,
// refus, relance, révision…), on ne relit PLUS toute la liste (40 requêtes à
// 2 000 devis) : UN `GET devis/<id>/` remplace la seule ligne touchée
// (`devisPatched`). Si la lecture échoue, repli sûr sur la relecture complète.
// T4-X4-005 — « complète » = la DERNIÈRE page demandée par l'écran Devis
// (`devisDemandee`), jamais tous les devis.
export const rafraichirDevis = createAsyncThunk('ventes/rafraichirDevis', async (id, { dispatch, getState }) => {
  if (id == null) return null
  try {
    const res = await ventesApi.getDevisById(id)
    dispatch(devisPatched(res.data))
    dispatch(synthesePerimee())
    // Lot 7 — le geste peut avoir changé le devis d'onglet : les nombres sont relus, pas la liste.
    const demandee = getState()?.ventes?.devisDemandee
    if (demandee) lireOngletsDevis(demandee, { dispatch, getState, relecture: true })
    return res.data
  } catch {
    // parametres-requete: page, page_size, q, statut_effectif, actifs, auteurs, avec_exemple, brouillons, onglet, client, corriges_non_relus, tri
    dispatch(fetchDevis(getState()?.ventes?.devisDemandee ?? undefined))
    return null
  }
})

export const createDevis = createAsyncThunk('ventes/createDevis', async (data, { rejectWithValue }) => {
  try {
    const res = await ventesApi.createDevis(data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const genererPdfDevis = createAsyncThunk('ventes/genererPdfDevis', async (arg, { rejectWithValue }) => {
  // arg : id seul, ou { id, options } avec les options de format PDF
  const { id, options } = (arg && typeof arg === 'object') ? arg : { id: arg, options: {} }
  try {
    const res = await ventesApi.genererPdfDevis(id, options)
    return { id, ...res.data }
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const convertirDevisEnBC = createAsyncThunk('ventes/convertirDevisEnBC', async (id, { rejectWithValue }) => {
  try {
    const res = await ventesApi.convertirDevisEnBC(id)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// ── Lignes de devis ────────────────────────────────────
export const addLigneDevis = createAsyncThunk('ventes/addLigneDevis', async (data, { rejectWithValue }) => {
  try {
    const res = await ventesApi.createLigneDevis(data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// ── Bons de commande ───────────────────────────────────
export const fetchBonsCommande = createAsyncThunk('ventes/fetchBonsCommande', async (_, { rejectWithValue }) => {
  try {
    // ADEV35 / AFAC64 — TOUTES les pages (la liste plafonnait à 50 : sonde
    // `count 57, len(results) 50`). `fetchAllPages` renvoie telle quelle une
    // réponse non paginée (tableau brut) ; sinon la liste complète.
    const tout = await fetchAllPages(
      (page, { page_size: pageSize } = {}) => ventesApi.getBonsCommande({ page, page_size: pageSize }).then((r) => r.data),
      { concurrency: 20 },
    )
    return { results: Array.isArray(tout) ? tout : (tout?.results ?? []) }
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const createBonCommande = createAsyncThunk('ventes/createBonCommande', async (data, { rejectWithValue }) => {
  try {
    const res = await ventesApi.createBonCommande(data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const updateBonCommande = createAsyncThunk('ventes/updateBonCommande', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = await ventesApi.patchBonCommande(id, data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const confirmerBC = createAsyncThunk('ventes/confirmerBC', async (id, { rejectWithValue }) => {
  try {
    const res = await ventesApi.confirmerBC(id)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// AUD119 (FG51) — LA MOITIE MANQUANTE DE LA PREUVE DE LIVRAISON. Ce thunk
// n'acceptait qu'un id : le backend savait lire `signataire`, `note_pv` et le
// fichier `pv` depuis le premier jour, mais aucun appelant ne les envoyait
// jamais. `pv_livraison` restait donc toujours vide, `has_proof_of_delivery`
// toujours faux, et l'avertissement « vous facturez sans BL signe » etait
// permanent — donc sans valeur, un bruit que tout le monde ignorait.
// Retro-compatible : `dispatch(marquerLivreBC(id))` reste valide (sans preuve).
export const marquerLivreBC = createAsyncThunk('ventes/marquerLivreBC', async (arg, { rejectWithValue }) => {
  const { id, preuve } = (arg && typeof arg === 'object') ? arg : { id: arg, preuve: null }
  try {
    const res = await ventesApi.marquerLivreBC(id, preuve)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const annulerBC = createAsyncThunk('ventes/annulerBC', async (id, { rejectWithValue }) => {
  try {
    const res = await ventesApi.annulerBC(id)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// XSAL12 — livraison partielle : { lignes: [{ligne_devis, quantite}], ... }.
export const livrerPartielBC = createAsyncThunk(
  'ventes/livrerPartielBC', async ({ id, data }, { rejectWithValue }) => {
    try {
      const res = await ventesApi.livrerPartielBC(id, data)
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data ?? err.message)
    }
  })

export const creerFactureFromBC = createAsyncThunk('ventes/creerFactureFromBC', async (id, { rejectWithValue }) => {
  try {
    const res = await ventesApi.creerFactureBC(id)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// ── Factures ───────────────────────────────────────────
// VX54 — même bug de troncature silencieuse que fetchDevis : toutes les
// pages désormais lues, en parallèle borné (les factures n'ont pas le N+1
// QPERF1 des devis, donc la borne par défaut ~20 s'applique).
// VX163 — `{signal}` câblé + dé-duplication en vol (même patron que fetchDevis).
export const fetchFactures = createCancellableThunk('ventes/fetchFactures', (_, { signal }) =>
  dedupeInFlight('ventes/fetchFactures', () =>
    fetchAllPages((page, { page_size: pageSize } = {}) => ventesApi.getFactures({ page, page_size: pageSize }, { signal }).then((r) => r.data), { concurrency: 20 })
      .then((results) => ({ results })),
  signal),
)

// AUD157 (FAC-13) — LES KPI D'ARGENT VIENNENT DU SERVEUR. Ils étaient sommés
// dans `FactureList.jsx` à partir des factures chargées, sans filtrer le statut
// des paiements : un chèque revenu impayé comptait comme encaissé. Un seul
// propriétaire (`ventes.selectors.kpis_factures`), un seul appel réseau — et
// l'écran ne fait plus AUCUN calcul monétaire.
export const fetchFacturesKpis = createAsyncThunk(
  'ventes/fetchFacturesKpis',
  async (_, { rejectWithValue }) => {
    try {
      const res = await ventesApi.getFacturesKpis()
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data ?? err.message)
    }
  },
)

export const createFacture = createAsyncThunk('ventes/createFacture', async (data, { rejectWithValue }) => {
  try {
    const res = await ventesApi.createFacture(data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const updateFacture = createAsyncThunk('ventes/updateFacture', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = await ventesApi.updateFacture(id, data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const patchFacture = createAsyncThunk('ventes/patchFacture', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = await ventesApi.patchFacture(id, data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const genererPdfFacture = createAsyncThunk('ventes/genererPdfFacture', async (id, { rejectWithValue }) => {
  try {
    const res = await ventesApi.genererPdfFacture(id)
    return { id, ...res.data }
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const envoyerEmailFacture = createAsyncThunk('ventes/envoyerEmailFacture', async ({ id, email }, { rejectWithValue }) => {
  try {
    const res = await ventesApi.envoyerEmailFacture(id, email)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const emettreFacture = createAsyncThunk('ventes/emettreFacture', async (id, { rejectWithValue }) => {
  try {
    const res = await ventesApi.emettreFacture(id, { suppressErrorToast: true }) // R5A-N7 — le refus est dit UNE fois, par `doAction`
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// AUD124 — accepte `{ id, motif }` (le motif est exigé par le serveur) ; la
// forme historique `id` seul reste acceptée pour ne casser aucun appelant,
// le serveur répondant alors 400 avec son message explicite.
export const marquerPayeeFacture = createAsyncThunk('ventes/marquerPayeeFacture', async (arg, { rejectWithValue }) => {
  const { id, motif } = (typeof arg === 'object' && arg !== null) ? arg : { id: arg, motif: '' }
  try {
    const res = await ventesApi.marquerPayeeFacture(id, motif)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// AFAC13 — accepte `id` OU `{id, directive}` (rétro-compatible, comme marquerLivreBC).
export const annulerFacture = createAsyncThunk('ventes/annulerFacture', async (arg, { rejectWithValue }) => {
  const { id, directive } = (arg && typeof arg === 'object') ? arg : { id: arg, directive: null }
  try {
    const res = await ventesApi.annulerFacture(id, directive ? { acompte: directive } : undefined)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// ── Lignes de facture ──────────────────────────────────
export const addLigneFacture = createAsyncThunk('ventes/addLigneFacture', async (data, { rejectWithValue }) => {
  try {
    const res = await ventesApi.createLigneFacture(data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const updateLigneFacture = createAsyncThunk('ventes/updateLigneFacture', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = await ventesApi.updateLigneFacture(id, data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

export const removeLigneFacture = createAsyncThunk('ventes/removeLigneFacture', async (id, { rejectWithValue }) => {
  try {
    await ventesApi.deleteLigneFacture(id)
    return id
  } catch (err) {
    return rejectWithValue(err.response?.data ?? err.message)
  }
})

// Lot 8 — le détail d'un devis porte `ligne_de_liste` (ville, à facturer, corrigé…) : posé à plat, la rangée
// remplacée après un geste garde sa ville et ses alertes, à jour.
const enRangee = ({ ligne_de_liste: rangee, ...d }) => ({ ...d, ...rangee })

const ventesSlice = createSlice({
  name: 'ventes',
  initialState: {
    devis: [],
    // T4-X4-005 — page servie à l'écran Devis : nombre total de la requête,
    // requête elle-même (relecture), synthèse de l'en-tête (null tant
    // qu'aucune page n'a été demandée, ou si elle a échoué : `devisSyntheseEchec`).
    devisCount: null,
    devisRequete: null,
    // Lot 8 — la dernière requête DEMANDÉE (`devisRequete` est celle qui a été SERVIE) ; null = tous les devis.
    devisDemandee: null,
    devisSynthese: null,
    devisSyntheseEchec: false,
    devisSyntheseChargement: false,
    devisSyntheseLueA: null, // heure de la dernière demande
    devisSynthesePerimee: false, // un geste sur une ligne l'a changée
    // Lot 7 — onglets, total de la vue et vieux brouillons (`GET devis/onglets/`) ; `null` tant qu'inconnus.
    devisOnglets: null,
    devisOngletsCle: null,
    devisOngletsLecture: false, // les nombres de la vue demandée ne sont pas encore là
    bonsCommande: [],
    factures: [],
    // AUD157 (FAC-13) — KPI monetaires agreges PAR LE SERVEUR (jamais sommes
    // dans l'ecran). `null` tant que l'agregat n'est pas revenu.
    facturesKpis: null,
    loading: false,
    // VX165 — compteur de sondages EN VOL partagés par `fetchDevis`/
    // `fetchBonsCommande`/`fetchFactures` : `loading` reste dérivé de ce
    // compteur (rétrocompatible avec les sélecteurs existants), mais
    // n'éteint plus tant qu'une requête sœur charge encore.
    pendingCount: 0,
    error: null,
    pdfLoading: false,
    // VX164 — requestId (RTK) de la DERNIÈRE update/patch dispatchée, par id
    // — une map par ressource (BC/factures sont des tables distinctes).
    bonCommandeUpdateSeq: {},
    factureUpdateSeq: {},
  },
  reducers: {
    // APRF8 — remplace UNE ligne du store par id (ordre conservé) ; ligne
    // absente de la liste = ignorée (jamais ajoutée).
    devisPatched(state, action) {
      const d = action.payload
      if (!d || d.id == null) return
      const i = state.devis.findIndex((x) => x.id === d.id)
      if (i !== -1) state.devis[i] = enRangee(d)
    },
    // T4-X4-005 — lien profond `?devis=<id>` vers un devis hors de la page
    // affichée : il est lu (`GET devis/<id>/`) et posé EN TÊTE de la page.
    devisInsere(state, action) {
      const d = action.payload
      if (!d || d.id == null || state.devis.some((x) => x.id === d.id)) return
      state.devis.unshift(enRangee(d))
    },
    clearError(state) { state.error = null },
    syntheseDemandee(state, action) {
      state.devisSyntheseChargement = true
      state.devisSyntheseEchec = false
      state.devisSynthesePerimee = false
      state.devisSyntheseLueA = action.payload?.a ?? null
    },
    synthesePerimee(state) { state.devisSynthesePerimee = true },
    synthesePosee(state, action) {
      state.devisSynthese = action.payload
      state.devisSyntheseChargement = false
      state.devisSyntheseEchec = false
    },
    syntheseAbandonnee(state) { state.devisSyntheseChargement = false },
    // Une AUTRE vue demandée : aucun nombre de la vue d'avant ne reste affiché (revue du 02/01/2027, m1). Seuls
    // restent ceux que les filtres changés ne touchent pas : les onglets quand on ne change que d'onglet, les
    // compteurs de la portée (vieux brouillons, corrigés) tant que client, équipe et versions sont les mêmes.
    ongletsDemandes(state, action) {
      const avant = JSON.parse(state.devisOngletsCle ?? '{}')
      const apres = JSON.parse(action.payload.cle)
      const change = new Set([...Object.keys(avant), ...Object.keys(apres)].filter((c) => avant[c] !== apres[c]))
      if (change.size > 0 && state.devisOnglets) {
        state.devisOnglets.vue = null
        if ([...change].some((c) => c !== 'onglet')) state.devisOnglets.onglets = null
        if (['client', 'auteurs', 'actifs'].some((c) => change.has(c))) {
          Object.assign(state.devisOnglets, { vieux_brouillons: null, brouillons_ranges: null, corriges_non_relus: null })
        }
        if (change.has('client')) state.devisOnglets.client = null
      }
      state.devisOngletsCle = action.payload.cle
      state.devisOngletsLecture = true
    },
    ongletsPoses(state, action) {
      if (state.devisOngletsCle !== action.payload.cle) return
      state.devisOnglets = action.payload.donnees
      state.devisOngletsLecture = false
    },
    ongletsEchoues(state, action) {
      if (state.devisOngletsCle !== action.payload.cle) return
      state.devisOnglets = null
      state.devisOngletsLecture = false
    },
    syntheseEchouee(state) { state.devisSyntheseChargement = false; state.devisSyntheseEchec = true },
  },
  extraReducers: (builder) => {
    // VX165 — compteur `pendingCount` partagé : voir lib/reducersChargement.js.

    builder
      // Devis
      .addCase(fetchDevis.pending, (state, action) => {
        pending(state)
        state.devisDemandee = action.meta.arg ?? null
      })
      .addCase(fetchDevis.fulfilled, (state, action) => {
        settleLoading(state)
        // Une réponse tardive, d'une vue quittée depuis, ne remplace rien.
        if (!memeRequete(action.meta.arg, state.devisDemandee)) return
        state.devis = action.payload.results ?? action.payload
        // T4-X4-005 — une page (écran Devis) porte son compte et sa synthèse ;
        // la lecture complète (tableau de bord) remet ces champs à zéro.
        const p = action.payload
        state.devisRequete = p?.requete ?? null
        state.devisCount = p?.requete ? p.count : null
        // La synthèse arrive à part (synthesePosee / syntheseEchouee) ; la lecture
        // complète (sans requête) la remet à zéro.
        if (!p?.requete) {
          state.devisSynthese = null
          state.devisSyntheseEchec = false
          state.devisSyntheseChargement = false
        }
      })
      .addCase(fetchDevis.rejected, (state, action) => {
        if (memeRequete(action.meta.arg, state.devisDemandee)) rejected(state, action)
        else settleLoading(state)
      })
      .addCase(createDevis.fulfilled, (state, action) => { state.devis.push(action.payload) })
      .addCase(convertirDevisEnBC.fulfilled, (state, action) => {
        state.bonsCommande.push(action.payload)
      })
      .addCase(genererPdfDevis.pending, (state) => { state.pdfLoading = true })
      .addCase(genererPdfDevis.fulfilled, (state) => { state.pdfLoading = false })
      .addCase(genererPdfDevis.rejected, (state) => { state.pdfLoading = false })

      // Bons de commande
      .addCase(fetchBonsCommande.pending, pending)
      .addCase(fetchBonsCommande.fulfilled, (state, action) => {
        settleLoading(state)
        state.bonsCommande = action.payload.results ?? action.payload
      })
      .addCase(fetchBonsCommande.rejected, rejected)
      .addCase(createBonCommande.fulfilled, (state, action) => {
        state.bonsCommande.push(action.payload)
      })
      .addCase(updateBonCommande.pending, (state, action) => {
        state.bonCommandeUpdateSeq[action.meta.arg.id] = action.meta.requestId
      })
      .addCase(updateBonCommande.fulfilled, (state, action) => {
        if (isStaleResourceUpdate(state.bonCommandeUpdateSeq, action.payload.id, action.meta.requestId)) return
        const idx = state.bonsCommande.findIndex(b => b.id === action.payload.id)
        if (idx !== -1) state.bonsCommande[idx] = action.payload
      })
      .addCase(confirmerBC.fulfilled, (state, action) => {
        const idx = state.bonsCommande.findIndex(b => b.id === action.payload.id)
        if (idx !== -1) state.bonsCommande[idx] = action.payload
      })
      .addCase(marquerLivreBC.fulfilled, (state, action) => {
        const idx = state.bonsCommande.findIndex(b => b.id === action.payload.id)
        if (idx !== -1) state.bonsCommande[idx] = action.payload
      })
      .addCase(annulerBC.fulfilled, (state, action) => {
        const idx = state.bonsCommande.findIndex(b => b.id === action.payload.id)
        if (idx !== -1) state.bonsCommande[idx] = action.payload
      })
      .addCase(livrerPartielBC.fulfilled, (state, action) => {
        const idx = state.bonsCommande.findIndex(b => b.id === action.payload.id)
        if (idx !== -1) state.bonsCommande[idx] = action.payload
      })
      .addCase(creerFactureFromBC.fulfilled, (state, action) => {
        state.factures.push(action.payload)
        // mark has_facture on the related BC
        const bc = state.bonsCommande.find(b => b.id === action.payload.bon_commande)
        if (bc) bc.has_facture = true
      })

      // Factures
      .addCase(fetchFactures.pending, pending)
      .addCase(fetchFactures.fulfilled, (state, action) => {
        settleLoading(state)
        state.factures = action.payload.results ?? action.payload
      })
      .addCase(fetchFactures.rejected, rejected)
      .addCase(fetchFacturesKpis.fulfilled, (state, action) => {
        state.facturesKpis = action.payload
      })
      .addCase(createFacture.fulfilled, (state, action) => { state.factures.push(action.payload) })
      .addCase(updateFacture.pending, (state, action) => {
        state.factureUpdateSeq[action.meta.arg.id] = action.meta.requestId
      })
      .addCase(updateFacture.fulfilled, (state, action) => {
        if (isStaleResourceUpdate(state.factureUpdateSeq, action.payload.id, action.meta.requestId)) return
        const idx = state.factures.findIndex(f => f.id === action.payload.id)
        if (idx !== -1) state.factures[idx] = action.payload
      })
      .addCase(patchFacture.pending, (state, action) => {
        state.factureUpdateSeq[action.meta.arg.id] = action.meta.requestId
      })
      .addCase(patchFacture.fulfilled, (state, action) => {
        if (isStaleResourceUpdate(state.factureUpdateSeq, action.payload.id, action.meta.requestId)) return
        const idx = state.factures.findIndex(f => f.id === action.payload.id)
        if (idx !== -1) state.factures[idx] = action.payload
      })
      .addCase(emettreFacture.fulfilled, (state, action) => {
        const idx = state.factures.findIndex(f => f.id === action.payload.id)
        if (idx !== -1) state.factures[idx] = action.payload
      })
      .addCase(marquerPayeeFacture.fulfilled, (state, action) => {
        const idx = state.factures.findIndex(f => f.id === action.payload.id)
        if (idx !== -1) state.factures[idx] = action.payload
      })
      .addCase(annulerFacture.fulfilled, (state, action) => {
        const idx = state.factures.findIndex(f => f.id === action.payload.id)
        if (idx !== -1) state.factures[idx] = action.payload
      })
      .addCase(genererPdfFacture.pending, (state) => { state.pdfLoading = true })
      .addCase(genererPdfFacture.fulfilled, (state) => { state.pdfLoading = false })
      .addCase(genererPdfFacture.rejected, (state) => { state.pdfLoading = false })
  },
})

export const {
  clearError, devisPatched, devisInsere,
  syntheseDemandee, synthesePosee, syntheseEchouee, syntheseAbandonnee, synthesePerimee,
  ongletsDemandes, ongletsPoses, ongletsEchoues,
} = ventesSlice.actions
export default ventesSlice.reducer
