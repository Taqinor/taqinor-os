export const PANNES = ['panne', 'patienter']

/** DT-17 — le serveur a-t-il répondu sur CE lien ? Sans réponse claire, le
    lien n'est pas mort : on propose de réessayer. « patienter » quand c'est la
    limite par minute qui refuse : la connexion, elle, marche. */
export function etatDePanne(err) {
  const code = err?.response?.status
  if (code === 429) return 'patienter'
  return !code || code >= 500 ? 'panne' : null
}
