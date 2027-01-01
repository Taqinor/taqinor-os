/* L5F-280 — un conflit, un seul message.
   Le moteur de la fiche traite seul le refus de version (409 `conflit_version` : bandeau de conflit, ou renvoi
   silencieux) ; le message global du client HTTP le contredisait (« Rechargez-le avant d'enregistrer »). Ce seul
   refus, sur la seule écriture d'une fiche lead, est marqué comme déjà dit. */
import axios from 'axios'
import api from '../../../api/axios'

const ECRITURE_FICHE = /^\/?crm\/leads\/\d+\/$/

const estRefusDeVersion = (erreur) => {
  const corps = erreur?.response?.data
  if (erreur?.response?.status !== 409 || !corps) return false
  // Au niveau de l'adaptateur, le corps est encore le texte reçu.
  return typeof corps === 'string' ? corps.includes('"conflit_version"') : corps.code === 'conflit_version'
}

// Garde : dans les tests d'écran, `api` est souvent simulé et n'a pas d'intercepteurs.
api.interceptors?.request?.use((config) => {
  if (config.method !== 'patch' || !ECRITURE_FICHE.test(config.url || '')) return config
  const envoyer = axios.getAdapter(config.adapter || api.defaults.adapter)
  return {
    ...config,
    adapter: (conf) => envoyer(conf).catch((erreur) => {
      if (estRefusDeVersion(erreur) && erreur.config) erreur.config.suppressErrorToast = true
      throw erreur
    }),
  }
})
