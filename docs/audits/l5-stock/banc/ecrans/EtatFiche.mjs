// ASTK331 — Fiche : délai du fournisseur jamais réglé, un numéro à relever.
import Fiche from './Fiche.mjs'

export default {
  ...Fiche,
  reponse(chemin, query) {
    const corps = Fiche.reponse(chemin, query)
    if (chemin === '/stock/produits/2/') return { ...corps, delai_appro_jours: null }
    if (chemin === '/installations/series-entrepot/') return { ...corps, count: corps.results.length - 1, results: corps.results.slice(0, -1) }
    return corps
  },
}
