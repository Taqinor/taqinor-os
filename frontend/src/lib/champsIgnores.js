// Une écriture RÉUSSIE peut laisser un champ intact : le serveur le nomme dans
// `champs_ignores: [{champ, motif}]` (le texte porte un montant que ce profil ne
// voit pas). L'écran le dit près du champ et y remet la valeur servie.
export const MONTANT_RESERVE = 'montant_reserve_au_bureau'
export const TEXTE_MONTANT_RESERVE = 'Ce texte contient un montant réservé au bureau : '
  + "il n'a pas été modifié. Le reste est enregistré."

/** Les noms des champs laissés intacts pour un montant réservé (`[]` sinon) ;
 *  `valeurs.<cle>` (feuille de maintenance) se lit `<cle>`. */
export function champsMontantReserve(reponse) {
  const liste = reponse?.champs_ignores
  if (!Array.isArray(liste)) return []
  return liste.filter((x) => x?.motif === MONTANT_RESERVE && x.champ).map((x) => String(x.champ).replace(/^valeurs\./, ''))
}
