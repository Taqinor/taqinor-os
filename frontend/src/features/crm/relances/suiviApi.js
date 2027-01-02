import api from '../../../api/axios'

/* Les appels du suivi que `crmApi` ne sait pas faire, par le client HTTP commun. Un refus se lit sur l'écran, jamais en
   toast. `reporterAvecNote` : `crmApi.reporterRelanceEtape` ignore la note (serveur : 500 signes au plus, refus nommé
   `erreurs.note`). Contrats : `relance_annuler_report.json`, `lead_poser_suite.json`, `absences.json`. */
export const LONGUEUR_NOTE = 500

const SILENCE = { suppressErrorToast: true }

const suiviApi = {
  reporterAvecNote: (id, corps) => api.post(`/crm/relance-etapes/${id}/reporter/`, corps, SILENCE),
  // `jeton` : la clé `annulation_report` que `reporter/` vient de rendre.
  annulerReport: (id, jeton) => api.post(`/crm/relance-etapes/${id}/annuler-report/`, { jeton }, SILENCE),
  poserSuite: (lead, corps) => api.post(`/crm/leads/${lead}/relance/poser-suite/`, corps, SILENCE),
  // L5S-137 — des nombres seulement, aucune ligne : ce qui est arrivé dans la file depuis `depuis`.
  depuisLaLecture: (depuis) => api.get('/crm/relance-etapes/', { params: { scope: 'all', depuis, compte: 1 }, ...SILENCE }),
  // L5S-227 — la place de chaque étape dans la file entière, sans ses lignes : mener à une ligne pas encore lue.
  ordreDeLaFile: () => api.get('/crm/relance-etapes/', { params: { scope: 'all', ordre: 1 }, ...SILENCE }),
  absences: () => api.get('/crm/relance-etapes/absences/', SILENCE),
  apercuAbsence: ({ utilisateur, date_debut, date_fin }) => api.get(
    '/crm/relance-etapes/absences/apercu/', { params: { utilisateur, date_debut, date_fin }, ...SILENCE }),
  declarerAbsence: (corps) => api.post('/crm/relance-etapes/absences/', corps, SILENCE),
  retirerAbsence: (id) => api.delete(`/crm/relance-etapes/absences/${id}/`, SILENCE),
}
export default suiviApi

/** Les lignes de `relance-etapes/`, que le serveur rend entières (`pagination_class = None`) : une réponse
    qui annoncerait une suite est refusée, jamais prise pour la liste complète. */
export function lignesEntieres({ data }) {
  if (data?.next) throw new Error('liste partielle')
  return Array.isArray(data?.results) ? data.results : []
}
