// La forme LUE d'une date et d'un montant (posée par `ValeurLue`).
import {
  canonicalPhoneMA, formatDate, formatMAD, formatPhoneMA, toNumber,
} from '../../../lib/format'

export const dateLue = (iso) => (iso ? formatDate(iso, { long: true }) : '')

// Un numéro comme le bandeau l'écrit ; un numéro non reconnu reste tel quel.
export const telLu = (v) => (v ? formatPhoneMA(canonicalPhoneMA(v)) || v : '')

/* Une décimale telle que le serveur la remplit (« 650000.00 ») se lit sans ses zéros,
   milliers groupés. Toute autre valeur (coordonnée, saisie en cours) reste telle quelle. */
export function decimalLu(valeur) {
  const lu = /^(-?\d+)\.(\d*?)0+$/.exec(String(valeur ?? ''))
  if (!lu) return valeur
  const entier = lu[1].replace(/\B(?=(\d{3})+$)/g, '\u202f')
  return lu[2] ? `${entier},${lu[2]}` : entier
}

// Une saisie en cours ou illisible reste telle que tapée : jamais un « 0 » à sa place.
export function montantLu(valeur) {
  if (valeur === '' || valeur === null || valeur === undefined) return ''
  const n = toNumber(valeur)
  if (!Number.isFinite(n)) return String(valeur)
  return formatMAD(n, { decimals: Number.isInteger(n) ? 0 : 2 })
}
