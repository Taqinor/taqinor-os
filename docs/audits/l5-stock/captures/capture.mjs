// Captures « avant » du module Stock (L5), SANS serveur réel : toutes les requêtes /api/** sont
// interceptées par page.route et servies avec des données d'exemple en français (société TAQINOR).
//   cd frontend && npx vite --port 5199 --host 127.0.0.1 &     (serveur de dev Vite)
//   node docs/audits/l5-stock/captures/capture.mjs          (ONLY=stock,mouvements pour un sous-ensemble)
// Variables : BASE (défaut http://127.0.0.1:5199), PREFIX (défaut « avant »).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = createRequire('/usr/lib/node_modules/')('playwright'); }
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE || 'http://127.0.0.1:5199';
const PREFIX = process.env.PREFIX || 'avant';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;

// ------------------------------------------------------------------ données d'exemple
const TODAY = new Date();
const iso = (d) => { const x = new Date(TODAY); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
const dt = (d, h = 9) => { const x = new Date(TODAY); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return x.toISOString(); };

const USER = {
  id: 1, username: 'directeur', email: 'directeur@taqinor.ma', first_name: 'Reda', last_name: 'Benjelloun',
  role: 'admin', menu_tier: 'admin', role_legacy: 'admin', role_nom: 'Directeur', permissions: ['achats_commander', 'achats_receptionner', 'achats_payer', 'stock_mouvement', 'chantiers_voir', 'crm_creer', 'crm_export', 'crm_gerer', 'crm_modifier', 'crm_supprimer', 'crm_voir', 'devis_gerer', 'devis_voir', 'installation_export', 'installation_gerer', 'installation_modifier', 'installation_voir', 'installations_modifier', 'installations_voir', 'intervention_gerer', 'parametres_modifier', 'parametres_voir', 'reporting_export', 'reporting_voir', 'roles_gerer', 'sav_creer', 'sav_export', 'sav_gerer', 'sav_voir', 'stock_creer', 'stock_export', 'stock_modifier', 'stock_supprimer', 'stock_voir', 'prix_achat_voir', 'users_gerer', 'users_voir', 'ventes_creer', 'ventes_export', 'ventes_modifier', 'ventes_supprimer', 'ventes_valider', 'ventes_voir'],
  modules_desactives: [], must_change_password: false, is_staff: true, is_superuser: true,
  company: { id: 1, nom: 'TAQINOR' }, company_nom: 'TAQINOR', langue_interface: 'fr', portee: 'interne',
};
const page = (results) => ({ count: results.length, next: null, previous: null, results });
const CATS = [['Panneaux', 'panneau'], ['Onduleurs réseau', 'onduleur'], ['Onduleurs hybrides', 'onduleur'], ['Batteries', 'batterie'], ['Pompes', 'pompe'], ['Variateurs', 'variateur'], ['Structures', 'structure'], ['Câbles', 'cable']]
  .map(([nom, type_equipement], i) => ({ id: i + 1, nom, type_equipement, ordre: i + 1, description: '' }));
const FOURN = [
  [1, 'SunPro Maroc', 'Nadia Berrada', 'commandes@sunpro.ma', '05 22 34 56 78', 'Casablanca'],
  [2, 'Atlas Solaire Distribution', 'Omar Fikri', 'ventes@atlas-solaire.ma', '05 24 43 21 09', 'Marrakech'],
  [3, 'Électro Câbles du Maroc', 'Said Amrani', 'contact@electrocables.ma', '05 22 66 10 20', 'Mohammedia'],
  [4, 'Hydro Pompage SARL', 'Khadija Ziani', 'info@hydropompage.ma', '05 35 62 14 88', 'Meknès'],
  [5, 'Alu Structures Tanger', 'Yassine Bouali', 'devis@alustructures.ma', '05 39 31 45 60', 'Tanger'],
].map(([id, nom, contact_personne, email, telephone, ville]) => ({ id, nom, contact_personne, email, telephone, ville, adresse: `Zone industrielle, ${ville}`, ice: `00152${id}894000067`, is_archived: false, statut_validation: 'valide', categorie: null, categorie_nom: id < 3 ? 'Matériel PV' : id === 4 ? 'Pompage' : id === 5 ? 'Structures' : 'Électricité', nb_produits: 3 + id, nb_bons_commande: id, notes: '', delai_livraison_jours: 5 + id, conditions_paiement: '30 jours', rib: '', if_fiscal: '', rc: '' }));
const P = [
  // cat, sku, nom, marque, stock, seuil, achat, vente, fourn, réservé
  [1, 'PAN-CS-550', 'Panneau Canadian Solar 550 Wc mono PERC', 'Canadian Solar', 186, 60, 980, 1350, 1, 48],
  [1, 'PAN-JA-610', 'Panneau JA Solar 610 Wc N-type bifacial', 'JA Solar', 42, 40, 1120, 1540, 1, 36],
  [1, 'PAN-JK-710', 'Panneau Jinko Tiger Neo 710 Wc', 'Jinko', 0, 30, 1390, 1900, 2, 0],
  [2, 'OND-HUA-5K', 'Onduleur réseau Huawei SUN2000-5KTL', 'Huawei', 7, 4, 7200, 9800, 1, 2],
  [2, 'OND-HUA-10K', 'Onduleur réseau Huawei SUN2000-10KTL-M2', 'Huawei', 3, 3, 11800, 15600, 1, 1],
  [2, 'OND-SOL-50K', 'Onduleur réseau Solis 50 kW triphasé', 'Solis', 1, 1, 28500, 36900, 2, 1],
  [3, 'OND-DEY-6H', 'Onduleur hybride Deye 6 kW monophasé', 'Deye', 4, 5, 12400, 16500, 2, 1],
  [3, 'OND-DEY-12H', 'Onduleur hybride Deye 12 kW triphasé', 'Deye', 2, 2, 24700, 31900, 2, 0],
  [3, 'OND-VIC-48', 'Onduleur chargeur Victron MultiPlus-II 48/5000', 'Victron', 0, 2, 13900, 18200, 2, 0],
  [4, 'BAT-DYN-5', 'Batterie lithium Dyness 5,12 kWh', 'Dyness', 9, 6, 11200, 14900, 2, 3],
  [4, 'BAT-PYL-48', 'Batterie Pylontech US5000 4,8 kWh', 'Pylontech', 3, 6, 12100, 15800, 2, 2],
  [4, 'BAT-HUA-5', 'Batterie Huawei LUNA2000 5 kWh', 'Huawei', 1, 2, 17800, 23400, 1, 0],
  [5, 'PMP-FRA-5', 'Pompe immergée Franklin 5,5 CV — 4 pouces', 'Franklin', 5, 3, 6900, 9400, 4, 1],
  [5, 'PMP-PED-10', 'Pompe immergée Pedrollo 10 CV — 6 pouces', 'Pedrollo', 2, 2, 14300, 18900, 4, 0],
  [5, 'PMP-SUR-3', 'Pompe de surface 3 CV', 'Pedrollo', 6, 2, 2600, 3700, 4, 0],
  [6, 'VAR-INV-4', 'Variateur de pompage solaire INVT 4 kW', 'INVT', 8, 3, 3100, 4600, 4, 2],
  [6, 'VAR-INV-7', 'Variateur de pompage solaire INVT 7,5 kW', 'INVT', 2, 3, 4400, 6300, 4, 1],
  [6, 'VAR-VEI-11', 'Variateur Veichi SI23 11 kW', 'Veichi', 3, 2, 5700, 7900, 4, 0],
  [7, 'STR-ALU-TI', 'Kit structure aluminium toiture inclinée (4 panneaux)', 'K2', 64, 20, 620, 890, 5, 12],
  [7, 'STR-ALU-TP', 'Kit structure toiture plate lestée 15°', 'K2', 14, 20, 780, 1100, 5, 8],
  [7, 'STR-SOL-GC', 'Structure au sol acier galvanisé (table 12 panneaux)', 'Alu Tanger', 6, 2, 4900, 6800, 5, 0],
  [8, 'CAB-DC-6', 'Câble solaire 6 mm² noir (mètre)', 'Nexans', 1240, 500, 9, 14, 3, 300],
  [8, 'CAB-AC-5G10', 'Câble AC U1000 R2V 5G10 (mètre)', 'Nexans', 180, 200, 48, 68, 3, 40],
  [8, 'CON-MC4', 'Connecteur MC4 (paire)', 'Stäubli', 320, 100, 14, 25, 3, 40],
];
const PRODUITS = P.map(([cat, sku, nom, marque, stock, seuil, achat, vente, f, res], i) => ({
  id: i + 1, sku, nom, designation: nom, reference: sku, marque, categorie: CATS[cat - 1], categorie_type: CATS[cat - 1].type_equipement, fournisseur: FOURN[f - 1], fournisseur_nom: FOURN[f - 1].nom,
  quantite_stock: stock, stock_total: stock, seuil_alerte: seuil, prix_achat: String(achat), prix_vente: String(vente), prix_vente_ttc: String(Math.round(vente * 1.2)), tva: '20.00', taux_tva: '20.00',
  quantite_reservee: res, quantite_disponible: stock - res, quantite_en_commande: stock < seuil ? seuil : 0, quantite_suggeree: stock < seuil ? seuil * 2 - stock : 0,
  stock_bas: stock <= seuil, is_low_stock: stock <= seuil, is_archived: false, unite: cat === 8 ? 'm' : 'u', description: `${nom}. Garantie constructeur, stocké au dépôt de Casablanca.`,
  garantie: '10 ans', garantie_mois: 120, image_url: null, nb_mouvements: 6 + i, premiere_date_mouvement: dt(-180), derniere_date_mouvement: dt(-(i % 9) - 1), date_creation: dt(-200),
  stock_par_emplacement: [{ emplacement_id: 1, emplacement_nom: 'Dépôt Casablanca', is_principal: true, quantite: Math.max(stock - Math.floor(stock / 6) - Math.floor(stock / 10), 0) }, { emplacement_id: 2, emplacement_nom: 'Camionnette 1 — Master', is_principal: false, quantite: Math.floor(stock / 6) }, { emplacement_id: 3, emplacement_nom: 'Camionnette 2 — Berlingo', is_principal: false, quantite: Math.floor(stock / 10) }],
  etat_ci: null, specs_solaire: cat === 1 ? { puissance_wc: 550 } : null, puissance_wc: cat === 1 ? 550 : null, puissance_kw: [2, 3].includes(cat) ? 5 : null, capacite_kwh: cat === 4 ? 5.12 : null,
  delai_appro_jours: 7 + f, bcf_sources_en_commande: [], courbe_pompe: null, courbe_frequence_hz: null, courbe_source: '', tension_v: cat === 5 ? 380 : null, pompe_kw: cat === 5 ? '4.00' : null, role_pompage: '', type_pompe: cat === 5 ? 'immergee' : '', type_pose: '', role_ci: '', panneau_par_defaut: i === 0,
}));
const EMPL = [[1, 'Dépôt Casablanca', true], [2, 'Camionnette 1 — Master', false], [3, 'Camionnette 2 — Berlingo', false]].map(([id, nom, is_principal]) => ({ id, nom, code: `E${id}`, is_principal, archived: false, type: is_principal ? 'depot' : 'camionnette' }));
const PR = (i) => PRODUITS[i % PRODUITS.length];
const MVT = Array.from({ length: 28 }, (_, i) => {
  const p = PR(i * 5); const t = ['entree', 'sortie', 'sortie', 'ajustement', 'entree', 'transfert', 'sortie'][i % 7]; const q = 1 + (i * 3) % 12;
  return { id: 500 - i, produit: p.id, produit_nom: p.nom, produit_sku: p.sku, type_mouvement: t, type_mouvement_display: ({ entree: 'Entrée', sortie: 'Sortie', ajustement: 'Ajustement', transfert: 'Transfert' })[t], quantite: q, quantite_avant: p.quantite_stock + q, quantite_apres: t === 'entree' ? p.quantite_stock + 2 * q : p.quantite_stock, reference: t === 'entree' ? `REC-202612-00${30 - i}` : t === 'sortie' ? `CHT-202612-01${10 + (i % 6)}` : '', note: t === 'entree' ? 'Réception fournisseur' : t === 'sortie' ? 'Sortie chantier Villa Bennani' : 'Comptage mensuel', date: dt(-i, 8 + (i % 9)), date_mouvement: dt(-i, 8 + (i % 9)), date_creation: dt(-i, 8 + (i % 9)), created_by: 1, created_by_username: ['hamza.idrissi', 'directeur', 'salma.ouazzani'][i % 3], emplacement_nom: 'Dépôt Casablanca' };
});
const TRANSF = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, produit: PR(i * 3).id, produit_nom: PR(i * 3).nom, source: 1, source_nom: 'Dépôt Casablanca', destination: 2 + (i % 2), destination_nom: EMPL[1 + (i % 2)].nom, quantite: 2 + i, date: dt(-i), date_creation: dt(-i), created_by_username: 'hamza.idrissi', statut: 'termine', note: '' }));
const bcfLignes = (ids) => ids.map(([i, q, r], k) => ({ id: k + 1, produit: PR(i).id, produit_id: PR(i).id, produit_nom: PR(i).nom, produit_sku: PR(i).sku, designation: PR(i).nom, quantite: q, quantite_recue: r, quantite_restante: q - r, prix_achat_unitaire: PR(i).prix_achat, total_ligne: String(q * PR(i).prix_achat), sans_stock: false, taux_tva: '20.00', conditionnement: null }));
const BCF = [
  [41, 'BCF-202612-0041', 1, 'envoye', 'Envoyé', [[0, 120, 0], [3, 4, 0]], 4, -3],
  [40, 'BCF-202612-0040', 2, 'envoye', 'Envoyé', [[10, 6, 2], [6, 4, 4]], -2, -12],
  [39, 'BCF-202612-0039', 3, 'brouillon', 'Brouillon', [[22, 500, 0], [23, 200, 0]], 9, -1],
  [38, 'BCF-202612-0038', 4, 'recu', 'Reçu', [[12, 3, 3], [15, 4, 4]], -8, -20],
  [37, 'BCF-202612-0037', 5, 'recu', 'Reçu', [[18, 40, 40]], -12, -25],
  [36, 'BCF-202612-0036', 1, 'annule', 'Annulé', [[2, 30, 0]], -15, -30],
].map(([id, reference, f, statut, statut_display, l, prevue, cree]) => { const lignes = bcfLignes(l); const ht = lignes.reduce((s, x) => s + Number(x.total_ligne), 0); return { id, reference, fournisseur: f, fournisseur_nom: FOURN[f - 1].nom, statut, statut_display, lignes, nb_lignes: lignes.length, total_achat: String(ht), total_ht: String(ht), total_ttc: String(ht * 1.2), date_commande: iso(cree), date_creation: dt(cree), date_livraison_prevue: iso(prevue), date_confirmee_fournisseur: null, numero_confirmation_fournisseur: '', ref_fournisseur: '', note: '', note_bas_page: '', lock_version: 1, revision: 0, chantier_origine: null, chantier_origine_reference: null, motif_annulation: statut === 'annule' ? 'Rupture fournisseur' : '', est_entierement_recu: statut === 'recu', devise: 'MAD' }; });
const RECS = [
  [31, 'REC-202612-0031', 40, 'confirme', -2, 6], [30, 'REC-202612-0030', 38, 'confirme', -8, 7], [29, 'REC-202612-0029', 37, 'confirme', -12, 40], [32, 'REC-202612-0032', 41, 'brouillon', 0, 0], [28, 'REC-202611-0028', 38, 'annule', -30, 0],
].map(([id, reference, b, statut, d, total_recu]) => { const bc = BCF.find((x) => x.id === b); return { id, reference, bon_commande: b, bon_commande_reference: bc.reference, fournisseur_nom: bc.fournisseur_nom, statut, statut_display: ({ confirme: 'Confirmée', brouillon: 'Brouillon', annule: 'Annulée' })[statut], date_reception: iso(d), date_creation: dt(d), total_recu, reference_bl: `BL-${4400 + id}`, lignes: bc.lignes.map((l) => ({ id: l.id, ligne_commande: l.id, produit: l.produit, produit_nom: l.produit_nom, quantite: l.quantite_recue, quantite_recue: l.quantite_recue, quantite_appliquee: l.quantite_recue, numero_lot: '', numeros_serie: [], date_peremption: null })) }; });
Object.assign(PRODUITS[0], { quantite_en_commande: 120, bcf_sources_en_commande: [{ bon_commande_id: 41, reference: 'BCF-202612-0041', fournisseur_nom: 'SunPro Maroc', date_livraison_prevue: iso(4), quantite_restante: 120 }] });
const LOTS = [[9, 'LOT-DYN-2611', 6, 9, -20, null], [10, 'LOT-PYL-2608', 1, 3, -110, 45], [11, 'LOT-HUA-2606', 1, 4, -180, null], [6, 'LOT-DEY-2610', 4, 4, -60, null], [23, 'LOT-MC4-2609', 320, 500, -90, 400], [9, 'LOT-DYN-2503', 1, 6, -620, -15], [0, 'LOT-CS-2612', 120, 120, -5, null]]
  .map(([i, numero_lot, rest, recu, d, per], k) => ({ id: k + 1, produit: PR(i).id, produit_nom: PR(i).nom, numero_lot, quantite_restante: rest, quantite_recue: recu, date_reception: iso(d), date_peremption: per == null ? null : iso(per), est_perime: per != null && per < 0, perime: per != null && per < 0, jours_restants: per, emplacement: 1, emplacement_nom: 'Dépôt Casablanca', reference_reception: `REC-202612-00${20 + k}` }));
const CASIERS = [['P-01-01', 'P', 23], ['P-01-02', 'P', 21], ['P-02-01', 'P', 0], ['O-01-01', 'O', 3], ['O-01-02', 'O', 6], ['B-01-01', 'B', 9], ['B-01-02', 'B', 10], ['R-01-01', 'R', 0]]
  .map(([code, zone, i], k) => ({ id: 21 + k, code, zone, allee: code.split('-')[1], casier: code.split('-')[2], emplacement: 1, emplacement_nom: 'Dépôt Casablanca', categorie: null, categorie_nom: null, capacite: 100, actif: true, archived: false, affectations: [{ id: k + 1, bin: 21 + k, produit: PR(i).id, produit_nom: PR(i).nom, quantite: 3 + k * 4 }] }));
const SEUILS = CASIERS.slice(0, 5).map((c, k) => ({ id: k + 1, bin: c.id, bin_code: c.code, produit: c.affectations[0].produit, seuil: 10 + 5 * k, quantite_cible: k === 2 ? null : 40 + 10 * k, actif: true, created_at: dt(-20) }));
const SOUS = [0, 1, 3].map((k) => ({ seuil_id: k + 1, bin: CASIERS[k].id, bin_code: CASIERS[k].code, zone: CASIERS[k].zone, produit: CASIERS[k].affectations[0].produit, produit_nom: CASIERS[k].affectations[0].produit_nom, quantite_presente: CASIERS[k].affectations[0].quantite, seuil: SEUILS[k].seuil, quantite_cible: SEUILS[k].quantite_cible, quantite_a_transferer: 30, bin_source: 28, bin_source_code: 'R-01-01' }));
const TACHES = [['a_faire', 0], ['a_faire', 3], ['faite', 1]].map(([statut, k], i) => ({ id: i + 1, bin_source: 28, bin_source_code: 'R-01-01', bin_cible: CASIERS[k].id, bin_cible_code: CASIERS[k].code, produit: CASIERS[k].affectations[0].produit, produit_nom: CASIERS[k].affectations[0].produit_nom, quantite: 25 + i * 5, statut, created_at: dt(-i) }));
const VLIG = (vague) => [[23, 20, 8, 'P-01-01'], [21, 60, 0, 'P-01-02'], [3, 2, 0, 'O-01-01']].map(([i, q, pr, bin], k) => ({ id: vague * 10 + k, vague, produit: PR(i).id, produit_nom: PR(i).nom, produit_sku: PR(i).sku, quantite_demandee: q, quantite_prelevee: pr, reste_a_prelever: q - pr, bin: 21 + k, bin_code: bin, lot: null, numero_lot: '', installation: null, bon_commande: null, ordre_parcours: k + 1 }));
const VAGUES = [[14, 'VAG-2026-12-0007', 'lancee'], [15, 'VAG-2026-12-0008', 'brouillon'], [13, 'VAG-2026-12-0006', 'terminee']].map(([id, reference, statut]) => ({ id, reference, statut, mode_liberation: 'manuel', seuil_lignes: null, note: 'Chantiers de la semaine', date_lancement: statut === 'brouillon' ? null : dt(-1), date_cloture: statut === 'terminee' ? dt(0) : null, cree_par: 1, cree_par_username: 'directeur', nb_lignes: 3, lignes: VLIG(id).map((l) => statut === 'terminee' ? { ...l, quantite_prelevee: l.quantite_demandee, reste_a_prelever: 0 } : statut === 'brouillon' ? { ...l, quantite_prelevee: 0, reste_a_prelever: l.quantite_demandee } : l), created_at: dt(-1), updated_at: dt(0) }));
const PLANS = [['A', 30, -35], ['B', 90, -40], ['C', 180, null]].map(([classe_abc, frequence_jours, d], k) => ({ id: k + 1, classe_abc, frequence_jours, date_dernier_comptage: d == null ? null : iso(d), actif: true }));
const COCKPIT = {
  zones: [['P — Panneaux', 3, 2, 300, 62], ['O — Onduleurs', 2, 2, 40, 96], ['B — Batteries', 2, 2, 30, 40], ['R — Réserve', 1, 0, null, null]].map(([zone, nb_casiers, occupe, capacite, taux_pct]) => ({ zone, nb_casiers, occupe, capacite, taux_pct })),
  vagues: [{ id: 14, reference: 'VAG-2026-12-0007', reste_a_prelever: 74, quantite_demandee: 82, en_retard: true }], vagues_en_retard: 1,
  comptages_dus: PLANS.slice(0, 1), expeditions_du_jour: [{ transporteur: 'Camionnette TAQINOR', nb: 2 }, { transporteur: 'CTM Messagerie', nb: 1 }],
  lots_peremption: LOTS.filter((l) => l.jours_restants != null && l.jours_restants < 90), horizon_peremption_jours: 60,
};

// ------------------------------------------------------------------ routeur d'API
function json(route, body, status = 200) { return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }); }
const missing = new Set();
function handle(url, method) {
  const u = new URL(url);
  const p = u.pathname.replace(/^\/api\/django/, '').replace(/^\/api/, '');
  const q = u.searchParams;
  if (method !== 'GET') return { ok: true, id: 1 };
  if (/\/auth\/me\/?$/.test(p)) return USER;
  if (/maintenance-windows|\/onboarding\/tours|impersonation|messages-accueil|mes-entites/.test(p)) return [];
  let m;
  if (/^\/stock\/produits\/?$/.test(p)) return page(q.get('show_archived') === 'true' ? [] : PRODUITS);
  if ((m = p.match(/^\/stock\/produits\/(\d+)\/?$/))) return PRODUITS[+m[1] - 1] || PRODUITS[0];
  if ((m = p.match(/^\/stock\/produits\/(\d+)\/emplacements\/?$/))) return (PRODUITS[+m[1] - 1] || PRODUITS[0]).stock_par_emplacement;
  if ((m = p.match(/^\/stock\/produits\/(\d+)\/previsionnel\/?$/))) { const x = PRODUITS[+m[1] - 1]; return { produit_id: x.id, disponible: x.quantite_disponible, entrees_attendues: 120, sorties_attendues: x.quantite_reservee, solde_projete: x.quantite_disponible + 120, fiche_incomplete: false, timeline: [{ date: iso(4), type: 'entree', quantite: 120, reference: 'BCF-202612-0041', fournisseur_nom: 'SunPro Maroc', solde_projete: x.quantite_stock + 120 }, { date: null, type: 'sortie', quantite: -x.quantite_reservee, reference: null, fournisseur_nom: null, solde_projete: x.quantite_disponible + 120 }] }; }
  if (/^\/stock\/produits\/\d+\/utilise-dans\/?$/.test(p)) return { devis: [], leads: [], chantiers: [], nb_devis: 0, nb_leads: 0, nb_chantiers: 0 };
  if (/^\/stock\/produits\/\d+\/(prix-fournisseurs|casiers)\/?$/.test(p)) return [];
  if (/^\/stock\/produits\/a-reapprovisionner\/?$/.test(p)) { const r = PRODUITS.filter((x) => x.stock_bas).map((x) => ({ ...x, produit_id: x.id, produit_nom: x.nom, quantite_suggeree: x.quantite_suggeree || x.seuil_alerte })); return r; }
  if (/^\/stock\/produits\/previsions-reappro\/?$/.test(p)) return PRODUITS.filter((x) => x.stock_bas).slice(0, 5).map((x, i) => ({ produit_id: x.id, nom: x.nom, produit_nom: x.nom, sku: x.sku, quantite_stock: x.quantite_stock, stock_actuel: x.quantite_stock, seuil_alerte: x.seuil_alerte, conso_mensuelle: 4 + i, consommation_mensuelle_moy: 4 + i, consommation_moyenne: 4 + i, demande_devis: 2 + i, point_commande: x.seuil_alerte, quantite_suggeree: x.quantite_suggeree || 5, mois_couverture: 0.5 + i / 2, jours_restants: 12 + i * 5, fournisseur_nom: x.fournisseur_nom }));
  if (/^\/stock\/produits\/rotation\/?$/.test(p)) return PRODUITS.slice(0, 10).map((x, i) => ({ produit_id: x.id, nom: x.nom, produit_nom: x.nom, sku: x.sku, quantite_stock: x.quantite_stock, sorties: 30 - i * 3, quantite_sortie: 30 - i * 3, taux_rotation: 2.4 - i / 5, rotation: 2.4 - i / 5, jours_sans_mouvement: i * 14, dernier_mouvement: iso(-i * 14), derniere_sortie: i > 7 ? null : iso(-i * 14 - 1), valeur_stock: x.quantite_stock * Number(x.prix_achat), bucket: i > 7 ? 'immobile' : i > 4 ? 'lent' : 'rapide' }));
  if (/^\/stock\/produits\/expirant-bientot\/?$/.test(p)) return LOTS.filter((l) => l.jours_restants != null && l.jours_restants < 90).map((l) => ({ ...l, lot_id: l.id }));
  if (/^\/stock\/produits\/(pret-devis-ci|pret-devis-agricole|pret-devis-residentiel)\/?$/.test(p)) return sample(p.split('/')[3].replace(/-/g, '_'));
  if (/^\/stock\/panneau-par-defaut\/?$/.test(p)) return sample('panneau_par_defaut');
  if (/^\/stock\/categories\/?$/.test(p)) return page(CATS);
  if (/^\/stock\/marques\/?$/.test(p)) return page([...new Set(PRODUITS.map((x) => x.marque))].map((nom, i) => ({ id: i + 1, nom })));
  if (/^\/stock\/categories-fournisseur\/?$/.test(p)) return page([{ id: 1, nom: 'Matériel PV' }, { id: 2, nom: 'Électricité' }]);
  if (/^\/stock\/fournisseurs\/?$/.test(p)) return page(q.get('show_archived') === 'true' ? [] : FOURN);
  if (/^\/stock\/fournisseurs\/\d+\/performance\/?$/.test(p)) return { nb_bons: 6, total_achats_ht: '184300.00', fill_rate_pct: 94, avg_lead_time_days: 8, nb_retours: 1, return_rate_pct: 3 };
  if (/^\/stock\/mouvements\/?$/.test(p)) return page(q.get('produit') ? MVT.filter((x) => x.produit === +q.get('produit')) : MVT);
  if (/^\/stock\/emplacements\/?$/.test(p)) return page(EMPL);
  if (/^\/stock\/emplacements\/(suggestions-reappro|van-stock\/a-reapprovisionner)\/?$/.test(p)) return [{ produit_id: 11, produit_nom: PR(10).nom, emplacement_id: 2, emplacement_nom: EMPL[1].nom, quantite_actuelle: 0, seuil_min: 2, qte_suggere_transfert: 2, source_nom: 'Dépôt Casablanca' }];
  if (/^\/stock\/transferts\/?$/.test(p)) return page(TRANSF);
  if (/^\/stock\/bons-commande-fournisseur\/suggestions-consolidation\/?$/.test(p)) return [];
  if (/^\/stock\/bons-commande-fournisseur\/(en-retard)\/?$/.test(p)) return [BCF[1]];
  if (/^\/stock\/bons-commande-fournisseur\/(bcf-similaires|historique-prix|achats-hors-contrat)\/?$/.test(p)) return [];
  if ((m = p.match(/^\/stock\/bons-commande-fournisseur\/(\d+)\/?$/))) return BCF.find((x) => x.id === +m[1]) || BCF[0];
  if (/^\/stock\/bons-commande-fournisseur\/?$/.test(p)) return page(BCF);
  if ((m = p.match(/^\/stock\/receptions-fournisseur\/(\d+)\/?$/))) return RECS.find((x) => x.id === +m[1]) || RECS[0];
  if (/^\/stock\/receptions-fournisseur\/?$/.test(p)) return page(RECS);
  if (/^\/stock\/lots-entrepot\/?$/.test(p)) return page(LOTS);
  if (/^\/stock\/entrepot\/cockpit\/?$/.test(p)) return COCKPIT;
  if (/^\/stock\/entrepot\/alertes-surcapacite\/?$/.test(p)) return { zones: [] };
  if (/^\/stock\/entrepot\/productivite\/?$/.test(p)) return { operateurs: [], results: [] };
  if (/^\/stock\/entrepot\/pertes\/?$/.test(p)) return { par_motif: [], results: [] };
  if (/^\/stock\/vagues-picking\/?$/.test(p)) return page(VAGUES);
  if (/^\/stock\/plans-comptage-tournant\/?$/.test(p)) return page(PLANS);
  if (/^\/stock\/tache-retour\/?$/.test(p)) return { suggestions: [], results: [] };
  if (/^\/stock\/seuils-reappro-casier\/?$/.test(p)) return page(SEUILS);
  if (/^\/stock\/taches-reappro-interne\/?$/.test(p)) return page(TACHES);
  if (/^\/stock\/casiers-a-reapprovisionner\/?$/.test(p)) return { casiers: SOUS, taches_creees: 0 };
  if (/^\/stock\/reslotting-suggestions\/?$/.test(p)) return { suggestions: [], results: [] };
  if (/^\/installations\/bin-locations\/?$/.test(p)) return page(CASIERS);
  if (/^\/stock\/(fiches-techniques|profils-saisonniers|conditionnements)\/?$/.test(p)) return page([]);
  if (/assignable|users|utilisateurs/.test(p)) return [];
  if (/\/notifications\/.*(count|non-lues|unread)/.test(p)) return { count: 3, unread: 3, non_lues: 3 };
  if (/\/(apps|modules)\//.test(p)) return { apps: [], installed: [], results: [] };
  missing.add(`${method} ${p}`);
  return page([]);
}
function sample(n) {
  try { const s = JSON.parse(fs.readFileSync(path.join(HERE, `../../../../backend/django_core/apps/stock/contract_samples/${n}.json`), 'utf8')); return s.exemple ?? s; } catch { return {}; }
}

// ------------------------------------------------------------------ écrans
const D = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const T = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const bouton = (re) => async (pg) => { await pg.getByRole('button', { name: re }).first().click({ timeout: 5000 }); await pg.waitForTimeout(1500); };
const fiche = async (pg) => { const b = pg.getByRole('button', { name: /Fiche produit/ }).first(); if (await b.count()) { await b.scrollIntoViewIfNeeded(); await b.click({ timeout: 5000, force: true }); } else { await pg.getByRole('button', { name: /actions/i }).last().click({ timeout: 5000 }); await pg.getByRole('menuitem', { name: /Fiche produit/ }).click(); } await pg.getByRole('dialog').first().waitFor({ timeout: 5000 }); await pg.waitForTimeout(1500); };
const SCREENS = [
  { id: 'stock', v: 'bureau', url: '/stock' },
  { id: 'fiche-produit', v: 'bureau', url: '/stock', prep: fiche },
  { id: 'catalogue-sans-pilotage', v: 'bureau', url: '/stock', prep: async (pg) => { await pg.getByRole('button', { name: /^Pilotage/ }).click({ timeout: 5000 }); await pg.waitForTimeout(1500); } },
  { id: 'nouveau-produit', v: 'bureau', url: '/stock', prep: bouton(/nouveau produit/i) },
  { id: 'inventaire', v: 'bureau', url: '/stock', prep: bouton(/^inventaire$/i) },
  { id: 'transferer', v: 'bureau', url: '/stock', prep: bouton(/^transférer$/i) },
  { id: 'mouvements', v: 'bureau', url: '/stock/mouvements' },
  { id: 'fournisseurs', v: 'bureau', url: '/stock/fournisseurs' },
  { id: 'bons-commande', v: 'bureau', url: '/stock/bons-commande-fournisseur' },
  { id: 'bon-commande-dialogue', v: 'bureau', url: '/stock/bons-commande-fournisseur', prep: async (pg) => { await pg.getByText('BCF-202612-0041').first().click({ timeout: 5000 }); await pg.waitForTimeout(1500); } },
  { id: 'receptions', v: 'bureau', url: '/stock/receptions-fournisseur' },
  { id: 'lots-entrepot', v: 'bureau', url: '/stock/lots-entrepot' },
  { id: 'entrepot', v: 'bureau', url: '/stock/entrepot' },
  { id: 'scanner', v: 'bureau', url: '/stock/entrepot/scanner' },
  { id: 'picking', v: 'bureau', url: '/stock/entrepot/picking' },
  { id: 'casiers', v: 'bureau', url: '/stock/entrepot/casiers' },
  { id: 'stock', v: 'telephone', url: '/stock' },
  { id: 'fiche-produit', v: 'telephone', url: '/stock', prep: fiche },
  { id: 'mouvements', v: 'telephone', url: '/stock/mouvements' },
  { id: 'scanner', v: 'telephone', url: '/stock/entrepot/scanner' },
  { id: 'receptions', v: 'telephone', url: '/stock/receptions-fournisseur' },
];

const browser = await pw.chromium.launch({ args: ['--lang=fr-FR'] });
for (const s of SCREENS) {
  const name = `${PREFIX}-${s.id}-${s.v}`;
  if (ONLY && !ONLY.includes(s.id)) continue;
  const ctx = await browser.newContext({ ...(s.v === 'bureau' ? D : T), locale: 'fr-FR' });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1'); localStorage.setItem('taqinor:gps:consent', '1'); } catch { /* */ }
  });
  const pg = await ctx.newPage();
  const logs = [];
  pg.on('console', (m) => { if (m.type() === 'error') logs.push(`console: ${m.text().slice(0, 420)}`); });
  pg.on('pageerror', (e) => logs.push(`pageerror: ${String(e).slice(0, 200)}`));
  await pg.route((u) => /^\/api\//.test(u.pathname), (route) => { const req = route.request(); return json(route, handle(req.url(), req.method())); });
  await pg.goto(BASE + s.url, { waitUntil: 'domcontentloaded' });
  await pg.waitForTimeout(4000);
  if (s.prep) { try { await s.prep(pg); } catch (e) { logs.unshift(`PREP ÉCHOUÉ: ${String(e).slice(0, 200)}`); } }
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(HERE, `${name}.png`) });
  // Mesures : boutons visibles dans la fenêtre, ordonnée de la première ligne utile, débordement horizontal.
  const m = await pg.evaluate(() => {
    const root = document.querySelector('[role="dialog"]') || document.querySelector('main') || document.body;
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(e).visibility !== 'hidden'; };
    const row = [...root.querySelectorAll('tbody tr, [data-row], li')].find((e) => e.getBoundingClientRect().height > 0);
    const ic = [...document.querySelectorAll('[aria-label*="Fiche produit"]')].find((e) => e.getBoundingClientRect().height > 0); const lig = ic && (ic.closest('tr') || ic.closest('li, article'));
    return { catalogue1: lig ? Math.round(lig.getBoundingClientRect().top) : null, boutons: [...root.querySelectorAll('button, [role="button"]')].filter(vis).length, ligne1: row ? Math.round(row.getBoundingClientRect().top) : null, largeur: document.documentElement.scrollWidth, hauteur: Math.max(root.scrollHeight, document.documentElement.scrollHeight), champs: [...root.querySelectorAll('input, select, textarea, [role="combobox"]')].filter(vis).length };
  });
  console.log(name, pg.url().replace(BASE, ''), JSON.stringify(m), logs.length ? `\n   ${logs.slice(0, 4).join('\n   ')}` : '');
  await ctx.close();
}
console.log('NON INTERCEPTÉS (servis vides) :', [...missing].join(' | '));
await browser.close();
