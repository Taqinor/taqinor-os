// L5S-179 — l'aide du clavier de la file, et son interrupteur : éteint, seuls « ? » et Échap répondent encore.
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../../ui'
import { TOUCHES_FILE } from './clavierFile'

export default function AideClavier({ ouverte, onOuvrir, actif, onChoisir }) {
  return (
    <Dialog open={ouverte} onOpenChange={onOuvrir}>
      <DialogContent className="crm-jetons cs-clavier" data-testid="aide-clavier">
        <DialogHeader>
          <DialogTitle>La file au clavier</DialogTitle>
          <DialogDescription>Ces raccourcis ne font rien pendant que vous écrivez. Aucune ne clôt une étape, ne classe ni n’arrête un suivi.</DialogDescription>
        </DialogHeader>
        <dl className="cs-touches">
          {TOUCHES_FILE.map(({ touches, effet }) => (
            <div key={effet}>
              <dt>{touches.map((t) => <kbd key={t}>{t}</kbd>)}</dt>
              <dd>{effet}</dd>
            </div>
          ))}
        </dl>
        <label className="cs-ligne__case">
          <input type="checkbox" checked={actif} onChange={(e) => onChoisir(e.target.checked)} />
          <span>Utiliser ces raccourcis dans la file</span>
        </label>
      </DialogContent>
    </Dialog>
  )
}
