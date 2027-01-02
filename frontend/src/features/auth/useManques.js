import { useState } from 'react'

/* Un champ obligatoire laissé vide se dit sous ce champ, et le curseur y va. La bulle du
   navigateur disparaît seule, parle sa propre langue et ne tient pas dans un écran agrandi.
   `phrases` : id du champ → phrase. Rend `[manques, toutEstRempli(envoi)]`, qui retient l'envoi du navigateur. */
export function useManques(phrases) {
  const [manques, setManques] = useState({})
  const toutEstRempli = (envoi) => {
    envoi.preventDefault()
    const vides = [...envoi.currentTarget.querySelectorAll('input[required]')].filter((champ) => !champ.value)
    setManques(Object.fromEntries(vides.map((champ) => [champ.id, phrases[champ.id]])))
    vides[0]?.focus()
    return vides.length === 0
  }
  return [manques, toutEstRempli]
}
