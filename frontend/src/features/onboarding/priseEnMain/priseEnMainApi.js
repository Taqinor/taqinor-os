// PEM27 — « Ma prise en main » : les appels de la carte (contrat PEM1).
// Tous silencieux : la carte est un accompagnement, son échec ne montre jamais d'erreur.
import api from '../../../api/axios'
import { lireAvecCopie, rejouerOuvertures, signalerOuGarder } from './copieLocale'

const BASE = '/onboarding/prise-en-main'
const silence = () => ({ suppressErrorToast: true })

export const lirePriseEnMain = () => lireAvecCopie(() => api.get(`${BASE}/moi/`, silence()).then((r) => r.data))

export const remettrePlusTard = () => api.post(`${BASE}/plus-tard/`, undefined, silence())

const poster = (cle) => api.post(`${BASE}/ouvertures/`, { cle }, silence())
// PEM38 — sans réseau, l'ouverture est gardée et repart au retour (ou au prochain chargement).
export const signalerOuverture = (cle) => signalerOuGarder(poster, cle)
const rejouer = () => { rejouerOuvertures(poster).catch(() => {}) }
window.addEventListener('online', rejouer)
rejouer()

/* PEM21 — la fiche d'exemple (serveur : `apps/crm/exemple_prise_en_main.py`). Les trois appels se
   taisent : l'écran dit le refus du serveur près du bouton. */
export const lireFicheExemple = () => api.get('/crm/fiche-exemple/', silence()).then((r) => r.data)
export const creerFicheExemple = () => api.post('/crm/fiche-exemple/', undefined, silence()).then((r) => r.data)
export const retirerFicheExemple = () => api.delete('/crm/fiche-exemple/', silence())
// A4-02 — SON numéro (celui de la fiche d'exemple), ajouté sans quitter la fiche.
export const ajouterMonNumero = (numero) => api.patch('/auth/me/telephone/', { phone_number: numero }, silence())
// Z10 N-01 — le bouton WhatsApp de la fiche d'exemple n'envoie rien : son ouverture est notée.
export const signalerWhatsAppExemple = (leadId) => api.post(`/crm/leads/${leadId}/whatsapp-ouvert/`, undefined, silence())
  .catch(() => {})
