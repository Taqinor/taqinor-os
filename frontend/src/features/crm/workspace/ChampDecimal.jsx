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

// Un compte entier : « 6,0 » vaut 6 ; « 6,5 » n'est ni arrondi ni recollé en 65.
function lireEntier(brut) {
  const lu = lireDecimal(brut)
  if (lu === null || lu === '') return lu
  return /^-?\d+(\.0*)?$/.test(lu) ? lu.replace(/\..*$/, '') : null
}

/* `entier` : un compte entier (`type="number"` lit « 6,5 » comme 65 lui aussi).
   Une saisie refusée rend au champ sa valeur d'avant la frappe : le « 6 » tapé
   en chemin vers « 6,5 » ne s'enregistre pas. */
export default function ChampDecimal({ value, onValue, invalid, onBlur, entier = false, ...props }) {
  const lire = entier ? lireEntier : lireDecimal
  const [brouillon, setBrouillon] = useState(null)
  const [depart, setDepart] = useState('') // valeur à l'entrée dans la frappe
  const [refus, setRefus] = useState(null) // { texte, pour : valeur gardée }
  const gardee = String(value ?? '')
  // Le refus ne vaut que pour la valeur qu'il accompagne (autre lead, autre
  // source qui écrit le champ : il disparaît).
  const erreur = refus && refus.pour === gardee ? refus : null
  const saisir = (e) => {
    const tape = e.target.value
    const lu = lire(tape)
    const avant = brouillon === null ? gardee : depart
    setDepart(avant)
    setBrouillon(tape)
    // Un signe ou un séparateur seul : la suite de la frappe décidera.
    const refuse = lu === null && !/^-?[.,]?$/.test(tape.trim())
    setRefus(refuse ? { texte: tape, pour: entier ? avant : gardee } : null)
    if (lu !== null) onValue(lu)
    else if (refuse && entier && avant !== gardee) onValue(avant)
  }
  const sortir = (e) => {
    if (brouillon !== null && lire(brouillon) === null) {
      setRefus({ texte: brouillon, pour: gardee })
    }
    setBrouillon(null)
    onBlur?.(e)
  }
  return (
    <>
      <Input
        {...props} type="text" inputMode={entier ? 'numeric' : 'decimal'} dir="ltr"
        invalid={invalid || !!erreur}
        value={brouillon ?? value ?? ''} onChange={saisir} onBlur={sortir}
      />
      {erreur && (
        <span role="alert" className="block text-xs text-destructive">
          « {erreur.texte} » {entier ? ': nombre entier attendu' : 'n’est pas un nombre'}
          {entier ? ', ' : ' : '}
          {gardee === '' ? 'rien n’est enregistré.' : `la valeur ${gardee} est conservée.`}
        </span>
      )}
    </>
  )
}
