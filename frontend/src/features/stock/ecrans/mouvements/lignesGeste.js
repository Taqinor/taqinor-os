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

/* Refus sur un numéro de série (400 : plus de numéros que d'unités, ou doublon ; 409 : posé ailleurs, déjà sorti…) :
   le serveur ne dit pas l'article, on le retrouve dans le corps envoyé. */
export const PAS_PARTI = "Rien n'est parti : voyez l'article en cause."

export function articleEnCause(corps, data) {
  const phrase = data?.numeros_serie?.[0] ?? data?.detail
  if (!phrase) return null
  const lignes = (corps?.lignes ?? []).filter((l) => l.numeros_serie?.length)
  const tous = lignes.flatMap((l) => l.numeros_serie)
  const ligne = data.numeros_serie
    ? lignes.find((l) => l.numeros_serie.length > l.quantite || l.numeros_serie.some((n) => tous.indexOf(n) !== tous.lastIndexOf(n)))
    : lignes.find((l) => l.numeros_serie.some((n) => phrase.includes(`Le numéro ${n} `)))
  return ligne ? { produit: ligne.produit, phrase } : null
}

/* `a-charger/` ne sert pas de camionnette quand il n'y en a pas (`aucune`) ou quand deux sont possibles (`plusieurs`). */
export const pourquoiChoisir = (equipe, raison) => (raison === 'plusieurs'
  ? 'Deux camionnettes sont possibles : choisissez celle qui part.'
  : `Pas de camionnette désignée pour ${equipe || 'ce chantier'} : choisissez celle qui part.`)
