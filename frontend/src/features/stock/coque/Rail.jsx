import { Link, useLocation } from 'react-router-dom'
import Icone from '../dessin/Icone'
import { PLUS, VUES, vueCourante, vuesOuvertes } from '../vues'
import { useEstPermise } from './contexteCoque'

/* Rail du bureau : cinq vues, puis « Plus » en bas (maquette, 88 px). */
export default function Rail({ config }) {
  const { pathname } = useLocation()
  const vues = vuesOuvertes([...VUES, PLUS], config, useEstPermise())
  const courante = vueCourante(pathname)
  return (
    <nav className="st-rail" aria-label="Vues du module">
      {vues.map((v) => (
        <Link key={v.cle} to={v.to} className="st-rail__vue" data-vue={v.cle} aria-current={courante === v.cle ? 'page' : undefined}>
          <Icone nom={v.icone} taille={22} />
          {v.libelle}
        </Link>
      ))}
    </nav>
  )
}
