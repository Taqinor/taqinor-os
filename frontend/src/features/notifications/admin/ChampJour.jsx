import { Button, Input, Label } from '../../../ui'
import { ErreurChamp } from '../../../pages/parametres/peComponents'
import { aujourdhui } from './jours'

/* Un jour facultatif, jamais une heure ; « Retirer » l'enlève. */
export default function ChampJour({ id, champ, libelle, retirer, aide, valeur, onChange }) {
  return (
    <div className="w-full">
      <Label htmlFor={id}>{libelle}</Label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Input id={id} type="date" min={aujourdhui()} value={valeur} className="w-full sm:w-72"
               aria-describedby={`${id}-aide`} onChange={(e) => onChange(e.target.value)} />
        {valeur && (
          <Button type="button" variant="outline" size="sm" onClick={() => onChange('')}>
            {retirer}
          </Button>
        )}
      </div>
      <p id={`${id}-aide`} className="mt-1 text-sm text-muted-foreground">{aide}</p>
      <ErreurChamp champ={champ} />
    </div>
  )
}
