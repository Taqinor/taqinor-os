import { useContext } from 'react'
import { EmptyState } from '../../../../ui'
import { NombresExacts, RechercheEnCours } from '../nombresExacts'

/* Ce qu'une vue dit quand la liste n'est pas entièrement lue (`NombresExacts`
   à faux) : une phrase là où elle écrirait un total, et jamais « Aucun lead »
   à la place d'un écran vide. */
export default function AvisListeIncomplete({ sujet }) {
  if (useContext(NombresExacts)) return null
  return (
    <p className="mb-2 text-[13px] text-muted-foreground" role="status">
      La liste n’est pas entièrement lue : {sujet} que sur une partie des leads.
    </p>
  )
}

export function VideIncomplet() {
  if (useContext(RechercheEnCours)) {
    return <EmptyState title="Recherche…" description="La liste des leads arrive encore." />
  }
  return (
    <EmptyState
      title="Rien parmi les leads déjà lus"
      description="La liste n’est pas entièrement lue."
    />
  )
}
