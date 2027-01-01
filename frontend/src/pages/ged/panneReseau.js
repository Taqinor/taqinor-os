/** DT-17 — le serveur a-t-il répondu sur CE lien ? Sans réponse claire, le
    lien n'est pas mort : on propose de réessayer. */
export function estPanne(err) {
  const code = err?.response?.status
  return !code || code >= 500 || code === 429
}
