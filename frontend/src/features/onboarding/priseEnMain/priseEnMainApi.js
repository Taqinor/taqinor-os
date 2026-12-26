// PEM27 — « Ma prise en main » : les appels de la carte (contrat PEM1).
// Tous silencieux : la carte est un accompagnement, son échec ne montre jamais d'erreur.
import api from '../../../api/axios'

const BASE = '/onboarding/prise-en-main'
const silence = () => ({ suppressErrorToast: true })

export const lirePriseEnMain = () => api.get(`${BASE}/moi/`, silence()).then((r) => r.data)

export const remettrePlusTard = () => api.post(`${BASE}/plus-tard/`, undefined, silence())

export const signalerOuverture = (cle) => api.post(`${BASE}/ouvertures/`, { cle }, silence())
