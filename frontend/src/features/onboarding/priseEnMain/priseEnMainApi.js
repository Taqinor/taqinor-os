// PEM27 — « Ma prise en main » : les deux appels de la carte (contrat PEM1).
import api from '../../../api/axios'

const BASE = '/onboarding/prise-en-main'

export const lirePriseEnMain = () => api.get(`${BASE}/moi/`).then((r) => r.data)

export const remettrePlusTard = () => api.post(`${BASE}/plus-tard/`)
