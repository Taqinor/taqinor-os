// Planche « Produits » : la liste dans l'ordre de la planche, les compteurs et les chantiers de la table de vérité.
import { LIEUX, PRODUITS, page } from '../base.mjs'

const ORDRE = ['COF-AC-63', 'OND-HW-6K', 'BAT-DN-5K', 'CAB-6N', 'PMP-OSP-75', 'OND-DY-12K', 'FIX-TUI', 'PAN-JK-710', 'STR-R42', 'CON-MC4', 'COF-DC-2', 'VAR-VE-55']
const PROPOSE = { 'COF-AC-63': 10, 'OND-HW-6K': 5, 'BAT-DN-5K': 6, 'CAB-6N': 500 }
const ARRIVEE = { 'PMP-OSP-75': '2026-12-24', 'OND-DY-12K': '2026-12-28', 'FIX-TUI': '2026-12-30', 'PAN-JK-710': '2026-12-28' }
const EN_ROUTE = ['PMP-OSP-75', 'OND-DY-12K', 'FIX-TUI']

const lignes = ORDRE.map((sku) => {
  const p = PRODUITS.find((x) => x.sku === sku)
  return {
    ...p,
    etat_stock: PROPOSE[sku] ? 'a_commander' : EN_ROUTE.includes(sku) ? 'bas_en_route' : 'bon',
    quantite_suggeree: PROPOSE[sku] ?? 0,
    bcf_sources_en_commande: ARRIVEE[sku]
      ? [{ bon_commande_id: 30 + p.id, reference: `BCF-202612-00${30 + p.id}`, fournisseur_nom: p.fournisseur_nom, quantite_restante: p.quantite_en_route, date_livraison_prevue: ARRIVEE[sku] }]
      : [],
  }
})
const CHANTIERS = [['Villa Idrissi', '2026-12-29'], ['Riad Fassi', '2026-12-30'], ['Villa Bennani', '2027-01-04'], ['Villa El Amrani', null]]

export default {
  url: '/stock',
  qui: 'reda',
  reponse(chemin, query) {
    if (chemin === '/stock/lieux/') return { lieux: LIEUX.map((l) => ({ id: l.id, nom: l.nom, est_principal: l.is_principal, est_camionnette: !l.is_principal })) }
    if (chemin === '/stock/produits/compteurs/') return { total: 64, a_commander: 4, bas_en_route: 3, en_retard: 1, bon: 57, seuil_a_definir: 0, a_verifier: 1 }
    if (chemin === '/stock/produits/') return query.get('page') === '1' ? { count: 64, next: 'page=2', previous: null, results: lignes } : { ...page([]), count: 64 }
    const m = chemin.match(/^\/stock\/produits\/(\d+)\/promis\/$/)
    if (m) {
      const chantiers = m[1] === '2' ? CHANTIERS : []
      return {
        produit_id: +m[1], total: chantiers.length,
        lignes: chantiers.map(([nom, date_pose], i) => ({ installation_id: 41 + i, reference: `CHT-202612-000${i + 1}`, nom, ville: 'Mohammedia', quantite: 1, date_pose, equipe: 'Youssef', votre_chantier: false, numeros_serie: [] })),
      }
    }
    return undefined
  },
  async prep(pg) {
    await pg.getByRole('row', { name: /Onduleur réseau Huawei/ }).locator('.pr-col--stock').click()
    await pg.getByText('Villa El Amrani').waitFor()
    await pg.mouse.move(0, 0)
  },
}
