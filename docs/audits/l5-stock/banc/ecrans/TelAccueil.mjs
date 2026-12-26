// Magasinier, lundi 28 à 08:40 : la table de vérité, dans la forme de aujourdhui_stock.json.
const art = (produit_id, nom, champ, n, unite = 'u') => ({ produit_id, nom, [champ]: n, unite })
const chantier = (id, nom, ville, date_pose, prets, total, commence_par, manque) => ({
  jour: date_pose === '2026-12-29' ? 'demain' : null,
  installation: { id, reference: `CHT-202612-00${id}`, nom, ville, date_pose }, equipe: 'Youssef',
  articles_total: total, articles_prets: prets, commence_par, charge: false, manque,
})
const commande = (id, fournisseur, date_prevue, articles) => ({ bon_commande_id: id, reference: `CF-00${id}`, fournisseur, date_prevue, articles })
export default {
  url: '/stock/aujourdhui', qui: 'omar',
  reponse: (chemin) => (chemin !== '/stock/aujourdhui/' ? undefined : {
    genere_le: '2026-12-28T08:40:00+01:00',
    droits: { commander: false, recevoir: true, gerer_le_magasin: true, charger: true, compter: true, appliquer_un_ecart: false, demander_au_bureau: false },
    comptage_initial: { comptes: 64, total: 64, fini: true },
    en_retard: [{ ...commande(28, 'Pompes du Sud', '2026-12-24', [{ ...art(12, 'Pompe immergée OSP 7,5 CV', 'reste', 1), nom_court: 'Pompe OSP 7,5 CV' }]), jours_de_retard: 4, relances: 0 }],
    livraisons: [{ ...commande(31, 'Atlas Solaire', '2026-12-28', [art(1, 'Panneau Jinko Tiger Neo 710 Wc', 'reste', 72), art(3, 'Onduleur hybride Deye 12 kW', 'reste', 2)]), confirmee: true, reception_commencee: null }],
    a_charger: [
      chantier(41, 'Villa Idrissi', 'Mohammedia', '2026-12-29', 3, 5, 'Omar', []),
      chantier(44, 'Riad Fassi', 'Fès', '2026-12-30', 4, 5, null, [{ ...art(6, 'Coffret AC 63 A', 'quantite', 1), nom_court: 'coffret AC', commande: 'non', arrivee_prevue: null, au_plus_tot: '2026-12-30' }]),
    ],
    a_rendre: [{
      installation_id: 37, equipe: 'Hamza', nom: 'Usine Atlas Plast', emplacement: { id: 2, nom: 'Camionnette Hamza', est_camionnette: true },
      articles: [art(10, 'Rail aluminium 4,20 m', 'quantite', 6), art(8, 'Câble solaire 6 mm² noir', 'quantite', 40, 'm')],
    }],
    a_commander: null,
    comptages: [{ id: 6, reference: 'CYC-202612-0002', lieu: 'Dépôt principal', intitule: 'Allée B', comptes: 9, total: 12, ecarts: 2, par: 'Omar' }],
    a_verifier: { total: 0, lignes: [] },
    sections_en_erreur: [],
  }),
}
