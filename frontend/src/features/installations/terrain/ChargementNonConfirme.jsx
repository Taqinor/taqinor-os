import { Package } from 'lucide-react'
import { heureMaroc } from '../../../lib/dateLocale'
import { ecritureOuverte } from '../ecritures'
import { interventionStatusLabel } from '../statuses'
import { chargementAConfirmer, declareAujourdhui } from './etatJournee'

/* Arrivée (ou départ) déclarée aujourd'hui, statut retenu tant que « Tout est chargé » n'est pas confirmé : ce qui
   manque, et le geste. Un seul rappel pour « Ma journée » et « Sur le toit ». */
export default function ChargementNonConfirme({ stop, onConfirmer }) {
  const declare = declareAujourdhui(stop)
  if (!declare || !chargementAConfirmer(stop)) return null
  const ouvert = ecritureOuverte(stop, 'confirmer_charge')
  return (
    <div className="ch-journee__retenue">
      <p role="status">{declare.statut === 'sur_site' ? 'Arrivée déclarée' : 'Départ déclaré'} à {heureMaroc(declare.le)}. L&apos;intervention reste
        « {interventionStatusLabel(stop.statut)} » : le chargement n&apos;est pas confirmé.
        {!ouvert && ' Prévenez votre responsable.'}</p>
      {ouvert && (
        <button type="button" onClick={onConfirmer}>
          <Package className="size-5" aria-hidden="true" /> Confirmer le chargement
        </button>)}
    </div>
  )
}
