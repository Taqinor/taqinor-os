import { useState } from 'react'
import { Input } from '../../../ui'
// Lecture « virgule ou point » : celle du panneau d'appel, pas une seconde.
import { normaliserSaisie } from '../relances/appelGuidance'

/* Un `type="number"` lit « 60,5 » comme 605 dès que la langue du navigateur
   n'est pas le français : les grandeurs DÉCIMALES se saisissent donc en texte.
   Ce qui est tapé reste affiché jusqu'à la sortie du champ ; la valeur remontée
   porte un point. Une saisie illisible n'est jamais remontée (ni changée en 0) :
   la dernière valeur valide est gardée et le champ le dit dessous. */
function lireDecimal(brut) {
  // « 60, » ou « ,5 » : une frappe en cours, pas une faute.
  const texte = String(brut ?? '').replace(/\s/g, '')
    .replace(/^(-?)[.,](?=\d)/, '$10.').replace(/(\d)[.,]$/, '$1')
  if (texte === '') return ''
  return normaliserSaisie({ nature: 'nombre' }, texte).valeur ?? null
}

/* Un champ d'une liste numérique : les comptes entiers gardent le `type="number"` (`step="any"`, jamais un
   arrondi), les autres grandeurs sont des décimaux. */
export function SaisieNombre({ entier, value, onValue, ...props }) {
  return entier ? (
    <Input {...props} type="number" step="any" value={value ?? ''} onChange={(e) => onValue(e.target.value)} />
  ) : (
    <ChampDecimal {...props} value={value} onValue={onValue} />
  )
}

export default function ChampDecimal({ value, onValue, invalid, onBlur, ...props }) {
  const [brouillon, setBrouillon] = useState(null)
  const [refus, setRefus] = useState(null) // { texte, pour : valeur gardée }
  const gardee = String(value ?? '')
  // Le refus ne vaut que pour la valeur qu'il accompagne (autre lead, autre
  // source qui écrit le champ : il disparaît).
  const erreur = refus && refus.pour === gardee ? refus : null
  const saisir = (e) => {
    const tape = e.target.value
    const lu = lireDecimal(tape)
    setBrouillon(tape)
    // Un signe ou un séparateur seul : la suite de la frappe décidera.
    setRefus(lu === null && !/^-?[.,]?$/.test(tape.trim())
      ? { texte: tape, pour: gardee } : null)
    if (lu !== null) onValue(lu)
  }
  const sortir = (e) => {
    if (brouillon !== null && lireDecimal(brouillon) === null) {
      setRefus({ texte: brouillon, pour: gardee })
    }
    setBrouillon(null)
    onBlur?.(e)
  }
  return (
    <>
      <Input
        {...props} type="text" inputMode="decimal" dir="ltr"
        invalid={invalid || !!erreur}
        value={brouillon ?? value ?? ''} onChange={saisir} onBlur={sortir}
      />
      {erreur && (
        <span role="alert" className="block text-xs text-destructive">
          « {erreur.texte} » n’est pas un nombre
          {gardee === '' ? ' : rien n’est enregistré.' : ` : la valeur ${gardee} est conservée.`}
        </span>
      )}
    </>
  )
}
