/* Lignes d'un geste : ce que le dépôt a, ce qui est tapé. */
import { uniteDe } from '../../commun/mots'

export const auDepot = (produit) => {
  const l = produit?.stock_par_emplacement?.find((e) => e.is_principal)
  return l ? Number(l.quantite) : null
}
export const qte = (v) => Math.max(0, Number(String(v).replace(',', '.')) || 0)

export const ligneDe = (produit, quantite = '1') => ({
  produit_id: produit.id, nom: produit.nom, unite: uniteDe(produit), quantite, au_depot: auDepot(produit), produit,
})
