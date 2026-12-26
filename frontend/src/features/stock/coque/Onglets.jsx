import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import Icone from '../dessin/Icone'
import { ONGLETS, ongletCourant, vuesOuvertes } from '../vues'
import { useEstPermise } from './contexteCoque'

/* Barre du bas du téléphone (maquette, 64 px), posée sur la page : la barre d'onglets de l'ERP s'efface
   (73-coque.css). « Plus » porte la sortie vers les autres applications. */
export default function Onglets({ config }) {
  const { pathname } = useLocation()
  const onglets = vuesOuvertes(ONGLETS, config, useEstPermise())
  const courant = ongletCourant(pathname)
  // Sans l'écran « Accueil » du téléphone, la barre d'onglets de l'ERP reste en place : jamais une barre à un seul onglet.
  if (!onglets.some((o) => o.cle === 'accueil')) return null
  return createPortal(
    <div className="stock-l5 st-barre-ecran">
      <nav className="st-onglets" aria-label="Onglets du stock">
        {onglets.map((o) => (
          <Link key={o.cle} to={o.to} className="st-onglets__onglet" aria-current={courant === o.cle ? 'page' : undefined}>
            <span className="st-onglets__picto"><Icone nom={o.icone} taille={20} /></span>
            {o.libelle}
          </Link>
        ))}
      </nav>
    </div>, document.body)
}
