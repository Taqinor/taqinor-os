// Socle Reporting (B2) — taux, jours et minutes écrits à la française (« 302,1 j »), « — » si inconnu.
import { formatNumber } from '../../../lib/format'

const avec = (unite) => (v) => (v == null ? '—' : `${formatNumber(v, { maxDecimals: 1 })} ${unite}`)

export const pct = avec('%')
export const jours = avec('j')
export const minutes = avec('min')
