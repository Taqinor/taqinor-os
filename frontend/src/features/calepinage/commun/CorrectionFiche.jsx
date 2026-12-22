import { Link } from 'react-router-dom'
import fieldLabels from '../../crm/workspace/fieldLabels'

/* Lot 73 (P87-4) — un refus qui nomme un champ de la fiche du lead dit où le corriger (libellé SERVI) et y mène. */
export default function CorrectionFiche({ leadId, champ, objet }) {
  if (!leadId || !objet || !fieldLabels[champ]) return null
  return (
    <span data-testid="cal-correction-fiche">
      {` (à corriger : ${objet}) `}
      <Link className="cal-pan-lien underline" to={`/crm/leads/${leadId}?champ=${champ}`}>Ouvrir la fiche du lead</Link>
    </span>
  )
}
