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
  absences: () => api.get('/crm/relance-etapes/absences/', SILENCE),
  apercuAbsence: ({ utilisateur, date_debut, date_fin }) => api.get(
    '/crm/relance-etapes/absences/apercu/', { params: { utilisateur, date_debut, date_fin }, ...SILENCE }),
  declarerAbsence: (corps) => api.post('/crm/relance-etapes/absences/', corps, SILENCE),
  retirerAbsence: (id) => api.delete(`/crm/relance-etapes/absences/${id}/`, SILENCE),
  // L5S-188 / L5S-189 — les signaux de suivi (remarque, demande de décision, numéro à corriger). Rien ne part au client.
  signaux: ({ lead, statut, type } = {}) => api.get('/crm/signaux-suivi/', { params: { lead, statut, type }, ...SILENCE }),
  // L5S-091 — `relance_attend` ne part qu'avec une demande de décision (409 pour un autre type).
  creerSignal: ({ lead, etape = null, type, texte, relance_attend: attend }) => api.post('/crm/signaux-suivi/',
    { lead, etape, type, texte, ...(type === 'decision' && { relance_attend: Boolean(attend) }) }, SILENCE),
  traiterSignal: (id, reponse) => api.post(`/crm/signaux-suivi/${id}/traiter/`, { reponse }, SILENCE),
  // L5S-190 — une ouverture du script : un envoi, jamais bloquant ; les compteurs ne portent aucun nom de personne.
  noterOuvertureScript: ({ lead, script_cle }) => api.post('/crm/scripts/ouvertures/', { lead, script_cle }, SILENCE),
  compteursScripts: (depuis) => api.get('/crm/scripts/ouvertures/compteurs/', { params: { depuis }, ...SILENCE }),
  // L5S-089 — le serveur juge : 24 h, par l'auteur du geste ou son responsable.
  annulerPassageAuFroid: (lead) => api.post(`/crm/passages-au-froid/${lead}/annuler/`, {}, SILENCE),
}

/** Les types et la longueur d'un signal, tels que le serveur les sert. */
export const TYPES_SIGNAL = ['remarque', 'decision', 'numero_a_corriger']
export const LONGUEUR_SIGNAL = 500
export default suiviApi

/** Les lignes de `relance-etapes/`, que le serveur rend entières (`pagination_class = None`) : une réponse
    qui annoncerait une suite est refusée, jamais prise pour la liste complète. */
export function lignesEntieres({ data }) {
  if (data?.next) throw new Error('liste partielle')
  return Array.isArray(data?.results) ? data.results : []
}
