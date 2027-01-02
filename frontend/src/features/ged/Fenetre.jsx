/* Les fenêtres des documents : titre, une phrase, contenu ; un nom long y passe à la ligne. */
import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '../../ui'

export default function Fenetre({ titre, description, onClose, children }) {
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
