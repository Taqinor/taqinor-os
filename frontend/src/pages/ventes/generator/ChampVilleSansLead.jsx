// R11-20 — devis SANS lead : quand le moteur ne connaît pas la ville (ni celle
// du client choisi), le champ « Ville » apparaît ici. La liste est celle que le
// serveur sert avec son refus (la table des villes du moteur, une seule source).
import { useState } from 'react'
import { Label } from '../../../ui'
import { Combobox } from '../../../ui/Combobox'

export default function ChampVilleSansLead({ refus, value, onChange }) {
  const servies = refus?.champ === 'ville' ? refus.villes : null
  // La liste reste affichable une fois la ville choisie (le refus a disparu).
  const [villes, setVilles] = useState([])
  if (servies?.length && servies !== villes) setVilles(servies)
  if (!villes.length && !value) return null
  return (
    <div className="grid gap-1.5 sm:col-span-2">
      <Label htmlFor="gen-ville">Ville</Label>
      <Combobox
        id="gen-ville"
        options={villes.map((v) => ({ value: v, label: v }))}
        value={value || null}
        onChange={(v) => onChange(v || '')}
        invalid={!!servies}
        placeholder="— Choisir la ville —"
        searchPlaceholder="Ville…"
        emptyText="Aucune ville de ce nom"
      />
      {servies && <p className="text-xs text-destructive">{refus.message}</p>}
    </div>
  )
}
