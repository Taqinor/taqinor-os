/* Seul, sans rien importer : les pages des liens s'ouvrent sur un téléphone. */

export const TROP_D_ESSAIS = 'Trop d’essais en peu de temps. Patientez une minute, puis réessayez.'

/** Extrait un message d'erreur serveur lisible (jamais de JSON brut, ni la page HTML
    d'un serveur occupé ou qui redémarre). */
export function errMessage(err, fallback = 'Une erreur est survenue — réessayez.') {
  const data = err?.response?.data
  const page = typeof data === 'string' && data.trimStart().startsWith('<')
  if (page || !data) return err?.response?.status === 429 ? TROP_D_ESSAIS : err?.detail ?? fallback
  if (typeof data === 'string') return data
  if (data?.detail) return data.detail
  // Première erreur de champ (ex. { document: 'Document inconnu.' }).
  if (data && typeof data === 'object') {
    const first = Object.values(data)[0]
    if (Array.isArray(first) && first.length) return String(first[0])
    if (typeof first === 'string' && first) return first
  }
  return err?.detail ?? fallback
}
