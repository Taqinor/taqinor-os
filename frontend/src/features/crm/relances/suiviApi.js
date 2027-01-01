import api from '../../../api/axios'

/* Les appels du suivi que `crmApi` ne sait pas encore faire : `reporterRelanceEtape` y ignore la note. Même
   route, même corps, avec `note` en plus (serveur : 500 signes au plus, refus nommé `erreurs.note`). */
export const LONGUEUR_NOTE = 500

const suiviApi = {
  reporterAvecNote: (id, corps) => api.post(`/crm/relance-etapes/${id}/reporter/`, corps, { suppressErrorToast: true }),
}
export default suiviApi
