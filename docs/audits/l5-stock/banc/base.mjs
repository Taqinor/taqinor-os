// Banc de capture du Stock L5 — les données de la TABLE DE VÉRITÉ (amelioration/A2-HARMONISATION.md, partie A),
// servies à la place du serveur, dans la forme des sérialiseurs d'apps/stock. Ce sont des EXEMPLES.
export const MAINTENANT = '2026-12-28T08:40:00+01:00'
const jour = (d, h = '09:00') => `2026-12-${String(d).padStart(2, '0')}T${h}:00+01:00`
export const page = (results) => ({ count: results.length, next: null, previous: null, results })

const DROITS = ['stock_magasin', 'prix_vente_voir', 'achats_commander', 'achats_receptionner', 'achats_payer', 'stock_mouvement', 'stock_creer', 'stock_export', 'stock_modifier',
  'stock_supprimer', 'stock_voir', 'prix_achat_voir', 'catalogue_prix_modifier', 'installations_voir', 'installation_voir', 'equipement_voir', 'roles_gerer', 'parametres_voir', 'parametres_modifier']
const personne = (id, prenom, role, role_nom, permissions) => ({
  id, username: prenom.toLowerCase(), email: `${prenom.toLowerCase()}@taqinor.ma`, first_name: prenom, last_name: '', role, menu_tier: role, role_legacy: role,
  role_nom, permissions, modules_desactives: [], must_change_password: false, company: { id: 1, nom: 'TAQINOR' }, company_nom: 'TAQINOR', langue_interface: 'fr', portee: 'interne',
})
export const PERSONNES = {
  reda: personne(1, 'Reda', 'admin', 'Directeur', DROITS),
  omar: personne(2, 'Omar', 'normal', 'Magasinier', ['stock_voir', 'stock_magasin', 'stock_mouvement', 'achats_receptionner', 'installation_voir']),
  youssef: personne(3, 'Youssef', 'normal', 'Technicien', ['stock_voir', 'installation_voir']),
}
export const LIEUX = [[1, 'Dépôt principal', true], [2, 'Camionnette Hamza', false], [3, 'Camionnette Karim', false], [4, 'Camionnette Youssef', false]]
  .map(([id, nom, is_principal], ordre) => ({ id, nom, is_principal, ordre, archived: false, type_proprietaire: 'interne', tiers_nom: '' }))
export const FOURNISSEURS = [[1, 'Atlas Solaire', 5], [2, 'Électro Casa', 2], [3, 'Métal Toiture', 4], [4, 'Pompes du Sud', 7]]
  .map(([id, nom, delai]) => ({ id, nom, delai_livraison_jours: delai, email: 'ventes@exemple.ma', telephone: '0522000000', is_archived: false }))
const GENRES = [[1, 'Panneaux', 'panneau'], [2, 'Onduleurs', 'onduleur'], [3, 'Batteries', 'batterie'], [4, 'Variateurs', 'variateur'], [5, 'Protection', null], [6, 'Câbles', null], [7, 'Structures', null], [8, 'Pompes', 'pompe']]
export const CATEGORIES = GENRES.map(([id, nom, type_equipement], ordre) => ({ id, nom, type_equipement, ordre, description: '' }))
// nom, court, sku, allée, fournisseur, catégorie, unité, [dépôt, Hamza, Karim], promis, seuil, en route, prix d'achat
const A = [
  ['Panneau Jinko Tiger Neo 710 Wc', 'Panneau Jinko 710 Wc', 'PAN-JK-710', 'A1', 1, 1, 'u', [112, 12, 24], 96, 40, 72, 1390],
  ['Onduleur réseau Huawei 6 kW', 'Onduleur Huawei 6 kW', 'OND-HW-6K', 'B', 1, 2, 'u', [5, 0, 0], 4, 3, 0, 7850],
  ['Onduleur hybride Deye 12 kW', 'Onduleur Deye 12 kW', 'OND-DY-12K', 'B', 1, 2, 'u', [3, 0, 0], 1, 2, 2, 24700],
  ['Batterie Dyness 5,12 kWh', 'Batterie Dyness 5,12 kWh', 'BAT-DN-5K', 'B', 1, 3, 'u', [8, 0, 0], 6, 4, 0, 9900],
  ['Variateur VEICHI 5,5 kW', 'Variateur VEICHI 5,5 kW', 'VAR-VE-55', 'B', 4, 4, 'u', [3, 0, 0], 1, 1, 0, 3100],
  ['Coffret AC 63 A', 'Coffret AC 63 A', 'COF-AC-63', 'B', 2, 5, 'u', [0, 0, 0], 2, 4, 0, 620],
  ['Coffret DC 2 entrées', 'Coffret DC 2 entrées', 'COF-DC-2', 'B', 2, 5, 'u', [9, 0, 0], 3, 4, 0, 540],
  ['Câble solaire 6 mm² noir', 'Câble 6 mm² noir', 'CAB-6N', 'C', 2, 6, 'm', [600, 40, 0], 480, 300, 0, 8.5],
  ['Connecteur MC4, la paire', 'Connecteur MC4', 'CON-MC4', 'C', null, 6, 'u', [280, 0, 40], 120, 100, 0, 14],
  ['Rail aluminium 4,20 m', 'Rail aluminium 4,20 m', 'STR-R42', 'A2', null, 7, 'u', [204, 6, 0], 84, 60, 0, 95],
  ['Crochet de toit pour tuile', 'Crochet pour tuile', 'FIX-TUI', 'A2', 3, 7, 'u', [260, 0, 0], 140, 150, 200, 12],
  ['Pompe immergée OSP 7,5 CV', 'Pompe OSP 7,5 CV', 'PMP-OSP-75', 'C', 4, 8, 'u', [1, 0, 0], 1, 1, 1, 8900],
]
export const PRODUITS = A.map(([nom, nom_court, sku, allee, f, c, unite, lieux, promis, seuil, route, achat], i) => {
  const total = lieux.reduce((s, n) => s + n, 0)
  const rangement = `allée ${allee}` // servi par le serveur, lu dans les casiers
  return {
    id: i + 1, nom, nom_court, sku, rangement, unite: unite === 'm' ? 2 : 1, unite_stock: unite, unite_stock_display: unite, marque: '', description: '', garantie: '', image_url: null, is_archived: false,
    categorie: CATEGORIES[c - 1], fournisseur: f ? FOURNISSEURS[f - 1] : null, fournisseur_nom: f ? FOURNISSEURS[f - 1].nom : null,
    quantite_stock: total, quantite_reservee: promis, quantite_disponible: total - promis, quantite_en_commande: route, quantite_en_route: route, quantite_en_brouillon: 0, quantite_mise_de_cote: 0, seuil_alerte: seuil,
    etat_stock: total - promis >= seuil && !(total - promis === seuil && route) ? 'bon' : route ? 'bas_en_route' : 'a_commander',
    prix_achat: String(achat), prix_vente: String(Math.round(achat * 1.3)), tva: '20.00',
    stock_par_emplacement: lieux.map((quantite, k) => ({ emplacement_id: LIEUX[k].id, emplacement_nom: LIEUX[k].nom, is_principal: k === 0, quantite })),
  }
})
export const produit = (sku) => PRODUITS.find((p) => p.sku === sku)
export { jour }

/* Réponses communes ; `undefined` = à l'écran de répondre (banc/ecrans/<Nom>.mjs), sinon liste vide signalée. */
export function reponseCommune(p, q, qui) {
  if (/^\/auth\/me\/?$/.test(p)) return PERSONNES[qui]
  if (/^\/stock\/produits\/?$/.test(p)) {
    const s = (q.get('search') || '').toLowerCase()
    return page(q.get('show_archived') === 'true' ? [] : PRODUITS.filter((x) => !s || `${x.nom} ${x.sku}`.toLowerCase().includes(s)))
  }
  const m = p.match(/^\/stock\/produits\/(\d+)\/(emplacements\/)?$/)
  if (m) return m[2] ? PRODUITS[+m[1] - 1]?.stock_par_emplacement : PRODUITS[+m[1] - 1]
  if (/^\/stock\/emplacements\/?$/.test(p)) return page(LIEUX)
  if (/^\/stock\/fournisseurs\/?$/.test(p)) return page(FOURNISSEURS)
  if (/^\/stock\/categories\/?$/.test(p)) return page(CATEGORIES)
  if (/maintenance-windows|\/onboarding\/tours|impersonation|messages-accueil|mes-entites|assignable/.test(p)) return []
  return undefined
}
