/* L'enveloppe commune des fenêtres de la bibliothèque : l'en-tête, et le pied
   « Fermer » des fenêtres de consultation. */
import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '../../ui'

export function Fenetre({ titre, description, onClose, children }) {
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere]">
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

export function PiedFermer({ onClose }) {
  return (
    <DialogFooter>
      <Button variant="ghost" onClick={onClose}>Fermer</Button>
    </DialogFooter>
  )
}
