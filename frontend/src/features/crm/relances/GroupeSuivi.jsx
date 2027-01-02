// L5S-135 — un groupe de la file : le titre servi, le nombre de lignes, et ses lignes. « En retard » se replie ;
// replié, il garde son nombre.
import { ChevronDown } from 'lucide-react'

export default function GroupeSuivi({ titre, compte, replie, onReplier, children }) {
  const nom = (
    <h4 className="cs-groupe__titre">
      {titre}{compte !== null && <>{' '}<span className="cs-groupe__compte"><span aria-hidden="true">·</span> {compte}<span className="sr-only"> {compte > 1 ? 'étapes' : 'étape'}</span></span></>}
    </h4>
  )
  return (
    <section className="cs-groupe" aria-label={titre}>
      <div className="cs-groupe__tete">
        {onReplier
          ? <button type="button" className="cs-groupe__plier focus-ring" aria-expanded={!replie} onClick={onReplier}>{nom}<ChevronDown className="size-4" aria-hidden="true" /></button>
          : nom}
      </div>
      {!replie && children}
    </section>
  )
}
