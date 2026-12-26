/* La clé d'un geste parti, gardée sur le poste (par compte) tant que le serveur n'a pas répondu : fermer le panneau ou
   recharger la page ne la perd pas. Oubliée à la réponse (réussite ou refus) et à la déconnexion (`session-bridge`). */
import { garder, relu } from '../../commun/memoire'

export const PREFIXE = 'stock-gestes:cles:'

const lire = (nom) => relu(PREFIXE + nom, {})
const ecrire = (nom, tout) => garder(PREFIXE + nom, Object.keys(tout).length ? tout : null)

/** Le contenu d'un envoi, « quand même » mis à part. */
export const contenu = ({ url, corps }) => JSON.stringify([url, { ...corps, accepter_depassement: undefined }])

export const clesDe = (compte) => ({
  lire: () => lire(compte),
  noter: (c, entree) => ecrire(compte, { ...lire(compte), [c]: entree }),
  oublier: (c) => { const tout = lire(compte); delete tout[c]; ecrire(compte, tout) },
})

/** Le serveur a-t-il répondu ? Sans réponse, panne, session expirée ou « en cours » : on ne sait pas. */
export const aRepondu = (err) => {
  const { status, data } = err?.response ?? {}
  return Boolean(status) && status < 500 && ![401, 408, 425, 429].includes(status) && data?.code !== 'idempotency_en_cours'
}
