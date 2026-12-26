// Planche Main : « Aujourd'hui », lundi 28 décembre 08:40. Forme : contract_samples/aujourdhui_stock.json.
const manque = { produit_id: 6, nom: 'Coffret AC', quantite: 1, unite: 'u', commande: 'non', arrivee_prevue: null, au_plus_tot: '2026-12-30' }
const art = (produit_id, nom, reste, unite = 'u') => ({ produit_id, nom, reste, unite })
const chantier = (id, nom, ville, date_pose, equipe, total, prets, commence_par, charge = false, manque = []) => ({
  jour: date_pose === '2026-12-29' ? 'demain' : null,
  installation: { id, reference: `CHT-202612-00${id}`, nom, ville, date_pose }, equipe, articles_total: total, articles_prets: prets, commence_par, charge, manque,
})
const commander = (produit_id, nom, sku, unite, quantite, raison, seuil) => ({ produit_id, nom, sku, unite, quantite, raison, etat: 'a_commander', regle_quantite: `On vise ${2 * seuil} : deux fois le seuil.` })

export const AUJOURDHUI = {
  genere_le: '2026-12-28T08:40:00+01:00',
  droits: { commander: true, recevoir: true, gerer_le_magasin: true, charger: true, compter: true, appliquer_un_ecart: true },
  comptage_initial: { comptes: 64, total: 64, fini: true },
  en_retard: [{ bon_commande_id: 28, reference: 'CF-202612-0028', fournisseur: 'Pompes du Sud', jours_de_retard: 4, date_prevue: '2026-12-24', relances: [], articles: [art(12, 'Pompe OSP 7,5 CV', 1)] }],
  livraisons: [
    { bon_commande_id: 31, reference: 'CF-202612-0031', fournisseur: 'Atlas Solaire', date_prevue: '2026-12-28', confirmee: true, articles: [art(1, 'Panneau Jinko 710 Wc', 72), art(3, 'Onduleur Deye 12 kW', 2)], reception_commencee: null },
    { bon_commande_id: 33, reference: 'CF-202612-0033', fournisseur: 'Métal Toiture', date_prevue: '2026-12-30', confirmee: true, articles: [art(11, 'Crochet pour tuile', 200)], reception_commencee: null },
  ],
  a_charger: [
    chantier(1, 'Villa Idrissi', 'Mohammedia', '2026-12-29', 'Youssef', 5, 3, 'Omar'),
    chantier(2, 'Hôtel Al Kasbah', 'Marrakech', '2026-12-29', 'Karim', 7, 7, 'Omar', true),
    chantier(3, 'Riad Fassi', 'Fès', '2026-12-30', 'Karim', 6, 0, null, false, [manque]),
  ],
  a_rendre: [{ installation_id: 4, nom: 'Usine Atlas Plast', emplacement: { id: 2, nom: 'Camionnette Hamza', est_camionnette: true }, equipe: 'Hamza', articles: [{ produit_id: 10, nom: 'Rail aluminium 4,20 m', quantite: 6, unite: 'u' }, { produit_id: 8, nom: 'Câble solaire 6 mm² noir', quantite: 40, unite: 'm' }] }],
  a_commander: {
    total: 4,
    fournisseurs: [
      { fournisseur_id: 2, nom: 'Électro Casa', delai_jours: 2, articles: [
        commander(8, 'Câble solaire 6 mm² noir', 'CAB-6N', 'm', 500, '160 m disponibles, seuil 300 m, 0 en route\nIl manque 440 m, vendu par rouleau de 500 m', 300),
        commander(6, 'Coffret AC 63 A', 'COF-AC-63', 'u', 10, 'Il en manque 2, seuil 4, 0 en route', 4),
      ] },
      { fournisseur_id: 1, nom: 'Atlas Solaire', delai_jours: 5, articles: [
        commander(2, 'Onduleur réseau Huawei 6 kW', 'OND-HW-6K', 'u', 5, '1 disponible, seuil 3, 0 en route', 3),
        commander(4, 'Batterie Dyness 5,12 kWh', 'BAT-DN-5K', 'u', 6, '2 disponibles, seuil 4, 0 en route', 4),
      ] },
    ],
    sans_fournisseur: [],
    bas_mais_en_route: [{ produit_id: 3, nom: 'Onduleur Deye 12 kW' }, { produit_id: 12, nom: 'Pompe OSP 7,5 CV' }, { produit_id: 11, nom: 'Crochet pour tuile' }],
  },
  comptages: [{ id: 7, reference: 'INV-202612-0007', lieu: 'Dépôt principal', intitule: 'Allée B', comptes: 9, total: 12, ecarts: 2, par: 'Omar' }],
  a_verifier: { total: 0, lignes: [] },
  demandes: [{ id: 8, installation_id: 5, chantier: 'Boulangerie Nour', equipe: 'Youssef', articles: [{ produit_id: 6, nom: 'Coffret AC', quantite: 1, unite: 'u' }], deja_compris: true }],
  sections_en_erreur: [],
}

export default {
  url: '/stock/aujourdhui',
  qui: 'reda',
  reponse: (chemin) => (chemin === '/stock/aujourdhui/' ? AUJOURDHUI : undefined),
}
