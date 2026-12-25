// R11-20 — devis SANS lead : quand le moteur ne connaît pas la ville (ni celle
// du client choisi), le champ « Ville » apparaît ici. La liste est celle que le
// serveur sert avec son refus (la table des villes du moteur, une seule source).
// En résidentiel, « Phases du compteur » remplace le raccordement de la fiche.
import { useState } from 'react'
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../ui'
import { Combobox } from '../../../ui/Combobox'

export default function ChampVilleSansLead({ refus, value, onChange, phase, onPhase }) {
  const servies = refus?.champ === 'ville' ? refus.villes : null
  // La liste reste affichable une fois la ville choisie (le refus a disparu).
  const [villes, setVilles] = useState([])
  if (servies?.length && servies !== villes) setVilles(servies)
  // Devis rouvert : la ville enregistrée s'affiche avant tout refus.
  const liste = villes.length || !value ? villes : [value]
  const champVille = liste.length > 0 && (
    <div className="grid gap-1.5 sm:col-span-2">
      <Label htmlFor="gen-ville">Ville</Label>
      <Combobox
        id="gen-ville"
        options={liste.map((v) => ({ value: v, label: v }))}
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
  return (
    <>
      {champVille}
      {onPhase && (
        <div className="grid gap-1.5">
          <Label htmlFor="gen-phases">Phases du compteur</Label>
          <Select value={phase || 'inconnu'} onValueChange={(v) => onPhase(v === 'inconnu' ? '' : v)}>
            <SelectTrigger id="gen-phases"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="inconnu">Non renseigné</SelectItem>
              <SelectItem value="monophase">Monophasé</SelectItem>
              <SelectItem value="triphase">Triphasé</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
    </>
  )
}
