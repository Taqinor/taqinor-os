// XS-S11 — une seule confirmation pour affecter un technicien et poser (ou
// retirer) la date de tournée de plusieurs tickets.
import { useState } from 'react'
import {
  Button, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../ui/Dialog'
import { useTechniciensAffectables } from './actionsLotTickets'

function ChoixTechnicien({ items, valeur, onChange }) {
  const techniciens = useTechniciensAffectables(items)
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span>Technicien</span>
      <Select value={valeur || '__garder'} onValueChange={(v) => onChange(v === '__garder' ? '' : v)}>
        <SelectTrigger aria-label="Technicien" className="max-sm:min-h-11"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="__garder">Ne pas changer</SelectItem>
          {techniciens.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

function operationsDe({ technicien, date, retirer }) {
  const operations = []
  if (technicien) operations.push(['technicien', { technicien }])
  if (retirer) operations.push(['date_tournee', { date_tournee: null }])
  else if (date) operations.push(['date_tournee', { date_tournee: date }])
  return operations
}

/** Monté seulement quand la boîte est ouverte : saisie neuve à chaque fois. */
export function AffecterDaterDialog({ nombre, items, peutReassigner, onFermer, onAppliquer }) {
  const [saisie, setSaisie] = useState({ technicien: '', date: '', retirer: false })
  const poser = (cle, valeur) => setSaisie((s) => ({ ...s, [cle]: valeur }))
  const operations = operationsDe(saisie)
  return (
    <Dialog open onOpenChange={(ouverte) => { if (!ouverte) onFermer() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{peutReassigner ? 'Affecter et dater' : 'Date de tournée'}</DialogTitle>
          <DialogDescription>{nombre} ticket{nombre > 1 ? 's' : ''} sélectionné{nombre > 1 ? 's' : ''}.</DialogDescription>
        </DialogHeader>
        {peutReassigner && <ChoixTechnicien items={items} valeur={saisie.technicien} onChange={(v) => poser('technicien', v)} />}
        <label className="flex flex-col gap-1 text-sm">
          Date de tournée
          <Input type="date" className="max-sm:min-h-11" value={saisie.date} disabled={saisie.retirer}
                 onChange={(e) => poser('date', e.target.value)} />
        </label>
        <label className="flex min-h-6 items-center gap-2 text-sm max-sm:min-h-11">
          <input type="checkbox" className="size-6" checked={saisie.retirer}
                 onChange={(e) => poser('retirer', e.target.checked)} />
          Retirer la date de tournée
        </label>
        <DialogFooter>
          <Button variant="outline" className="max-sm:min-h-11" onClick={onFermer}>Annuler</Button>
          <Button className="max-sm:min-h-11" disabled={!operations.length} onClick={() => onAppliquer(operations)}>Appliquer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default AffecterDaterDialog
