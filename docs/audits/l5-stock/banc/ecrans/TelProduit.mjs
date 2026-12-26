// TelProduit : l'onduleur Huawei vu par Youssef (technicien), données de la table de vérité.
import { page, produit } from '../base.mjs'

const P = produit('OND-HW-6K')
const ligne = (id, nom, quantite, date_pose, equipe, votre_chantier) => ({
  installation_id: id, reference: `CHT-202612-00${id}`, nom, ville: 'Mohammedia', quantite, date_pose, equipe, votre_chantier, numeros_serie: [],
})
export default {
  url: `/stock/produits/${P.id}?q=onduleur+huawei`,
  qui: 'youssef',
  reponse(chemin, query) {
    if (chemin === `/stock/produits/${P.id}/promis/`) {
      return { produit_id: P.id, total: 4, lignes: [
        ligne(41, 'Villa Idrissi', 1, '2026-12-29', 'Youssef', true), ligne(42, 'Riad Fassi', 1, '2026-12-30', 'Karim', false),
        ligne(43, 'Ferme Tazi', 1, '2027-01-04', 'Hamza', false), ligne(44, 'Atelier Amrani', 1, '2027-01-06', 'Hamza', false),
      ] }
    }
    if (chemin === '/stock/aujourdhui/') {
      return { genere_le: '2026-12-28T08:40:00Z', droits: { charger: true, gerer_le_magasin: false, demander_au_bureau: true },
        a_charger: [{ installation: { id: 41, nom: 'Villa Idrissi', date_pose: '2026-12-29' }, equipe: 'Youssef' }], a_rendre: [] }
    }
    if (chemin === '/stock/lieux/') return { lieux: [{ id: 4, nom: 'Camionnette Youssef', est_camionnette: true, equipe: { id: 7, nom: 'Youssef' } }] }
    if (chemin === '/installations/series-entrepot/') {
      const statut = query.get('statut')
      return page(statut === 'en_stock' ? [12, 13, 14, 15, 16].map((n, i) => ({ id: i + 1, numero_serie: `HW6K-2611-04${n}`, statut })) : [])
    }
    return undefined
  },
}
