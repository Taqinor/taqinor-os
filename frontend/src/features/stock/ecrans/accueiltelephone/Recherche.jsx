import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'

/* Le champ et « Scanner » mènent tous deux à l'écran de recherche. */
export default function Recherche({ invite }) {
  return (
    <div className="st-at-recherche">
      <Link className="st-at-champ" to="/stock/chercher">
        <Icone nom="loupe" taille={19} trait={2} /><span>{invite}</span>
      </Link>
      <Link className="st-at-scanner" to="/stock/chercher?scan=1">
        <Icone nom="scan" taille={20} trait={2} />Scanner
      </Link>
    </div>
  )
}
