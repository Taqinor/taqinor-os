import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { quantite } from '../../commun/mots'
import { enRoute } from './donnees'

/* La ligne d'accès : les cinq vues de la fiche complète à gauche, les trois gestes à droite. */
export default function LigneAcces({ produit, ouvrirOnglet, peutRecevoir, peutMouvement }) {
  const route = enRoute(produit)
  const bcf = produit.bcf_sources_en_commande?.[0]?.bon_commande_id
  const onglets = [
    ['Caractéristiques', 'Fiche technique'],
    ['Compatibilités', 'Compatibilités'],
    ['Utilisé dans', 'Utilisé dans'],
    [route === null ? 'En route' : `En route ${quantite(route)}`, 'En commande'],
    ['Prévisions', 'Prévisionnel'],
  ]
  return (
    <div className="sfi-acces">
      <nav aria-label="Sur cet article">
        {onglets.map(([mot, onglet]) => (
          <button key={onglet} type="button" onClick={() => ouvrirOnglet(onglet)}>{mot}<Icone nom="droite" taille={15} /></button>
        ))}
      </nav>
      <div className="sfi-gestes">
        {peutRecevoir && (
          <Link className="sfi-recevoir" to={bcf ? `/stock/recevoir?commande=${bcf}` : '/stock/recevoir'}>
            <Icone nom="telecharger" taille={18} />Recevoir
          </Link>
        )}
        {peutMouvement && (
          <>
            <Link className="sfi-charger" to={`/stock/mouvements?geste=charger&article=${produit.id}`}>
              <Icone nom="camion" taille={18} />Charger une camionnette
            </Link>
            <Link className="sfi-sortir" to={`/stock/mouvements?geste=sortir&article=${produit.id}`}>
              <Icone nom="haut" taille={18} />Sortir
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
