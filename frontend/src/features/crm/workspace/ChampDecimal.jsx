import { useState } from 'react'
import { Input } from '../../../ui'
// Lecture « virgule ou point » : celle du panneau d'appel, pas une seconde.
import { normaliserSaisie } from '../relances/appelGuidance'
import ValeurLue from './ValeurLue'
import { decimalLu } from './lectureValeur'

/* Un `type="number"` lit « 60,5 » comme 605 dès que la langue du navigateur
   n'est pas le français : les grandeurs DÉCIMALES se saisissent donc en texte.
   Ce qui est tapé reste affiché jusqu'à la sortie du champ ; la valeur remontée
   porte un point. Une saisie illisible n'est jamais remontée (ni changée en 0) :
   la dernière valeur valide est gardée et le champ le dit dessous. */
function lireDecimal(brut) {
  // « 60, » ou « ,5 » : une frappe en cours, pas une faute.
  // Un espace n'est compris qu'en séparateur de milliers (« 1 234,5 ») : sinon
  // « 6 5 » partirait en 65.
  let texte = String(brut ?? '').trim()
  if (/\s/.test(texte)) {
    if (!/^-?\d{1,3}(\s\d{3})+([.,]\d*)?$/.test(texte)) return null
    texte = texte.replace(/\s/g, '')
  }
  texte = texte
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

// Groupe de milliers en cours de frappe (« 1 23 ») : pas encore une erreur.
const enCours = (texte) => /^-?[.,]?$|^-?\d{1,3}(\s\d{3})*\s\d{1,2}$/.test(texte.trim())

/* `entier` : un compte entier (`type="number"` lit « 6,5 » comme 65 lui aussi).
   Une saisie refusée rend au champ sa valeur d'avant la frappe : le « 6 » tapé
   en chemin vers « 6,5 » ne s'enregistre pas. */
export default function ChampDecimal({
  value, onValue, invalid, onBlur, entier = false, lu = false, texteLu, refus: refusPorte, onRefus, ...props
}) {
  const lire = entier ? lireEntier : lireDecimal
  const [brouillon, setBrouillon] = useState(null)
  const [depart, setDepart] = useState('') // valeur à l'entrée dans la frappe
  // { texte, pour : valeur gardée } — porté par l'écran quand il fournit
  // `onRefus` : le refus survit alors au démontage du champ.
  const [refusLocal, setRefusLocal] = useState(null)
  const porte = typeof onRefus === 'function'
  const refus = porte ? refusPorte : refusLocal
  const setRefus = porte ? onRefus : setRefusLocal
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
    setRefus(lu === null && !enCours(tape) ? { texte: tape, pour: avant } : null)
    // Rien de lu : on revient à la valeur d'avant la saisie, jamais au début
    // déjà parti en chemin (« 1.234 » de « 1.234,5 »).
    if (lu !== null) onValue(lu)
    else if (avant !== gardee) onValue(avant)
  }
  const illisible = () => brouillon !== null && lire(brouillon) === null
  const signaler = () => { if (illisible()) setRefus({ texte: brouillon, pour: gardee }) }
  const sortir = (e) => {
    signaler()
    setBrouillon(null)
    onBlur?.(e)
  }
  const champ = (
    <Input
      {...props} type="text" inputMode={entier ? 'numeric' : 'decimal'} dir="ltr"
      invalid={invalid || !!erreur}
      value={brouillon ?? value ?? ''} onChange={saisir} onBlur={sortir}
      // « Entrée » dit le refus ; `data-refus` retient l'envoi de l'écran.
      onKeyDown={(e) => { if (e.key === 'Enter') signaler(); props.onKeyDown?.(e) }}
      data-refus={erreur || illisible() ? '' : undefined}
    />
  )
  return (
    <>
      {/* `lu` (groupes de la fiche) : au repos la décimale se lit formatée ; le champ
          garde la valeur telle quelle. Les autres écrans gardent le champ nu. */}
      {lu ? <ValeurLue texte={texteLu ?? String(decimalLu(value ?? ''))}>{champ}</ValeurLue> : champ}
      {erreur && (
        <span role="alert" className="block text-xs text-destructive">
          « {erreur.texte} » {entier ? ': nombre entier attendu' : 'n’est pas un nombre'}
          {entier ? ', ' : ' : '}
          {gardee === '' ? 'rien n’est enregistré.' : `la valeur ${gardee} est conservée.`}
          {!entier && ' Écrivez par exemple 1234,5.'}
        </span>
      )}
    </>
  )
}
