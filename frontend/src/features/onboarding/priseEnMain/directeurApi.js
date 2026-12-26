/* PEM45/46 — les appels du Directeur (API PEM6). */
import api from '../../../api/axios'
import fetchAllPages from '../../../utils/fetchAllPages'

const BASE = '/onboarding/prise-en-main'
const data = (r) => r.data

// Les écrans disent eux-mêmes ces refus : pas de second message global.
const SILENCE = { suppressErrorToast: true }

export const lireSuivi = () => api.get(`${BASE}/suivi/`, SILENCE).then(data)
export const poserAccord = (id, corps) => api.post(`${BASE}/employes/${id}/accord/`, corps, SILENCE).then(data)
export const marquerSaitDeja = (id, corps) => api.post(`${BASE}/employes/${id}/sait-deja/`, corps).then(data)
export const envoyerMot = (id, corps) => api.post(`${BASE}/employes/${id}/mot/`, corps).then(data)
export const relancerGeste = (id, corps) => api.post(`${BASE}/employes/${id}/relance/`, corps).then(data)
export const validerPret = (id, corps) => api.post(`${BASE}/employes/${id}/validation/`, corps).then(data)
export const lireRegistre = () => api.get(`${BASE}/registre/`).then(data)
export const reglerRegistre = (corps) => api.patch(`${BASE}/registre/`, corps).then(data)
// Les référents possibles : les comptes actifs ; le serveur refuse en clair les autres.
export const lireComptes = () => fetchAllPages(
  (page, { page_size: pageSize } = {}) => api.get('/users/', { params: { page, page_size: pageSize } }).then(data),
  { concurrency: 3 },
)
