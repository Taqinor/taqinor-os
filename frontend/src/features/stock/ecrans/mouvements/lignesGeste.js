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

/* Refus sur un numéro de série (400 ou 409) : le serveur dit `produit` et `numero` à côté de `detail`. `produit`
   peut être nul : on retrouve alors la ligne par le numéro envoyé. */
export const PAS_PARTI = "Rien n'est parti : voyez l'article en cause."

export function articleEnCause(corps, data) {
  const phrase = data?.numeros_serie?.[0] ?? data?.detail
  if (!phrase) return null
  const produit = data.produit ?? (corps?.lignes ?? []).find((l) => l.numeros_serie?.includes(data.numero))?.produit
  return produit == null ? null : { produit, numero: data.numero ?? null, phrase }
}

/* `a-charger/` ne sert pas de camionnette quand il n'y en a pas (`aucune`) ou quand deux sont possibles (`plusieurs`). */
export const pourquoiChoisir = (equipe, raison) => (raison === 'plusieurs'
  ? 'Deux camionnettes sont possibles : choisissez celle qui part.'
  : `Pas de camionnette désignée pour ${equipe || 'ce chantier'} : choisissez celle qui part.`)
