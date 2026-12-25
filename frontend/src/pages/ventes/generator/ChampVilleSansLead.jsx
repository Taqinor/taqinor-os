// R11-20 — devis SANS lead : le champ « Ville » apparaît ici. La liste est celle
// que le serveur sert avec son aperçu (la table des villes du moteur, une seule
// source) ; à la réouverture, le champ est là même avant elle.
// En résidentiel, « Phases du compteur » remplace le raccordement de la fiche.
import { useState } from 'react'
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../ui'
import { Combobox } from '../../../ui/Combobox'

export default function ChampVilleSansLead({
  refus, villes: lieu, reouverture, value, onChange, phase, onPhase,
}) {
  const refusVille = refus?.champ === 'ville' ? refus : null
  const servies = lieu || refusVille?.villes
  // La liste reste affichable une fois la ville choisie (le refus a disparu).
  const [villes, setVilles] = useState([])
  if (servies?.length && servies !== villes) setVilles(servies)
  // Devis rouvert : la ville enregistrée s'affiche avant toute réponse.
  const liste = value && !villes.includes(value) ? [value, ...villes] : villes
  const champVille = (reouverture || liste.length > 0) && (
    <div className="grid gap-1.5 sm:col-span-2">
      <Label htmlFor="gen-ville">Ville</Label>
      <Combobox
        id="gen-ville"
        options={liste.map((v) => ({ value: v, label: v }))}
        value={value || null}
        onChange={(v) => onChange(v || '')}
        invalid={!!refusVille}
        placeholder="— Choisir la ville —"
        searchPlaceholder="Ville…"
        emptyText="Aucune ville de ce nom"
      />
      {refusVille && <p className="text-xs text-destructive">{refusVille.message}</p>}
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
