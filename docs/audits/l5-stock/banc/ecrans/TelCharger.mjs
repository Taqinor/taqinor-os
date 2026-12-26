// « Charger la camionnette », Villa Idrissi (table de vérité) : Omar a préparé 3 articles sur 5.
import { produit } from '../base.mjs'

const installation = { id: 41, reference: 'CHT-202612-0009', nom: 'Villa Idrissi', ville: 'Mohammedia', date_pose: '2026-12-29' }
const droits = { commander: false, recevoir: true, gerer_le_magasin: true, charger: true, compter: true, appliquer_un_ecart: false }
const LIGNES = [['PAN-JK-710', 10, true], ['STR-R42', 8, true], ['FIX-TUI', 24, true], ['OND-HW-6K', 1, false, ['HW6K-2611-0412']], ['CAB-6N', 60, false]]

function ligne([sku, quantite, pret, series = []]) {
  const p = produit(sku)
  const au_depot = Number(p.stock_par_emplacement.find((e) => e.is_principal).quantite)
  return {
    produit_id: p.id, nom: p.nom, nom_court: p.nom_court, sku, unite: p.unite_stock, rangement: p.rangement, besoin: quantite, deja_charge: 0, quantite,
    au_depot, reste_au_depot_apres: au_depot - quantite, manque: 0, pret, pret_par: pret ? 'Omar' : null, numeros_serie: series,
  }
}

export default {
  url: '/stock/charger?chantier=41',
  qui: 'omar',
  reponse(p) {
    if (p === '/stock/aujourdhui/') return { genere_le: '2026-12-28T08:40:00+01:00', droits, a_charger: [], a_rendre: [], sections_en_erreur: [] }
    if (p === '/stock/lieux/') return { lieux: [] }
    if (p === '/stock/gestes/a-charger/') {
      return { installation, equipe: 'Youssef', camionnette: { id: 4, nom: 'Camionnette Youssef', est_camionnette: true }, commence_par: 'Omar', articles_total: 5, articles_prets: 3, charge: false, lignes: LIGNES.map(ligne) }
    }
    return undefined
  },
}
