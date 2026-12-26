// Achats, lundi 28 décembre : la TABLE DE VÉRITÉ (A2-HARMONISATION, partie A) dans la forme des réponses du serveur.
import { readFileSync } from 'node:fs'
import { jour, page, PRODUITS } from '../base.mjs'

/* La réclamation ouverte : l'échantillon de contrat du serveur, tel quel. */
const RECLAMATIONS = JSON.parse(readFileSync(new URL('../../../../../backend/django_core/apps/stock/contract_samples/reception_abimes.json', import.meta.url))).reclamations.reponse_200

const art = (id, quantite, plus = {}) => {
  const p = PRODUITS[id - 1]
  return {
    produit_id: id, nom: p.nom_court, sku: p.sku, unite: p.unite_stock, en_stock: p.quantite_stock, promis: p.quantite_reservee, mis_de_cote: 0,
    disponible: p.quantite_disponible, seuil: p.seuil_alerte, en_route: p.quantite_en_route, en_brouillon: 0, quantite, raison: '', etat: 'a_commander', ...plus,
  }
}
const lg = (id, produit, quantite) => ({ id, produit, produit_nom: PRODUITS[produit - 1].nom_court, designation: '', quantite, quantite_recue: 0, quantite_restante: quantite })
const bon = (id, fournisseur, fournisseur_nom, d, prevue, lignes, confirme = true) => ({
  id, reference: `CF-00${id}`, fournisseur, fournisseur_nom, statut: 'envoye', date_commande: `2026-12-${d}`, date_livraison_prevue: `2026-12-${prevue}`,
  date_confirmee_fournisseur: confirme ? `2026-12-${prevue}` : null, created_by_username: 'Reda', nb_relances: 0, lignes,
  envoi: { etat: 'parti', canal: id === 33 ? 'whatsapp' : 'courriel', le: `2026-12-${d}T10:15:00+01:00`, par: 'Reda', erreur: null }, derniere_relance: null,
})
const BONS = [
  bon(28, 4, 'Pompes du Sud', '08', '24', [lg(1, 12, 1)]),
  bon(31, 1, 'Atlas Solaire', '21', '28', [lg(2, 1, 72), lg(3, 3, 2)]),
  bon(33, 3, 'Métal Toiture', '22', '30', [lg(4, 11, 200)], false),
]
const AUJOURDHUI = {
  genere_le: '2026-12-28T08:40:00+01:00',
  droits: { commander: true, recevoir: true, gerer_le_magasin: true, charger: true, compter: true, appliquer_un_ecart: true },
  comptage_initial: { comptes: 64, total: 64, fini: true },
  en_retard: [{ bon_commande_id: 28, reference: 'CF-0028', fournisseur: 'Pompes du Sud', jours_de_retard: 4, date_prevue: '2026-12-24', relances: 0, articles: [] }],
  livraisons: [{ bon_commande_id: 31, reference: 'CF-0031', fournisseur: 'Atlas Solaire', date_prevue: '2026-12-28', confirmee: true, articles: [], reception_commencee: false }],
  a_charger: [], a_rendre: [], comptages: [], a_verifier: { total: 0, lignes: [] }, sections_en_erreur: [],
  a_commander: {
    total: 4, sans_fournisseur: [], ecartees: [], bas_mais_en_route: [],
    fournisseurs: [
      { fournisseur_id: 2, nom: 'Électro Casa', articles: [art(6, 10), art(8, 500, { arrondi: 'il manque 440 m, vendu par rouleau de 500 m', conditionnement: { nom: 'Rouleau de 500 m', contenance: 500, nombre: 1 } })] },
      { fournisseur_id: 1, nom: 'Atlas Solaire', articles: [art(2, 5), art(4, 6)] },
    ],
  },
}
const TARIFS = { 6: [2, 620, 2], 8: [2, 8.5, 2], 2: [1, 7850, 5], 4: [1, 9900, 5] }
const chantier = (installation_id, nom, quantite, date_pose) => ({ installation_id, reference: `CH-${installation_id}`, nom, ville: 'Casablanca', quantite, date_pose, equipe: '', votre_chantier: false, numeros_serie: [] })
const PROMIS = { 6: [chantier(1, 'Riad Fassi', 1, '2026-12-30'), chantier(2, 'Boulangerie Nour', 1, null)] }
const PERF = { 2: [100, 10], 1: [90, 10] }

export default {
  url: '/stock/achats',
  qui: 'reda',
  reponse(chemin) {
    if (chemin === '/stock/aujourdhui/') return AUJOURDHUI
    if (chemin === '/stock/bons-commande-fournisseur/') return page(BONS)
    if (chemin === '/stock/abimes-reception/') return RECLAMATIONS
    if (chemin === '/stock/retours-fournisseur/') {
      return page([{ id: 1, reference: 'RF-0001', fournisseur: 4, fournisseur_nom: 'Pompes du Sud', statut: 'brouillon', motif: '1 variateur VEICHI 5,5 kW refusé à la livraison du 8 décembre', date_creation: jour(8), lignes: [] }])
    }
    if (chemin === '/stock/factures-fournisseur/') {
      return page([
        { id: 1, reference: 'FF-1', fournisseur_nom: 'Atlas Solaire', statut: 'a_payer', date_echeance: '2026-12-29', solde_du: '30000.00' },
        { id: 2, reference: 'FF-2', fournisseur_nom: 'Électro Casa', statut: 'a_payer', date_echeance: '2026-12-31', solde_du: '18300.00' },
      ])
    }
    let m = chemin.match(/^\/stock\/produits\/(\d+)\/prix-fournisseurs\/$/)
    if (m) {
      const t = TARIFS[m[1]]
      return t ? [{ id: +m[1], produit: +m[1], fournisseur: t[0], prix_achat: String(t[1]), delai_livraison_jours: t[2] }] : []
    }
    m = chemin.match(/^\/stock\/produits\/(\d+)\/promis\/$/)
    if (m) {
      const lignes = PROMIS[m[1]] ?? []
      return { produit_id: +m[1], total: lignes.length, lignes }
    }
    m = chemin.match(/^\/stock\/fournisseurs\/(\d+)\/performance\/$/)
    if (m) return { otd_a_lheure_pct: PERF[m[1]]?.[0] ?? null, otd_nb_mesures: PERF[m[1]]?.[1] ?? 0 }
    return undefined
  },
}
