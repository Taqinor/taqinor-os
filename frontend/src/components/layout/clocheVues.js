// NT-13 — la pastille de la cloche ne compte que ce qu'on n'a pas encore VU.
// Les notifications enregistrées portent leur marque côté serveur (`vue_le`) ;
// les échéances CALCULÉES et les approbations n'ont pas de ligne en base : ce
// navigateur retient celles que la cloche ouverte a montrées.
import { safeGet, safeSet } from '../../lib/safeStorage'

const GROUPES = ['activites_en_retard', 'garanties_expirantes', 'contrats_a_renouveler', 'visites_dues', 'factures_impayees']
const cle = (compte) => `taqinor:cloche-vues:${compte ?? ''}`

function cles(data) {
  return GROUPES.flatMap((g) => (data?.[g] ?? []).map((e) => `${g}-${e.id}`))
}

export function lireVues(compte) {
  try {
    return { cles: [], reste: 0, approbations: 0, ...JSON.parse(safeGet(cle(compte)) || '{}') }
  } catch {
    return { cles: [], reste: 0, approbations: 0 }
  }
}

/** Retient tout ce qui est affiché maintenant, et le rend. */
export function retenirVues(compte, data, approbations) {
  const ici = cles(data)
  const vues = { cles: ici, reste: Math.max(0, (data?.total ?? 0) - ici.length), approbations }
  safeSet(cle(compte), JSON.stringify(vues))
  return vues
}

/** Combien d'échéances et d'approbations sont apparues depuis. */
export function nonVues(data, approbations, vues) {
  const ici = cles(data)
  const connues = new Set(vues.cles)
  const reste = Math.max(0, (data?.total ?? 0) - ici.length)
  return ici.filter((c) => !connues.has(c)).length
    + Math.max(0, reste - vues.reste)
    + Math.max(0, approbations - vues.approbations)
}
