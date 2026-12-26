// Technicien, lundi 28 à 08:40, dans la forme de aujourdhui_stock.json et a_charger.json.
export default {
  url: '/stock/aujourdhui', qui: 'youssef',
  reponse: (chemin) => {
    if (chemin === '/installations/demandes-achat/') {
      return {
        count: 1, next: null, previous: null, peut_creer: true,
        results: [{
          id: 8, reference: 'DA-202612-0008', objet: 'Coffret AC', chantier: 45, statut: 'soumise', created_by: 3,
          lignes: [{ id: 9, produit: 6, designation: 'coffret AC', quantite: '1.00' }],
        }],
      }
    }
    if (chemin === '/stock/gestes/a-charger/') {
      const ligne = (produit_id, nom_court, quantite, pret, unite = 'u') => ({ produit_id, nom: nom_court, nom_court, unite, besoin: quantite, deja_charge: 0, quantite, manque: 0, pret })
      return {
        commence_par: 'Omar', articles_total: 5, articles_prets: 3, charge: false,
        lignes: [
          ligne(1, 'Panneau Jinko 710 Wc', 10, true), ligne(10, 'Rail aluminium 4,20 m', 8, true),
          ligne(11, 'Crochet pour tuile', 24, true), ligne(2, 'Onduleur Huawei 6 kW', 1, false),
          ligne(8, 'Câble 6 mm² noir', 60, false, 'm'),
        ],
      }
    }
    if (chemin !== '/stock/aujourdhui/') return undefined
    return {
      genere_le: '2026-12-28T08:40:00+01:00',
      droits: { commander: false, recevoir: false, gerer_le_magasin: false, charger: true, compter: false, appliquer_un_ecart: false, demander_au_bureau: true },
      comptage_initial: null, en_retard: null, livraisons: null,
      a_charger: [{
        installation: { id: 41, reference: 'CHT-202612-0009', nom: 'Villa Idrissi', ville: 'Mohammedia', date_pose: '2026-12-29' },
        equipe: 'Youssef', articles_total: 5, articles_prets: 3, commence_par: 'Omar', charge: false, manque: [],
      }],
      a_rendre: [], a_commander: null, comptages: null, a_verifier: null, sections_en_erreur: [],
      demandes: [{
        id: 8, installation_id: 45, chantier: 'Boulangerie Nour', equipe: 'Youssef',
        articles: [{ produit_id: 6, nom: 'Coffret AC 63 A', nom_court: 'coffret AC', quantite: 1, unite: 'u' }], deja_compris: true,
      }],
      sans_chargement: [{ installation_id: 45, nom: 'Boulangerie Nour', ville: null, equipe: 'Youssef', genre: 'Dépannage' }],
    }
  },
}
