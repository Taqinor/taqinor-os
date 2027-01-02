import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { statutsChoisissables } from './equipement'

/* Sélecteur du statut d'un équipement du parc (en service / remplacé / hors
   service) : fiche équipement SAV et fiche installation. Un seul endroit. */
export default function SelectStatutEquipement({ value, onValueChange, disabled }) {
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled || value === 'remplace'}>
      <SelectTrigger><SelectValue /></SelectTrigger>
      <SelectContent>
        {statutsChoisissables(value).map((s) => (
          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
