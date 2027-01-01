// NT-13 — la pastille de la cloche ne compte que ce qu'on n'a pas encore VU.
// Les notifications enregistrées portent leur marque côté serveur (`vue_le`) ;
// les échéances CALCULÉES et les approbations n'ont pas de ligne en base : ce
// navigateur retient celles que la cloche ouverte a montrées.
import { safeGet, safeSet } from '../../lib/safeStorage'

const cle = (compte) => `taqinor:cloche-vues:${compte ?? ''}`
const RIEN = { cles: [], approbations: 0 }

export function lireVues(compte) {
  try {
    return { ...RIEN, ...JSON.parse(safeGet(cle(compte)) || '{}') }
  } catch {
    return RIEN
  }
}

/** Retient tout ce qui est affiché maintenant, et le rend. */
export function retenirVues(compte, cles, approbations) {
  const vues = { cles, approbations }
  safeSet(cle(compte), JSON.stringify(vues))
  return vues
}

/** Combien d'échéances et d'approbations sont apparues depuis. */
export function nonVues(cles, approbations, vues) {
  const connues = new Set(vues.cles)
  return cles.filter((c) => !connues.has(c)).length
    + Math.max(0, approbations - vues.approbations)
}
