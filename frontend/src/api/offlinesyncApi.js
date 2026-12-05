import api from './axios'

// NTMOB1 — point de synchro hors-ligne UNIQUE (tous modules).
//
// `envoyerLot` est le `sender` des files par module de `lib/offlineOutbox.js` :
// il rejoue un paquet d'opérations accumulées hors réseau. Le serveur dédoublonne
// par `client_op_id`, donc un lot est SÛR À REJOUER en entier — même si la
// réponse du premier essai s'est perdue.
const offlinesyncApi = {
  // T5/V3 (AVIS301) — un lot 100 % visites : l'état par élément (« Enregistré sur l'appareil »,
  // « Échec » + Réessayer) dit déjà où en est l'envoi ; le toast global (détail BRUT d'un 503
  // de passerelle) n'ajoute qu'une alerte à un envoi qui n'est pas une erreur.
  envoyerLot: (ops) => api.post(
    '/offlinesync/operations/batch/', { ops },
    Array.isArray(ops) && ops.length > 0 && ops.every((o) => String(o?.op_type || '').startsWith('visite.'))
      ? { suppressErrorToast: true, silencieuxExpiration: true } : undefined,
  ),
  // NTMOB2 — conflits de synchronisation : l'enregistrement cible a été modifié
  // par un autre acteur entre la mise en file et le rejeu. Rien n'a été
  // appliqué ; un humain tranche.
  listConflits: (params) => api.get('/offlinesync/operations/', {
    params: { statut: 'conflit', ...params },
  }),
  // `choix` : 'mienne' | 'serveur' | 'fusion' ; `payload` UNIQUEMENT (et
  // obligatoirement) pour une fusion — c'est le corps recomposé à la main.
  resoudreConflit: (id, choix, payload) => api.post(
    `/offlinesync/operations/${id}/resoudre/`,
    payload === undefined ? { choix } : { choix, payload },
  ),
}

export default offlinesyncApi
