// ASTK331 — Fiche d'un article sans suivi par numéro, vue par Omar (sans le droit de commander).
import Fiche from './Fiche.mjs'
import { page } from '../base.mjs'

export default {
  ...Fiche,
  qui: 'omar',
  reponse(chemin, query) {
    if (chemin === '/stock/aujourdhui/') return { droits: { commander: false, demander_au_bureau: true, gerer_le_magasin: true }, a_charger: [] }
    if (chemin === '/installations/series-entrepot/') return page([])
    const corps = Fiche.reponse(chemin, query)
    return chemin === '/stock/produits/2/' ? { ...corps, suivi_serie: false, delai_appro_jours: null } : corps
  },
  async prep(pg) {
    await pg.getByRole('button', { name: 'Demander au bureau' }).waitFor()
  },
}
