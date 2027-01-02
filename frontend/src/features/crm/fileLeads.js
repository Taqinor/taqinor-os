// L5F-218 — l'ordre de la liste des leads, gardé pour la fiche en PLEINE PAGE (`/crm/leads/<id>`) : la liste l'écrit
// tel qu'elle l'affiche, la page le relit pour ses flèches précédent / suivant. Rien n'est recalculé ni trié ici.
// Stockage de session, au mieux : indisponible ou illisible, la page n'a simplement pas de flèches.
import { ecrireStockage } from '../../lib/stockageBestEffort.js'

const CLE = 'crm.leads.file'

/** `leads` : la liste affichée, dans son ordre ; `complete` : toutes ses pages sont lues (le total est juste). */
export function memoriserFileLeads(leads, complete) {
  const ids = (leads ?? []).map((l) => l?.id).filter((id) => id != null)
  return ecrireStockage('session', CLE, JSON.stringify({ ids, complete: complete === true }))
}

/** La file où figure `leadId` : `{ leads: [{ id }], complete }` ; sinon `null` (fiche ouverte par un lien : pas de flèches). */
export function lireFileLeads(leadId) {
  try {
    const { ids, complete } = JSON.parse((globalThis.window ?? globalThis).sessionStorage.getItem(CLE))
    if (!Array.isArray(ids) || !ids.some((id) => String(id) === String(leadId))) return null
    return { leads: ids.map((id) => ({ id })), complete: complete === true }
  } catch {
    return null
  }
}
