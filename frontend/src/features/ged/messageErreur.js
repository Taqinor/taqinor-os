/* Seul, sans rien importer : les pages des liens s'ouvrent sur un téléphone. */

/** Extrait un message d'erreur serveur lisible (jamais de JSON brut). */
export function errMessage(err, fallback = 'Une erreur est survenue — réessayez.') {
  const data = err?.response?.data
  if (typeof data === 'string' && data) return data
  if (data?.detail) return data.detail
  // Première erreur de champ (ex. { document: 'Document inconnu.' }).
  if (data && typeof data === 'object') {
    const first = Object.values(data)[0]
    if (Array.isArray(first) && first.length) return String(first[0])
    if (typeof first === 'string' && first) return first
  }
  return err?.detail ?? fallback
}
