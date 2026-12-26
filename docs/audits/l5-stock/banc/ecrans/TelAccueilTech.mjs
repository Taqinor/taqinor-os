// Technicien, lundi 28 à 08:40. `peut_creer: true` montre l'état de la planche ; avec la garde serveur
// d'aujourd'hui (création réservée au bureau) ce compte reçoit `false` et le bouton disparaît.
export default {
  url: '/stock/aujourdhui', qui: 'youssef',
  reponse: (chemin) => {
    if (chemin === '/installations/demandes-achat/') {
      return {
        count: 1, next: null, previous: null, peut_creer: true,
        results: [{
          id: 5, reference: 'DA-202612-0005', objet: 'Coffret AC', chantier: 41, statut: 'soumise', created_by: 3,
          lignes: [{ id: 9, produit: 6, designation: 'coffret AC', quantite: '1.00' }],
        }],
      }
    }
    if (chemin !== '/stock/aujourdhui/') return undefined
    return {
      genere_le: '2026-12-28T08:40:00+01:00',
      droits: { commander: false, recevoir: false, gerer_le_magasin: false, charger: true, compter: false, appliquer_un_ecart: false },
      comptage_initial: null, en_retard: null, livraisons: null,
      a_charger: [{
        installation: { id: 41, reference: 'CHT-202612-0009', nom: 'Villa Idrissi', ville: 'Mohammedia', date_pose: '2026-12-29' },
        equipe: 'Youssef', articles_total: 5, articles_prets: 3, commence_par: 'Omar', charge: false, manque: [],
      }],
      a_rendre: [], a_commander: null, comptages: null, a_verifier: null, sections_en_erreur: [],
    }
  },
}
