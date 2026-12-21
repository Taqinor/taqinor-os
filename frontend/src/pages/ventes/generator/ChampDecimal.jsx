// R1-09 / R1-10 (recette 22/11/2026, décision Q1) — LE CHAMP NOMBRE DU
// GÉNÉRATEUR, À LA FRANÇAISE.
// ---------------------------------------------------------------------------
// Un champ natif de type « number » laisse le NAVIGATEUR filtrer la frappe : un Chrome
// dont l'interface est en anglais ou en arabe avale la virgule et l'espace —
// « 12,5 » devenait 125, « 4 800,50 » devenait 480050, sans un mot. Ce champ
// est un texte à clavier décimal (`inputMode="decimal"`) : il AFFICHE ce que le
// vendeur tape, sans jamais le réécrire sous le curseur, et ne transmet au
// calcul que le nombre LU par `lireSaisieDecimale` (virgule ou point décimal,
// espaces et apostrophe de milliers).
//
// RÈGLE FONDATEUR PRÉSERVÉE : `step="any"` (aucun pas, rien n'est « snappé »),
// aucune borne refusée, le formulaire porteur reste `noValidate`. Une saisie
// illisible n'est ni refusée ni changée en un autre nombre : elle est DITE sous
// le champ, et le calcul garde la dernière valeur lue (nommée dans le message).
// Une valeur venue d'ailleurs (devis rouvert, auto-remplissage) s'affiche
// telle que l'état la porte (point décimal, comme avant).
import { useEffect, useRef, useState } from 'react'
import { Input } from '../../../ui'
import { lireSaisieDecimale } from '../../../lib/format'

const enTexte = (v) => (v === null || v === undefined ? '' : String(v))
const memeNombre = (a, b) => {
  const x = lireSaisieDecimale(a)
  const y = lireSaisieDecimale(b)
  return x.etat === y.etat && x.valeur === y.valeur
}

export default function ChampDecimal({ value, onValeur, natif = false, className, onFocus, onBlur, ...props }) {
  const [texte, setTexte] = useState(() => enTexte(value))
  const [illisible, setIllisible] = useState(false)
  // La dernière valeur de la prop TRAITÉE par l'effet. Seul l'effet l'écrit :
  // la frappe ne la touche jamais. (Lot 69 — avant, la frappe y écrivait le
  // nombre lu ; un effet de montage resté en attente, exécuté APRÈS la frappe,
  // prenait alors l'ancienne prop « » pour une valeur venue d'ailleurs et
  // vidait « 1,5 », puis l'écho « 1.5 » le réécrivait en « 1.5 ».)
  const propVue = useRef(value)
  const texteCourant = useRef(texte)
  const echo = useRef(undefined) // le dernier nombre transmis par la frappe
  const enFrappe = useRef(false) // le champ a le focus
  const tapeDepuisSortie = useRef(false) // l'utilisateur a tapé depuis la dernière sortie
  const enAttente = useRef(false) // une prop différente attend la sortie du champ
  const ecrire = (t) => { texteCourant.current = t; setTexte(t) }

  // Une valeur changée HORS de la frappe (rechargement, recomposition) prend
  // la place du texte — sauf pendant la saisie :
  // - l'écho de la frappe (même nombre : « 1,5 » ≡ 1.5) ne réécrit jamais le texte ;
  // - champ au focus : une prop différente attend la sortie (V3-02 : une cible
  //   kWc recalculée n'est jamais écrite sous le curseur) et ne s'applique que
  //   si l'utilisateur n'a rien tapé depuis ;
  // - une prop vide transitoire ne vide jamais un texte tapé et pas encore quitté.
  useEffect(() => {
    if (Object.is(propVue.current, value)) return
    propVue.current = value
    const t = texteCourant.current
    if ((echo.current !== undefined && enTexte(value) === echo.current) || memeNombre(t, value)) {
      enAttente.current = false
      return
    }
    if (enFrappe.current || (tapeDepuisSortie.current && enTexte(value) === '')) {
      enAttente.current = true
      return
    }
    enAttente.current = false
    echo.current = undefined
    ecrire(enTexte(value))
    setIllisible(false)
  }, [value])
  const surEntree = (e) => { enFrappe.current = true; onFocus?.(e) }
  const surSortie = (e) => {
    enFrappe.current = false
    tapeDepuisSortie.current = false
    if (enAttente.current || texteCourant.current === '') {
      enAttente.current = false
      echo.current = undefined
      ecrire(enTexte(value))
      setIllisible(false)
    }
    onBlur?.(e)
  }

  const surFrappe = (e) => {
    const brut = e.target.value
    ecrire(brut)
    tapeDepuisSortie.current = true
    enAttente.current = false
    const lu = lireSaisieDecimale(brut)
    setIllisible(lu.etat === 'illisible')
    if (lu.etat === 'illisible') return
    echo.current = lu.texte
    onValeur(lu.texte)
  }

  const Champ = natif ? 'input' : Input
  const retenu = enTexte(value)
  return (
    <>
      <Champ type="text" inputMode="decimal" step="any" autoComplete="off"
             className={className} value={texte} onChange={surFrappe}
             onFocus={surEntree} onBlur={surSortie}
             aria-invalid={illisible ? 'true' : undefined} {...props} />
      {illisible && (
        <span role="alert" className="block text-xs text-destructive" data-champ-illisible="">
          « {texte} » n’est pas un nombre lisible (ex. 4 800,50) : le calcul garde
          {retenu === '' ? ' un champ vide' : ` ${retenu.replace('.', ',')}`}.
        </span>
      )}
    </>
  )
}
