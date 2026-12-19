// Captures « avant » du module Chantiers (L5), SANS serveur réel : toutes les requêtes /api/** sont
// interceptées par page.route et servies avec des données d'exemple en français (société TAQINOR).
//   cd frontend && npx vite --port 5199 --host 127.0.0.1 &     (serveur de dev Vite)
//   node docs/audits/l5-chantiers/captures/capture.mjs          (ONLY=chantiers-liste,ma-journee pour un sous-ensemble)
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
  role: 'admin', menu_tier: 'admin', role_legacy: 'admin', role_nom: 'Directeur', permissions: ['chantiers_voir', 'crm_creer', 'crm_export', 'crm_gerer', 'crm_modifier', 'crm_supprimer', 'crm_voir', 'devis_gerer', 'devis_voir', 'installation_export', 'installation_gerer', 'installation_modifier', 'installation_voir', 'installations_modifier', 'installations_voir', 'intervention_gerer', 'parametres_modifier', 'parametres_voir', 'reporting_export', 'reporting_voir', 'roles_gerer', 'sav_creer', 'sav_export', 'sav_gerer', 'sav_voir', 'stock_creer', 'stock_export', 'stock_modifier', 'stock_supprimer', 'stock_voir', 'users_gerer', 'users_voir', 'ventes_creer', 'ventes_export', 'ventes_modifier', 'ventes_supprimer', 'ventes_valider', 'ventes_voir'],
  modules_desactives: [], must_change_password: false, is_staff: true, is_superuser: true,
  company: { id: 1, nom: 'TAQINOR' }, company_nom: 'TAQINOR', langue_interface: 'fr', portee: 'interne',
};
const TECHS = [
  { id: 11, nom: 'Hamza Idrissi', username: 'hamza.idrissi' }, { id: 12, nom: 'Youssef El Amrani', username: 'youssef.elamrani' },
  { id: 13, nom: 'Salma Ouazzani', username: 'salma.ouazzani' }, { id: 14, nom: 'Karim Tazi', username: 'karim.tazi' },
];
const C = [
  // id, ref, client, statut, kWc, type, ville, pose(j), tech, checklist%, étape
  [101, 'CHT-202612-0101', 'Villa Bennani — Casablanca', 'signe', 6.5, 'residentiel', 'Casablanca', null, null, 0],
  [102, 'CHT-202612-0102', 'Ferme Ait Lahcen — Pompage', 'materiel_commande', 11, 'pompage', 'Berrechid', 9, 12, 0],
  [103, 'CHT-202612-0103', 'Usine Atlas Plast — 120 kWc', 'planifie', 120, 'industriel', 'Mohammedia', 6, 11, 10],
  [104, 'CHT-202612-0104', 'Riad Fassi — Fès', 'en_cours', 4.4, 'residentiel', 'Fès', 0, 13, 55],
  [105, 'CHT-202612-0105', 'Hôtel Al Kasbah — Marrakech', 'en_cours', 48, 'commercial', 'Marrakech', -2, 11, 70],
  [106, 'CHT-202612-0106', 'Villa Chraibi — Rabat', 'installe', 8.2, 'residentiel', 'Rabat', -8, 14, 92],
  [107, 'CHT-202612-0107', 'Coopérative Agdal — Pompage solaire', 'installe', 15, 'pompage', 'Meknès', -10, 12, 88],
  [108, 'CHT-202612-0108', 'Clinique Ibn Sina — Tanger', 'receptionne', 30, 'commercial', 'Tanger', -20, 13, 100],
  [109, 'CHT-202612-0109', 'Villa Alaoui — Agadir', 'receptionne', 5.5, 'residentiel', 'Agadir', -25, 14, 100],
  [110, 'CHT-202611-0098', 'Minoterie Doukkala — 250 kWc', 'cloture', 250, 'industriel', 'El Jadida', -60, 11, 100],
  [111, 'CHT-202612-0111', 'Villa Sekkat — Casablanca', 'planifie', 7.1, 'residentiel', 'Casablanca', 3, 13, 20],
  [112, 'CHT-202612-0112', 'Domaine Zniber — Pompage', 'signe', 22, 'pompage', 'Meknès', null, null, 0],
];
const TECH_BY = Object.fromEntries(TECHS.map((t) => [t.id, t]));
const CHANTIERS = C.map(([id, reference, client_nom, statut, kwc, type, ville, pose, tech, pct]) => ({
  id, reference, client_nom, client: 200 + id, lead: 300 + id, lead_nom: client_nom,
  statut, statut_display: ({ signe: 'Signé', materiel_commande: 'Matériel commandé', planifie: 'Planifié', en_cours: 'En cours', installe: 'Installé', receptionne: 'Réceptionné', cloture: 'Clôturé' })[statut],
  statut_canonique: statut, statut_ordre: ['signe', 'materiel_commande', 'planifie', 'en_cours', 'installe', 'receptionne', 'cloture'].indexOf(statut),
  type_installation: type, type_installation_display: ({ residentiel: 'Résidentiel', commercial: 'Commerce', industriel: 'Industrie', pompage: 'Pompage agricole' })[type],
  puissance_kwc: kwc, puissance_installee_kwc: kwc, nb_panneaux: Math.round(kwc * 1000 / 550),
  site_ville: ville, site_adresse: `${10 + id % 40}, rue des Orangers, ${ville}`, gps_lat: '33.573100', gps_lng: '-7.589800',
  date_signature: iso(-40), date_pose_prevue: pose == null ? null : iso(pose), date_pose_reelle: statut === 'installe' || statut === 'receptionne' || statut === 'cloture' ? iso(pose ?? -5) : null,
  technicien_responsable: tech, technicien_nom: tech ? TECH_BY[tech].nom : '',
  checklist_completion: pct, nb_interventions: pose == null ? 0 : 2, interventions: [],
  est_parc: ['receptionne', 'cloture'].includes(statut), parc_garantie_etat: ['receptionne', 'cloture'].includes(statut) ? 'ok' : null,
  annule: false, motif_annulation: '', cloture_verrouillee: statut === 'cloture',
  devis: 500 + id, devis_reference: `DEV-2026-${String(id).padStart(4, '0')}`,
  raccordement: 'monophase', raccordement_display: 'Monophasé', regime_8221: 'declaration', regime_suggere: 'declaration',
  dossier_statut: 'en_cours', dossier_8221_resume: { source: 'saisie_chantier', statut: 'en_cours' },
  notes: '', date_creation: dt(-40), date_modification: dt(-1), created_by: 1, etape: 1, calepinage: null,
  avertissements_cloture: null, divergence_devis: null,
}));
const TYPES_INT = ['pose', 'visite_technique', 'raccordement', 'maintenance'];
const INTERV = [];
CHANTIERS.filter((c) => c.date_pose_prevue).forEach((c, k) => {
  [['visite_technique', -3, 'terminee'], ['pose', c.statut === 'planifie' || c.statut === 'materiel_commande' ? 0 : -1, c.statut === 'planifie' || c.statut === 'materiel_commande' ? 'a_preparer' : 'terminee']].forEach(([type, off, st], j) => {
    const baseOff = (new Date(c.date_pose_prevue) - new Date(iso(0))) / 864e5;
    const d = type === 'pose' ? baseOff : baseOff - 3;
    INTERV.push({
      id: 900 + k * 2 + j, installation: c.id, installation_reference: c.reference, client_nom: c.client_nom, site_ville: c.site_ville,
      type_intervention: type, type_intervention_display: type === 'pose' ? 'Pose' : 'Visite technique',
      statut: st, statut_display: st === 'terminee' ? 'Terminée' : 'À préparer', statut_ordre: st === 'terminee' ? 4 : 0, fenetre_debut: type === 'pose' ? '08:00' : '14:00', fenetre_fin: type === 'pose' ? '13:00' : '16:00',
      date_prevue: iso(d), heure_debut: type === 'pose' ? '08:00' : '14:00', heure_fin: type === 'pose' ? '13:00' : '16:00', fenetre_debut: undefined, date_debut: dt(d, 8), date_fin: dt(d, 17),
      technicien: c.technicien_responsable, technicien_nom: c.technicien_nom, equipe_noms: c.technicien_nom ? [c.technicien_nom, 'Karim Tazi'] : [],
      camionnette: 1, camionnette_nom: 'Camionnette Renault Master', gps_lat: '33.573100', gps_lng: '-7.589800', description: `${type === 'pose' ? 'Pose des panneaux et onduleur' : 'Relevé de toiture et photos'} — ${c.client_nom}`,
      notes: '', duree_estimee_h: 8, priorite: 'normale',
    });
  });
});
// Ajoute des interventions aujourd'hui pour « Ma journée »
[[104, 0, '08:00', 'sur_site'], [105, 0, '13:30', 'prete'], [111, 0, '16:00', 'a_preparer']].forEach(([cid, off, h, st], i) => {
  const c = CHANTIERS.find((x) => x.id === cid);
  INTERV.push({
    id: 950 + i, installation: cid, installation_reference: c.reference, client_nom: c.client_nom, site_ville: c.site_ville,
    type_intervention: 'pose', type_intervention_display: 'Pose', statut: st, statut_display: ({ sur_site: 'Sur site', prete: 'Prête', a_preparer: 'À préparer' })[st], statut_ordre: ({ sur_site: 3, prete: 1, a_preparer: 0 })[st], fenetre_debut: h, fenetre_fin: String(parseInt(h) + 3).padStart(2, '0') + ':00',
    date_prevue: iso(off), heure_debut: h, heure_fin: '17:00', date_debut: dt(off, parseInt(h)), date_fin: dt(off, 17),
    technicien: 11, technicien_nom: 'Hamza Idrissi', equipe_noms: ['Hamza Idrissi', 'Karim Tazi'], camionnette: 1, camionnette_nom: 'Camionnette Renault Master',
    gps_lat: '33.573100', gps_lng: '-7.589800', site_adresse: c.site_adresse, telephone_client: '06 61 23 45 67', description: 'Pose structure + panneaux, câblage DC', notes: '', priorite: 'normale',
  });
});
CHANTIERS.forEach((c) => { c.interventions = INTERV.filter((i) => i.installation === c.id); c.nb_interventions = c.interventions.length; });

const page = (results) => ({ count: results.length, next: null, previous: null, results });
const CHECKLIST = [
  ['Visite technique réalisée', true], ['Structure de fixation posée', true], ['Panneaux posés et câblés (DC)', true],
  ['Onduleur installé et paramétré', false], ['Protections AC/DC et mise à la terre', false], ['Essais de mise en service', false],
  ['Photos avant / après', false], ['Bon de livraison signé par le client', false],
].map(([libelle, fait], i) => ({ id: 70 + i, libelle, label: libelle, fait, coche: fait, ordre: i + 1, etape: libelle, requis: true, photo_requise: i === 6, serial_requis: i === 3 }));
const PRODUITS = [
  [34, 'PAN-550', 'Panneau Canadian Solar 550 Wc', true, 12, 12, 0], [51, 'OND-HUA-5', 'Onduleur Huawei SUN2000 5 kW', true, 1, 1, 0],
  [60, 'COF-ACDC', 'Coffret de protection AC/DC', false, 1, 0, 1], [61, 'STR-AL', 'Structure aluminium toiture inclinée (kit)', false, 3, 3, 0],
  [62, 'CAB-6', 'Câble solaire 6 mm² (rouleau 100 m)', false, 2, 0, 2],
];
const APPRO = (id) => {
  const c = CHANTIERS.find((x) => x.id === id) || CHANTIERS[0];
  return {
    installation: c.id, reference: c.reference, statut: c.statut,
    resume: { nb_lignes: 5, nb_manques: 2, nb_en_commande: 1, nb_recues: 3, pret_a_poser: false, raisons: ['2 articles en manque', 'Date de pose non fixée'] },
    lignes: PRODUITS.map(([pid, sku, des, serie, requis, sorti, manque]) => ({
      produit_id: pid, sku, designation: des, serie_attendue: serie, requis, deja_sorti: sorti, reserve_chantier: requis - sorti - manque, stock_total: 40, reserve_autres: 4, disponible: 36,
      en_commande_brouillon: 0, en_commande_envoye: manque ? manque : 0, recu: sorti, manque: manque === 2 ? 2 : 0, fournisseur_id: 2, fournisseur_nom: 'SunPro Maroc',
    })),
    bons_commande: [{ id: 41, reference: 'BCF-202612-0041', fournisseur_nom: 'SunPro Maroc', statut: 'envoye', statut_display: 'Envoyé', date_prevue: iso(4), lignes: [] }],
    demandes_achat: [{ id: 1, reference: 'DA-202612-0007', statut: 'soumise', statut_display: 'Soumise', objet: 'Câble et coffret' }], reservations: [],
  };
};
const DA = [
  [1, 'DA-202612-0007', 'Câble et coffret — Villa Bennani', 101, 'soumise', 'Soumise'], [2, 'DA-202612-0006', 'Panneaux 550 Wc — Atlas Plast', 103, 'approuvee', 'Approuvée'],
  [3, 'DA-202612-0005', 'Pompe immergée + variateur — Ferme Ait Lahcen', 102, 'commandee', 'Commandée'], [4, 'DA-202612-0004', 'Onduleurs Huawei 5 kW', 111, 'brouillon', 'Brouillon'],
  [5, 'DA-202611-0031', 'Structure aluminium — Hôtel Al Kasbah', 105, 'refusee', 'Refusée'],
].map(([id, reference, objet, chantier, statut, statut_display]) => ({
  id, reference, objet, chantier, chantier_reference: CHANTIERS.find((c) => c.id === chantier)?.reference, statut, statut_display, a_revoir_v2: false, diff_v2: {},
  demandeur_nom: 'Hamza Idrissi', date_creation: dt(-id), date_besoin: iso(3 + id), montant_estime: 18000 * id, total_estime: 18000 * id,
  lignes: [{ id: id * 10, produit: 34, designation: 'Panneau 550 Wc', quantite: '10.00', prix_estime: '1450.00' }],
}));
const EQUIPES = [
  { id: 1, nom: 'Équipe A — Casablanca', membres: [11, 14], membres_noms: ['Hamza Idrissi', 'Karim Tazi'], chef: 11, actif: true },
  { id: 2, nom: 'Équipe B — Nord', membres: [12, 13], membres_noms: ['Youssef El Amrani', 'Salma Ouazzani'], chef: 12, actif: true },
];
const PHOTO = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><g fill="#0f172a" opacity=".85">' + Array.from({ length: 12 }, (_, i) => `<rect x="${60 + (i % 4) * 130}" y="${120 + Math.floor(i / 4) * 100}" width="120" height="90"/>`).join('') + '</g></svg>');

// ------------------------------------------------------------------ routeur d'API
const ME_PATHS = /\/auth\/me\/?$/;
function json(route, body, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}
const missing = new Set();
function handle(url, method) {
  const u = new URL(url);
  const p = u.pathname.replace(/^\/api\/django/, '').replace(/^\/api/, '');
  const q = u.searchParams;
  if (method !== 'GET') return { ok: true, id: 1 };
  if (ME_PATHS.test(p)) return USER;
  if (/maintenance-windows|\/onboarding\/tours|impersonation|messages-accueil|mes-entites/.test(p)) return [];
  let m;
  if ((m = p.match(/^\/installations\/chantiers\/(\d+)\/approvisionnement\/?$/))) return APPRO(+m[1]);
  if ((m = p.match(/^\/installations\/chantiers\/(\d+)\/checklist\/?$/))) return { items: CHECKLIST, results: CHECKLIST, completion: 25, template: { id: 1, nom: 'Résidentiel standard' } };
  if ((m = p.match(/^\/installations\/chantiers\/(\d+)\/historique\/?$/))) return ([
    { id: 1, type: 'statut', body: 'Statut passé à « Planifié »', auteur_nom: 'Reda Benjelloun', date_creation: dt(-3), created_at: dt(-3) },
    { id: 2, type: 'note', body: 'Client joint, toiture accessible par l’escalier extérieur.', auteur_nom: 'Hamza Idrissi', date_creation: dt(-5), created_at: dt(-5) },
    { id: 3, type: 'creation', body: 'Chantier créé depuis le devis', auteur_nom: 'Reda Benjelloun', date_creation: dt(-40), created_at: dt(-40) }]);
  if ((m = p.match(/^\/installations\/chantiers\/(\d+)\/etapes\/?$/))) return { etapes: ['Signé', 'Matériel', 'Planifié', 'Pose', 'Installé', 'Réceptionné', 'Clôturé'].map((n, i) => ({ cle: `e${i}`, nom: n, label: n, ordre: i, atteinte: i < 3, courante: i === 3, gates: [] })), results: [] };
  if ((m = p.match(/^\/installations\/chantiers\/(\d+)\/(cout|besoin-materiel|reserves|pack-remise|recette|recette-pompage|plan-pose)\/?$/))) {
    if (m[2] === 'cout') return { total_cout: 82000, marge: 0.24, lignes: [] };
    if (m[2] === 'reserves') return { reserves: [], results: [] };
    return { lignes: [], results: [] };
  }
  if ((m = p.match(/^\/installations\/chantiers\/(\d+)\/?$/))) return CHANTIERS.find((c) => c.id === +m[1]) || CHANTIERS[0];
  if (/^\/installations\/chantiers\/gantt\/?$/.test(p)) return { chantiers: CHANTIERS.filter((c) => c.date_pose_prevue).map((c) => ({ id: c.id, reference: c.reference, client_nom: c.client_nom, debut: c.date_pose_prevue, fin: c.date_pose_prevue, statut: c.statut })), results: [] };
  if (/^\/installations\/chantiers\/a-facturer\/?$/.test(p)) return page([]);
  if (/^\/installations\/chantiers\/regime-suggestion\/?$/.test(p)) return { regime: 'declaration' };
  if (/^\/installations\/chantiers\/?$/.test(p)) {
    let r = CHANTIERS;
    if (q.get('annule') === 'true') r = [];
    return page(r);
  }
  if (/^\/installations\/interventions\/calendrier\/?$/.test(p)) return TECHS.map((t) => ({ technicien: { id: t.id, nom: t.nom }, interventions: INTERV.filter((i) => i.technicien === t.id && i.date_prevue >= (q.get('date_from') || '0') && i.date_prevue <= (q.get('date_to') || '9')) }));
  if (/^\/installations\/interventions\/ma-tournee\/?$/.test(p)) return { date: iso(0), stops: INTERV.filter((i) => i.date_prevue === iso(0)).map((i) => ({ ...i, itineraire_url: 'https://maps.google.com' })) };
  if (/^\/installations\/interventions\/plan-de-charge\/?$/.test(p)) return { capacite_heures: 40, jours_ouvres: 5, techniciens: TECHS.map((t, i) => ({ technicien_id: t.id, nom: t.nom, capacite_heures: 40, charge_pct: [85, 55, 100, 30][i], affecte_count: 3 - (i % 2), sur_reservation: i === 2, technicien: t.id, technicien_nom: t.nom, jours: Array.from({ length: 7 }, (_, d) => ({ date: iso(d), heures: [8, 4, 0, 8, 6, 0, 0][(d + i) % 7], interventions: 1 })) })), results: [] };
  if (/^\/installations\/interventions\/(conflits-affectation|nivellement-charge|overage-review)\/?$/.test(p)) return { conflits: [], propositions: [], results: [] };
  if (/^\/installations\/interventions\/planning-camionnettes\/?$/.test(p)) return { camionnettes: [{ id: 1, nom: 'Camionnette Renault Master', jours: [] }], results: [] };
  if ((m = p.match(/^\/installations\/interventions\/(\d+)\/?$/))) return INTERV.find((i) => i.id === +m[1]) || INTERV[0];
  if ((m = p.match(/^\/installations\/interventions\/(\d+)\/(photos|memos|serials|reserves|historique|photo-qa)\/?$/))) return m[2] === 'historique' ? [] : m[2] === 'photos'
    ? page(['Avant', 'Structure', 'Panneaux'].map((s, i) => ({ id: i + 1, url: PHOTO, fichier: PHOTO, slot: s, phase: 'avant', date_creation: dt(0) }))) : page([]);
  if ((m = p.match(/^\/installations\/interventions\/(\d+)\/(preparation|safety|tool-return|consommation|crew-time|fiche|code|lien-client|lien-rapport)\/?$/))) return { lignes: [], materiel: [], outils: [], items: [], results: [], statut: 'a_preparer' };
  if (/^\/installations\/interventions\/?$/.test(p)) return page(INTERV);
  if (/^\/installations\/types-intervention\/?$/.test(p)) return page(TYPES_INT.map((t, i) => ({ id: i + 1, code: t, nom: t, libelle: t, actif: true })));
  if (/^\/installations\/(consignes-securite|shotlist-slots|checklist-etapes|checklist-templates|etapes-chantier)\/?$/.test(p)) return page([]);
  if (/^\/installations\/meteo\/?$/.test(p)) return { jours: [], results: [], resume: 'Ciel dégagé, 24 °C' };
  if (/^\/installations\/equipes\/?$/.test(p)) return page(EQUIPES);
  if (/^\/installations\/camionnettes\/?$/.test(p)) return page([{ id: 1, nom: 'Camionnette Renault Master', immatriculation: '12345-A-6', actif: true }]);
  if (/^\/installations\/demandes-achat\/?$/.test(p)) return page(DA);
  if (/^\/installations\/demandes-achat\//.test(p)) return page([]);
  if (/^\/installations\/(commandes-cadre|appels-commande|contrats-prix-fournisseur|approbations-bcf|seuils-approbation-bcf|receptions-non-facturees)\/?/.test(p)) return page([]);
  if (/^\/installations\/.*(a-faire|alertes|compteurs|stats|kpi)/.test(p)) return {};
  if (/^\/stock\/(produits|fournisseurs)\/?$/.test(p)) return page(PRODUITS.map(([id, sku, nom]) => ({ id, sku, nom, designation: nom, reference: sku, stock_total: 40, fournisseur_nom: 'SunPro Maroc' })));
  if (/bons-commande|bcf/.test(p)) return page([{ id: 41, reference: 'BCF-202612-0041', fournisseur_nom: 'SunPro Maroc', statut: 'envoye', statut_display: 'Envoyé', date_prevue: iso(4), total_ttc: 64200, date_creation: dt(-2) }]);
  if (/assignable|users|techniciens/.test(p)) return TECHS.map((t) => ({ ...t, first_name: t.nom.split(' ')[0], last_name: t.nom.split(' ').slice(1).join(' '), full_name: t.nom, nom_complet: t.nom }));
  if (/\/notifications\/.*(count|non-lues|unread)/.test(p)) return { count: 3, unread: 3, non_lues: 3 };
  if (/\/(apps|modules)\//.test(p)) return { apps: [], installed: [], results: [] };
  missing.add(`${method} ${p}`);
  return page([]);
}

// ------------------------------------------------------------------ écrans
const D = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const T = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const SCREENS = [
  { id: 'chantiers-liste', v: 'bureau', url: '/chantiers', prep: async (pg) => { await tryClick(pg, /liste/i); } },
  { id: 'chantiers-kanban', v: 'bureau', url: '/chantiers', prep: async (pg) => { await tryClick(pg, /kanban|tableau/i); } },
  { id: 'chantier-fiche', v: 'bureau', url: '/chantiers?id=104', full: true },
  { id: 'planification', v: 'bureau', url: '/planification' },
  { id: 'interventions', v: 'bureau', url: '/interventions' },
  { id: 'intervention-fiche', v: 'bureau', url: '/interventions?id=950' },
  { id: 'approvisionnement', v: 'bureau', url: '/chantiers/approvisionnement' },
  { id: 'demandes-achat', v: 'bureau', url: '/chantiers/demandes-achat' },
  { id: 'parc', v: 'bureau', url: '/parc' },
  { id: 'ma-journee', v: 'telephone', url: '/ma-journee' },
  { id: 'intervention-fiche', v: 'telephone', url: '/interventions?id=950' },
  { id: 'chantiers-liste', v: 'telephone', url: '/chantiers' },
  { id: 'chantier-fiche', v: 'telephone', url: '/chantiers?id=104', full: true },
];
async function tryClick(pg, re) {
  const cand = [pg.getByRole('tab', { name: re }), pg.getByRole('button', { name: re }), pg.getByRole('radio', { name: re }), pg.getByText(re).first()];
  for (const c of cand) {
    try { if (await c.first().isVisible({ timeout: 800 })) { await c.first().click({ timeout: 1500 }); await pg.waitForTimeout(800); return true; } } catch { /* suivant */ }
  }
  return false;
}

const browser = await pw.chromium.launch();
const OUT = HERE;
const summary = [];
for (const s of SCREENS) {
  const name = `${PREFIX}-${s.id}-${s.v}`;
  if (ONLY && !ONLY.includes(s.id)) continue;
  const ctx = await browser.newContext(s.v === 'bureau' ? D : T);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1');
      localStorage.setItem('taqinor:gps:consent', '1');
    } catch { /* */ }
  });
  const pg = await ctx.newPage();
  const logs = [];
  pg.on('console', (m) => { if (m.type() === 'error') logs.push(`console: ${m.text().slice(0, 160)}`); });
  pg.on('pageerror', (e) => logs.push(`pageerror: ${String(e).slice(0, 160)}`));
  await pg.route((u) => /^\/api\//.test(u.pathname), (route) => {
    const req = route.request();
    return json(route, handle(req.url(), req.method()));
  });
  await pg.goto(BASE + s.url, { waitUntil: 'domcontentloaded' });
  await pg.waitForTimeout(3500);
  if (s.prep) await s.prep(pg);
  await pg.waitForTimeout(800);
  const file = path.join(OUT, `${name}.png`);
  await pg.screenshot({ path: file, fullPage: false });
  if (s.full) await pg.screenshot({ path: path.join(OUT, `${name}-pleine.png`), fullPage: true });
  summary.push({ name, url: pg.url().replace(BASE, ''), errs: logs.slice(0, 4) });
  console.log(name, '→', pg.url().replace(BASE, ''), logs.length ? `\n   ${logs.slice(0, 4).join('\n   ')}` : '');
  await ctx.close();
}
console.log('NON INTERCEPTÉS (servis vides) :', [...missing].join(' | '));
await browser.close();
