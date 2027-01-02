// Le bas du panneau d'appel (`PanneauScriptAppel.jsx`) : noter l'issue de
// l'appel ou composer le numéro. Aucun état ici.
import { PhoneCall } from 'lucide-react'
import { Button } from '../../../ui'
import BoutonDore from './BoutonDore'
import { CONSIGNE_ISSUE, ISSUE_EN_AVANCE } from './appelGuidance'

export default function IssuesAppel({
  telephone, onComposer, onSaisirIssue, issueEnAvance,
}) {
  if (!onComposer && !onSaisirIssue) return null
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap justify-end gap-1.5">
        {onSaisirIssue && (
          <Button
            type="button" size="sm" variant="outline" onClick={onSaisirIssue}
          >
            Saisir l’issue de l’appel
          </Button>
        )}
        {onComposer && telephone && (
          <BoutonDore type="button" size="sm" onClick={onComposer}>
            <PhoneCall className="size-3.5" /> Composer le numéro
          </BoutonDore>
        )}
      </div>
      {onSaisirIssue && (
        <p className="text-right" data-testid="consigne-issue">
          {issueEnAvance ? ISSUE_EN_AVANCE : CONSIGNE_ISSUE}
        </p>
      )}
    </div>
  )
}
