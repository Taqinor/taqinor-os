// L'étape dans la liste : cinq petits traits remplis jusqu'à l'étape, puis son nom.
// Froid est hors du parcours : un seul trait en pointillé.
import { PIPELINE_STAGES, STAGE_LABELS, COLD_STAGE } from '../stages'

const PARCOURS = PIPELINE_STAGES.filter((etape) => etape !== COLD_STAGE)

export default function TraitsEtape({ etape }) {
  if (!PIPELINE_STAGES.includes(etape)) return null
  const rang = PARCOURS.indexOf(etape)
  return (
    <span className="sg-et">
      {etape === COLD_STAGE ? (
        <span aria-hidden="true" className="sg-et-froid" />
      ) : (
        <span aria-hidden="true" className="sg-et-traits">
          {PARCOURS.map((cle, i) => <u key={cle} className={i <= rang ? 'sg-et-plein' : undefined} />)}
        </span>
      )}
      {STAGE_LABELS[etape]}
    </span>
  )
}
