// AVIS71 — « le réseau répond-il ? » : une vraie requête, jamais la seule foi de
// `navigator.onLine` (iOS ment dans les deux sens). Source unique : file des
// visites (`features/visites/visitesOffline`) et bandeau général (`ui/OfflineState`).

// Sonde : endpoint vivant, sans base ni session, jamais mis en cache par le
// service worker (règle `/api/` = réseau pur de `sw.js`).
export const URL_SONDE = '/api/django/core/health/live/'

/**
 * Le réseau RÉPOND-il ? N'importe quelle réponse HTTP (même 401/404/503) vaut
 * « oui » : seul l'échec du transport (exception, délai) vaut « non ».
 */
export async function sondeReseau({
  fetchImpl = typeof fetch === 'function' ? fetch : undefined, delaiMs = 4000,
} = {}) {
  if (typeof fetchImpl !== 'function') return true // rien pour vérifier : jamais de faux « hors ligne »
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null
  const minuterie = setTimeout(() => ctrl?.abort(), delaiMs)
  try {
    await fetchImpl(`${URL_SONDE}?t=${Date.now()}`, {
      method: 'GET', cache: 'no-store', credentials: 'omit', signal: ctrl?.signal,
    })
    return true
  } catch {
    return false
  } finally {
    clearTimeout(minuterie)
  }
}
