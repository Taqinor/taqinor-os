/* Z34 — sur la fiche d'exemple, ce qu'il reste à faire là où le bouton vient de mener : une phrase
   courte, à la forme des bulles d'aide (PEM32). En `span` : elle entre aussi dans l'indice d'un champ. */
import { JETONS } from './commun'

export default function PhraseExemple({ children }) {
  return (
    <span role="note" className={`${JETONS} block rounded-2xl bg-[var(--s)] px-4 py-3 text-sm shadow-[inset_0_0_0_2px_var(--a)]`}>
      {children}
    </span>
  )
}
