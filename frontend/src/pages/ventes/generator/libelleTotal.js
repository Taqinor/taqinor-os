// V-E-11 — ce que le total de la barre additionne, dit en toutes lettres.
// Une option : « Total TTC, 10 lignes » (les lignes comptées : produit ou libre,
// quantité > 0 — ni titre de section ni note). Deux options : celle dont c'est
// le total, sans nombre de lignes (chaque option n'en prend qu'une partie).
const comptee = (l) => (l.typeLigne ?? 'produit') === 'produit' && parseFloat(l.quantite) > 0

export function libelleTotal(lignes, deuxOptions, option) {
  if (deuxOptions) return `Total TTC ${option === 'avec' ? 'avec' : 'sans'} batterie`
  const n = (lignes ?? []).filter(comptee).length
  return `Total TTC, ${n} ${n > 1 ? 'lignes' : 'ligne'}`
}
