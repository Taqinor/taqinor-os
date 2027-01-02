// L5S-157/178 — au retour d'un appel resté sans issue : « Alors, cet appel ? ». Une feuille d'un seul écran ; une
// réponse « pas joint » part d'un toucher, les autres ouvrent leur panneau. Fermer n'écrit rien.
import { useState } from 'react'
import { Button, Label, Textarea } from '../../../ui'
import { Sheet, SheetContent, SheetTitle } from '../../../ui/Sheet'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { suiteAnnoncee } from './suite'
import { LONGUEUR_NOTE } from './suiviApi'

/** `rapides` : les réponses envoyées d'un toucher ; `onAutre(note)` ouvre « Fait » pour toute autre issue. */
export default function RetourAppel({ etape, joursOuvres, rapides, occupe, onEnvoyer, onAutre, onFerme }) {
  const telephone = useEstTelephone()
  const [note, setNote] = useState('')
  const champ = `retour-appel-${etape.id}`
  return (
    <Sheet open onOpenChange={(v) => { if (!v) onFerme() }}>
      <SheetContent
        side={telephone ? 'bottom' : 'right'} className="crm-jetons cs-retour" aria-describedby={undefined} showClose={false}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <SheetTitle className="cs-retour__titre">Alors, cet appel ?</SheetTitle>
        <p className="cs-retour__qui"><b><bdi>{etape.lead_nom}</bdi></b>, {etape.libelle}</p>
        <div className="cs-retour__issues">
          {rapides.map((r) => (
            <button key={r.id} type="button" className="cs-reponse" disabled={occupe} onClick={() => onEnvoyer(r, note.trim())}>
              <b>{r.label}</b>
              <span>{suiteAnnoncee(etape, r, joursOuvres)}</span>
            </button>
          ))}
          <button type="button" className="cs-reponse" disabled={occupe} onClick={() => onAutre(note.trim())}>
            <b>{rapides.length ? 'Il a répondu, ou une autre issue' : 'Noter l’issue de l’appel'}</b>
            <span>Vous choisissez ce qu’il a dit, avec votre note.</span>
          </button>
        </div>
        <div className="cs-retour__note">
          <Label className="text-xs" htmlFor={champ}>Une note (vous pouvez la dicter)</Label>
          <Textarea id={champ} rows={2} maxLength={LONGUEUR_NOTE} value={note} dir="auto" onChange={(e) => setNote(e.target.value)} />
        </div>
        <Button type="button" variant="outline" className="w-full" onClick={onFerme}>Fermer sans noter : l’étape reste à faire</Button>
      </SheetContent>
    </Sheet>
  )
}
