// La forme LUE d'une date et d'un montant (posée par `ValeurLue`).
import { formatDate, formatMAD, toNumber } from '../../../lib/format'

export const dateLue = (iso) => (iso ? formatDate(iso, { long: true }) : '')

// Une saisie en cours ou illisible reste telle que tapée : jamais un « 0 » à sa place.
export function montantLu(valeur) {
  if (valeur === '' || valeur === null || valeur === undefined) return ''
  const n = toNumber(valeur)
  if (!Number.isFinite(n)) return String(valeur)
  return formatMAD(n, { decimals: Number.isInteger(n) ? 0 : 2 })
}
