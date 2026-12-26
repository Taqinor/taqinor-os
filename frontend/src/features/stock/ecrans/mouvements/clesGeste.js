/* La clé d'un geste parti, gardée sur le poste (par compte) tant que le serveur n'a pas répondu : fermer le panneau ou
   recharger la page ne la perd pas. Oubliée à la réponse (réussite ou refus) et à la déconnexion. */
import { AUTH_LOGOUT_EVENT } from '../../../../providers/session-bridge'

export const PREFIXE = 'stock-gestes:cles:'

const lire = (nom) => { try { return JSON.parse(localStorage.getItem(PREFIXE + nom)) || {} } catch { return {} } }
const ecrire = (nom, tout) => {
  try {
    if (Object.keys(tout).length) localStorage.setItem(PREFIXE + nom, JSON.stringify(tout))
    else localStorage.removeItem(PREFIXE + nom)
  } catch { /* stockage refusé ou plein : la clé reste à l'écran */ }
}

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

window.addEventListener(AUTH_LOGOUT_EVENT, () => {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIXE)).forEach((k) => localStorage.removeItem(k))
  } catch { /* stockage refusé : rien n'y a été gardé */ }
})
