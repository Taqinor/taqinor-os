// L5F-246 — ce qui n'apparaît que sur un geste (générateur de devis, message
// d'étape, carte de « Vérifier la ville ») n'est pas chargé avec la fiche : par
// l'adresse, ces morceaux retardaient l'affichage de l'étape.
import { lazy } from 'react'

const chargerDevis = () => import('../../../pages/crm/leads/LeadDevisPanel')
const chargerMessage = () => import('../relances/ToucheMessageDialog')

export const LeadDevisPanelParesseux = lazy(chargerDevis)
export const ToucheMessageDialogParesseux = lazy(chargerMessage)
export const MapViewParesseux = lazy(() => import('../../../components/MapView'))

// Une fois la fiche affichée, le devis et le message sont préparés en fond pour
// que le clic reste immédiat. Un échec est sans effet : le clic les redemande.
export function prechargerPanneaux(delai = 2000) {
  const minuterie = setTimeout(() => {
    Promise.all([chargerDevis(), chargerMessage()]).catch(() => {})
  }, delai)
  return () => clearTimeout(minuterie)
}
