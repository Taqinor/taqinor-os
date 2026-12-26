import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'

/** Les numéros de série encore en stock ; chacun ouvre son histoire. */
export default function Numeros({ series }) {
  return (
    <ul className="ch-carte ch-numeros">
      {series.map((s) => (
        <li key={s.id}>
          <Link to={`/stock/numero?n=${encodeURIComponent(s.numero_serie)}`}>
            <span>{s.numero_serie}</span><Icone nom="droite" taille={16} trait={2.2} />
          </Link>
        </li>
      ))}
    </ul>
  )
}
