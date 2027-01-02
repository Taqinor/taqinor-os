import { useState } from 'react'
import { Button } from '../../../ui'
import BoutonDore from './BoutonDore'

/* L5S-143 — le message n'a pas été ouvert depuis l'ERP : il est peut-être parti d'un téléphone. La case le
   fait dire avant toute réponse qui parle de ce message (`confirmationMessageExigee`), comme dans « Fait ». */
export function CaseOuverture({ cochee, onCocher }) {
  return (
    <label className="cs-ligne__case">
      <input type="checkbox" checked={cochee} onChange={(e) => onCocher(e.target.checked)} />
      <span>Le message est parti de mon téléphone</span>
    </label>
  )
}

export default function PanneauPasOuvert({ etape, libelle, geste, occupe, refus, onEnvoyer, onFerme }) {
  const [cochee, setCochee] = useState(false)
  return (
    <div className="cs-ligne__hors" role="group" aria-label={`${libelle} : ${etape.lead_nom}`} data-testid="panneau-pasouvert">
      <p className="text-xs text-muted-foreground">
        « {geste} » paraît ici, en un seul geste, dès que vous ouvrez le message depuis l’ERP. Pas encore fait pour ce message.
      </p>
      <CaseOuverture cochee={cochee} onCocher={setCochee} />
      {refus && <p role="alert" className="text-xs text-danger">{refus}</p>}
      <div className="flex flex-wrap gap-2">
        <BoutonDore type="button" size="sm" disabled={!cochee || occupe} onClick={onEnvoyer}>{geste}</BoutonDore>
        <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={onFerme}>Fermer</Button>
      </div>
    </div>
  )
}
