import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../../ui/Dialog'
import { TOUCHES } from './clavierFile'

/* L5S-179 — l'aide du clavier de la file (maquette, « Au clavier ») : les touches, ce qu'aucune ne fait, et
   la case qui les éteint. Le choix est gardé par `useClavierFile`. */
export default function AideClavierFile({ ouverte, onOuverte, allume, onAllume }) {
  return (
    <Dialog open={ouverte} onOpenChange={onOuverte}>
      <DialogContent className="crm-jetons cs-clavier">
        <DialogHeader>
          <DialogTitle>Au clavier</DialogTitle>
          <DialogDescription>
            Aucune touche ne ferme une étape, n’archive une fiche ni n’arrête un suivi.
          </DialogDescription>
        </DialogHeader>
        <ul className="cs-clavier__touches">
          {TOUCHES.map(([quoi, touche]) => <li key={touche}>{quoi}<kbd>{touche}</kbd></li>)}
        </ul>
        <label className="cs-clavier__case">
          <input type="checkbox" checked={allume} onChange={(e) => onAllume(e.target.checked)} /> Raccourcis allumés
        </label>
      </DialogContent>
    </Dialog>
  )
}
