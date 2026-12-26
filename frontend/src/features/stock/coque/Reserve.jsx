import { Link, useLocation } from 'react-router-dom'
import { useEstPermise } from './contexteCoque'
import { rubriqueReservee } from '../vues'

/* Les routes du Stock n'ont pas de garde de rôle (`authLoader` seul) : un ancien lien sans le droit le dit ici. */
export default function Reserve({ config, children }) {
  const estPermise = useEstPermise()
  const { pathname, search } = useLocation()
  if (!rubriqueReservee(config, pathname, search, estPermise)) return children
  return (
    <div className="st-reserve">
      <p className="st-etat">Réservé au gérant.</p>
      <Link className="st-bouton st-bouton--contour" to="/stock/aujourdhui">Aller à Aujourd&apos;hui</Link>
    </div>
  )
}
