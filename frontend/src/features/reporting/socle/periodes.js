// Socle Reporting (S2) — bornes des périodes proposées, en dates locales
// « AAAA-MM-JJ » (jamais `toISOString`, qui recule d'un jour à l'est de Greenwich).
import { formatDate } from '../../../lib/format'

const deux = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`

export const PERIODES = [
  { value: 'mois', label: 'Ce mois' },
  { value: 'mois_dernier', label: 'Mois dernier' },
  { value: 'trimestre_dernier', label: 'Trimestre dernier' },
  { value: 'tout', label: 'Tout' },
]

export function bornesDe(cle, maintenant = new Date()) {
  const annee = maintenant.getFullYear()
  const mois = maintenant.getMonth()
  if (cle === 'mois') return { from: iso(new Date(annee, mois, 1)), to: iso(maintenant) }
  if (cle === 'mois_dernier') {
    return { from: iso(new Date(annee, mois - 1, 1)), to: iso(new Date(annee, mois, 0)) }
  }
  if (cle === 'trimestre_dernier') {
    const debut = Math.floor(mois / 3) * 3
    return { from: iso(new Date(annee, debut - 3, 1)), to: iso(new Date(annee, debut, 0)) }
  }
  return { from: '', to: '' }
}

export function cleDe({ from, to }, maintenant = new Date()) {
  const trouvee = PERIODES.find(({ value }) => {
    const b = bornesDe(value, maintenant)
    return b.from === from && b.to === to
  })
  return trouvee ? trouvee.value : ''
}

// Ce que l'écran ÉCRIT : des dates, jamais « sur cette période ».
export function libellePeriode({ from, to }) {
  if (from && to) return `Du ${formatDate(from)} au ${formatDate(to)}`
  if (from) return `Depuis le ${formatDate(from)}`
  if (to) return `Jusqu'au ${formatDate(to)}`
  return 'Depuis le début'
}

// La même chose dans une phrase : « Leads créés du 01/01/2026 au 31/01/2026 ».
export function periodeEnPhrase(periode) {
  const libelle = libellePeriode(periode)
  return libelle[0].toLowerCase() + libelle.slice(1)
}
