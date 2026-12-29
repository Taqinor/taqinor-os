import { useContext } from 'react'
import { NombresExacts } from '../nombresExacts'

/* « Charger plus (N restant[s]) » d'une colonne de vue Kanban/Prévision. Liste
   lue en partie : le reste n'est pas connu, il n'est pas compté. */
export default function BoutonChargerPlus({ restants, onClick }) {
  const exact = useContext(NombresExacts)
  if (!(restants > 0)) return null
  return (
    <button type="button" className="kb-charger-plus" onClick={onClick}>
      Charger plus{exact && ` (${restants} restant${restants > 1 ? 's' : ''})`}
    </button>
  )
}
