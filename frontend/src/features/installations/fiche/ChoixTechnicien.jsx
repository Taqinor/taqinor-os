import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../../ui'
import { nomDuCollegue } from './interventions'

const AUCUN = '__none__'

/* Choix du technicien d'une intervention (ligne en édition et formulaire d'ajout).
   `valeur` vide = personne ; le reste (id, aria-label…) va sur le déclencheur. */
export default function ChoixTechnicien({ valeur, onChange, users, ...declencheur }) {
  return (
    <Select value={valeur || AUCUN} onValueChange={(v) => onChange(v === AUCUN ? '' : v)}>
      <SelectTrigger {...declencheur}><SelectValue placeholder="—" /></SelectTrigger>
      <SelectContent>
        <SelectItem value={AUCUN}>—</SelectItem>
        {users.map((u) => <SelectItem key={u.id} value={String(u.id)}>{nomDuCollegue(u)}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
