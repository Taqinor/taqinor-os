// QX26 — Modale de refus OBLIGATOIRE : motif MotifPerte (taxonomie partagée CRM) + note libre optionnelle. Le
// bouton de confirmation reste désactivé tant qu'aucun motif n'est choisi — plus de refus « silencieux ».
// Sortie de DevisList.jsx sans changement : l'état et l'envoi restent dans l'écran.
import { X } from 'lucide-react'
import {
  Button, Label, Select, SelectTrigger, SelectContent, SelectItem, SelectValue, Textarea,
} from '../../../ui'
import { ResponsiveDialog } from '../../../ui/ResponsiveDialog'

export default function DialogueRefus({
  refusTarget, closeRefusModal, submitRefus, refusBusy, refusMotifId, setRefusMotifId, motifsPerte, motifsErreur,
  refusNote, setRefusNote,
}) {
  return (
    <ResponsiveDialog
      open={!!refusTarget}
      onOpenChange={(o) => { if (!o) closeRefusModal() }}
      title={`Refuser le devis — ${refusTarget?.reference ?? ''}`}
      description="Le motif est obligatoire — il alimente le reporting des pertes."
      footer={(
        <>
          <Button variant="ghost" onClick={closeRefusModal} disabled={refusBusy}>Annuler</Button>
          <Button
            onClick={submitRefus}
            loading={refusBusy}
            disabled={!refusMotifId}
            className="border-destructive/40 text-destructive hover:bg-destructive/10"
          >
            <X className="size-4 mr-1" aria-hidden="true" />
            Confirmer le refus
          </Button>
        </>
      )}
    >
        <div className="flex flex-col gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="refus-motif">Motif du refus</Label>
            <Select value={refusMotifId} onValueChange={setRefusMotifId}>
              <SelectTrigger id="refus-motif">
                <SelectValue placeholder="Choisir un motif…" />
              </SelectTrigger>
              <SelectContent>
                {motifsPerte.map(m => (
                  <SelectItem key={m.id} value={String(m.id)}>{m.nom ?? m.libelle}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {motifsErreur && <p role="alert" className="text-xs text-destructive">{motifsErreur} Fermez puis rouvrez pour réessayer.</p>}
            {motifsPerte.length === 0 && !motifsErreur && (
              <p className="text-xs text-muted-foreground">
                Aucun motif configuré — ajoutez-en dans les paramètres CRM.
              </p>
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="refus-note">Détail (optionnel)</Label>
            <Textarea id="refus-note" value={refusNote}
                      onChange={e => setRefusNote(e.target.value)}
                      placeholder="Précisions sur le refus…" rows={3} />
          </div>
        </div>
    </ResponsiveDialog>
  )
}
