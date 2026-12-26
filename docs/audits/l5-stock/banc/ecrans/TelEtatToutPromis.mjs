// ASTK331 — l'article au téléphone, rien de libre : « Tout est promis » à la place du nombre.
import TelProduit from './TelProduit.mjs'
import { produit } from '../base.mjs'

const P = { ...produit('OND-HW-6K'), quantite_reservee: 5, quantite_disponible: 0, quantite_en_route: 0, quantite_en_commande: 0 }
export default {
  ...TelProduit,
  url: `/stock/produits/${P.id}`,
  reponse(chemin, query) {
    return chemin === `/stock/produits/${P.id}/` ? P : TelProduit.reponse(chemin, query)
  },
}
