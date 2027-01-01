// Lot 8 — une seule question pour tout l'écran : la réponse affichée répond-elle à la requête courante ? Elle décide de
// la page perdue, des lignes grisées, et de la vue qu'un geste relit.
import { fetchDevis, memeRequete } from '../../../features/ventes/store/ventesSlice'
import { frenchError } from './devisListHelpers.js'

// `undefined` : des devis posés sans lecture de liste (la fiche) ; `null` : tous les devis, lus par un autre écran.
export function reponseCourante({ devisRequete, devisDemandee, devisCount, loading, error }, { requete, page, taillePage, fiche }) {
  const repond = (servie) => servie === undefined || memeRequete(servie, requete)
  const aJour = fiche || repond(devisRequete)
  const nbPages = devisCount ? Math.max(1, Math.ceil(devisCount / taillePage)) : 1
  // Une page qui n'existe plus (lien gardé, lot rangé, devis supprimés) revient à la première.
  const pagePerdue = page > 1 && !loading && (error
    ? repond(devisDemandee) && /page/i.test(frenchError(error, ''))
    : aJour && page > nbPages && devisCount != null)
  return { aJour, nbPages, pagePerdue }
}

// Après un geste : la vue demandée quand la relecture PART, pas celle du geste ; rien si un autre écran a pris la suite.
export const relireVueCourante = (requete) => (dispatch, getState) => {
  const { devisDemandee = requete } = getState().ventes
  // parametres-requete: page, page_size, q, statut_effectif, actifs, auteurs, avec_exemple, brouillons, onglet, client, corriges_non_relus, tri
  return devisDemandee && dispatch(fetchDevis(devisDemandee))
}
