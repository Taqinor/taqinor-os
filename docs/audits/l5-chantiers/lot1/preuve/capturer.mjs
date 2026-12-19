// Outil de preuve du lot 1 : rend l'écran RÉEL à la taille exacte de sa maquette, avec les données d'exemple de la
// maquette (Villa Bennani, CHT-202612-0101), SANS serveur réel (toutes les routes /api/* sont interceptées).
//   cd frontend && npx vite --port 5199 --host 127.0.0.1 &
//   node docs/audits/l5-chantiers/lot1/preuve/capturer.mjs                      (Fiche, trois profils)
//   ECRAN=Fiche PROFILS=directeur,technicien BASE=http://127.0.0.1:5199 node .../capturer.mjs
// Sorties (dans ce dossier) : <Ecran>-reel[-profil].png et <Ecran>-paire[-profil].png (maquette | réel).
// Les réponses des routes neuves viennent des contrats backend/django_core/apps/installations/contract_samples/.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = createRequire('/usr/lib/node_modules/')('playwright'); }
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../../..');
const SAMPLES = path.join(ROOT, 'backend/django_core/apps/installations/contract_samples');
const MAQ = path.join(ROOT, 'docs/audits/l5-chantiers/maquettes/captures');
const BASE = process.env.BASE || 'http://127.0.0.1:5199';
const ECRAN = process.env.ECRAN || 'Fiche';
const PROFILS = (process.env.PROFILS || 'directeur,commercial,technicien').split(',');

// ------------------------------------------------------------------ écrans (taille = celle de la maquette)
const ECRANS = {
  Fiche: { url: '/chantiers?id=101', w: 1440, h: 900, attend: (pg) => pg.getByRole('dialog').first().waitFor({ timeout: 15000 }) },
  Chantiers: { url: '/chantiers', w: 1440, h: 900, attend: (pg) => pg.getByText('CHT-202612-0101').first().waitFor({ timeout: 15000 }) },
  // ACHT1311 — vue « Aujourd'hui » (maquette Main).
  Main: { url: '/chantiers/aujourdhui', w: 1440, h: 900, attend: (pg) => pg.getByRole('heading', { name: 'À régler maintenant' }).first().waitFor({ timeout: 15000 }) },
  Materiel: { url: '/chantiers/materiel', w: 1440, h: 900, attend: (pg) => pg.getByText('À commander maintenant').first().waitFor({ timeout: 15000 }) },
  // ACHT1331 — vue « Planning » de la semaine (contrat chantiers_planning_semaine).
  Planning: { url: '/planification', w: 1440, h: 900, attend: (pg) => pg.getByText('Semaine du 21 décembre').first().waitFor({ timeout: 15000 }) },
  // ACHT1341 — téléphone « Ma journée » : tactile mobile (CDP), arrêt et `demain` du contrat ma_tournee_journee.
  TelJournee: {
    url: '/ma-journee', w: 390, h: 844, attend: (pg) => pg.getByText('Usine Atlas Plast').first().waitFor({ timeout: 15000 }),
    avant: async (pg) => {
      const cdp = await pg.context().newCDPSession(pg);
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Casablanca' });
    },
    routes: (p, P) => {
      if (/\/auth\/me\/?$/.test(p)) {
        return [200, {
          id: 11, username: P.username, email: `${P.username}@taqinor.ma`, first_name: 'Hamza', last_name: 'Idrissi', role: P.role,
          menu_tier: P.role, role_legacy: P.role, role_nom: P.role_nom, permissions: P.permissions, modules_desactives: [],
          must_change_password: false, is_staff: false, is_superuser: false, company: { id: 1, nom: 'TAQINOR' }, company_nom: 'TAQINOR',
          langue_interface: 'fr', portee: 'interne',
        }];
      }
      if (/^\/installations\/interventions\/ma-tournee\/?$/.test(p)) {
        const ex = contrat('ma_tournee_journee');
        return [200, { ...ex, stops: ex.stops.map((s) => ({
          installation: 12, installation_reference: 'CH-2026-0012', client_nom: 'Usine Atlas Plast', site_ville: 'Mohammedia',
          type_intervention: 'pose', statut: 'sur_site', priorite: 'normale', date_prevue: ex.date, gps_consentement: 'actif',
          depart_depot_le: `${ex.date}T07:30:00+01:00`, arrivee_site_le: `${ex.date}T08:12:00+01:00`, contact_site_telephone: '+212 5 23 00 00 00', ...s,
        })) }];
      }
      if (/mon-consentement/.test(p)) return [200, { statut: 'actif' }];
      if (/meteo/.test(p)) return [200, null];
      return null;
    },
  },
  // ACHT1371 — page PUBLIQUE à jeton : téléphone tactile, AUCUN utilisateur connecté (/auth/me → 401).
  TelClient: { url: '/intervention/JETON-DEMO', w: 390, h: 844, mobile: true, anonyme: true, attend: (pg) => pg.getByText('Les étapes').first().waitFor({ timeout: 15000 }) },
  // ACHT1380 — vue tablette « Réception avec le client » (maquette Reception, 1180 × 820).
  Reception: { url: '/chantiers/reception?id=101', w: 1180, h: 820, attend: (pg) => pg.getByRole('heading', { name: 'Signature de la réception' }).first().waitFor({ timeout: 15000 }) },
};
// ACHT1361 — téléphone « Fin de journée » : même journée que TelJournee, ouverte par le bouton « Fin de journée ».
ECRANS.TelPhotos = {
  ...ECRANS.TelJournee,
  attend: async (pg) => {
    await ECRANS.TelJournee.attend(pg);
    await pg.getByRole('button', { name: 'Fin de journée' }).click();
    await pg.getByRole('heading', { name: 'Fin de journée' }).waitFor({ timeout: 15000 });
  },
};
  // ACHT1350 — téléphone « Sur le toit » : 390×844, écran tactile.
ECRANS.TelIntervention = { url: '/ma-journee/sur-le-toit/31', w: 390, h: 844, tactile: true, attend: (pg) => pg.getByText('Prendre la photo suivante').first().waitFor({ timeout: 15000 }) };
// Fiche — geste : la fin du fil charge la page suivante (« Devis signé » doit apparaître).
ECRANS.Fiche.geste = async (pg) => {
  await pg.getByRole('button', { name: /entrées? plus anciennes?/ }).click();
  const devis = pg.getByText('Devis signé : chantier créé tout seul');
  await devis.waitFor({ timeout: 10000 });
  await devis.scrollIntoViewIfNeeded();
};
// Fiche telle que le serveur d'aujourd'hui la sert : le détail SANS les clés pas encore servies
// (entete, frise, etape_rang, etape_total, equipe_pose, client_site, resume_materiel). Paire avec la maquette Fiche.
ECRANS.FicheMinimale = {
  ...ECRANS.Fiche, maquette: 'Fiche',
  sansCles: ['entete', 'frise', 'etape_rang', 'etape_total', 'equipe_pose', 'client_site', 'resume_materiel'],
};
// fin-ecrans — TelClient : en route (ETA servie), panne serveur (500) et lien expiré (404). Paires avec la maquette TelClient.
const telIntervention = /^\/public\/installations\/intervention\/[^/]+\/?$/;
ECRANS.TelClientRoute = {
  ...ECRANS.TelClient, maquette: 'TelClient',
  routes: (p) => (telIntervention.test(p) ? [200, {
    statut: 'en_route', statut_display: 'En route', technicien_nom: 'Hamza I.', technicien_avatar_url: null,
    fenetre_debut: null, fenetre_fin: null, date_prevue: '2026-12-23', distance_km: 4.2, eta_minutes: 12,
    site_ville: 'Casablanca', suivi_client: contrat('chantier_suivi_client'),
  }] : null),
};
ECRANS.TelClientPanne = {
  ...ECRANS.TelClient, maquette: 'TelClient',
  routes: (p) => (telIntervention.test(p) ? [500, { detail: 'Erreur' }] : null),
  attend: (pg) => pg.getByText('Un souci de notre côté', { exact: true }).waitFor({ timeout: 15000 }),
};
ECRANS.TelClientExpire = {
  ...ECRANS.TelClient, maquette: 'TelClient',
  routes: (p) => (telIntervention.test(p) ? [404, { detail: 'Lien invalide ou expiré.' }] : null),
  attend: (pg) => pg.getByText("Ce lien n'est plus valide").waitFor({ timeout: 15000 }),
};
// fin-ecrans — Réception : geste = « Faire signer » ouvre la fenêtre « 1 sur 2 » ; ReceptionSignee = acte pv_reception
// signé (signe_le / signataire_nom, forme du contrat acte_contractuel), geste = « Lever » demande confirmation.
ECRANS.Reception.geste = async (pg) => {
  await pg.getByRole('button', { name: 'Faire signer la réception' }).click();
  await pg.getByRole('alertdialog').waitFor({ timeout: 10000 });
};
ECRANS.ReceptionSignee = {
  ...ECRANS.Reception, maquette: 'Reception',
  routes: (p, P) => {
    if (/^\/documents\/chantiers\/101\/contrats\/?$/.test(p)) {
      const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend/django_core/apps/documents/contract_samples/dossier_contractuel.json'), 'utf8')).exemple;
      return [200, { ...d, actes: d.actes.map((a) => (a.type === 'pv_reception'
        ? { ...a, statut: 'signe', signe_le: '2026-12-23', signataire_nom: 'Omar Chraibi', peut_emettre: false, peut_signer: false, peut_modifier: false, peut_rouvrir: false } : a)) }];
    }
    return ECRANS.Reception.routes ? ECRANS.Reception.routes(p, P) : null;
  },
  ecrit: (...a) => (ECRANS.Reception.ecrit ? ECRANS.Reception.ecrit(...a) : null),
  geste: async (pg) => {
    await pg.getByRole('button', { name: 'Lever' }).first().click();
    await pg.getByRole('alertdialog', { name: 'Lever cette réserve ?' }).waitFor({ timeout: 10000 });
  },
};
// rejeu-front — variantes de refus : le serveur dit non, l'écran doit le dire (jamais un faux succès).
// TelPhotosRefus : le changement de statut de l'intervention 31 répond 409 (C8).
ECRANS.TelPhotosRefus = {
  ...ECRANS.TelPhotos, maquette: 'TelPhotos',
  ecrit: (p, method) => ((method === 'PATCH' || method === 'POST') && /^\/installations\/interventions\/31\/(statut\/?|status\/?)?$/.test(p)
    ? [409, { detail: 'Transition de statut refusée par le serveur.' }] : null),
};
// TelInterventionSansChecklist : la checklist du chantier 12 répond 404 au technicien (C7).
ECRANS.TelInterventionSansChecklist = {
  ...ECRANS.TelIntervention, maquette: 'TelIntervention',
  routes: (p) => (/^\/installations\/chantiers\/12\/checklist\/?$/.test(p) ? [404, { detail: 'Introuvable.' }] : null),
  attend: (pg) => pg.getByText(/non accessible avec votre profil/).first().waitFor({ timeout: 15000 }),
};
// ReceptionTropTot : chantier 101 servi à l'étape « Planifié » ; l'écran refuse la réception et dit pourquoi.
ECRANS.ReceptionTropTot = {
  ...ECRANS.Reception, maquette: 'Reception',
  routes: (p, P) => {
    if (/^\/installations\/chantiers\/101\/?$/.test(p)) {
      return [200, { ...BASE_CHANTIER, ...contrat('chantier_pret_a_poser', P.detail), statut: 'planifie', statut_display: 'Planifié', statut_canonique: 'planifie' }];
    }
    return ECRANS.Reception.routes ? ECRANS.Reception.routes(p, P) : null;
  },
  ecrit: (...a) => (ECRANS.Reception.ecrit ? ECRANS.Reception.ecrit(...a) : null),
  attend: (pg) => pg.getByText(/La réception n'est pas encore possible/).first().waitFor({ timeout: 15000 }),
  geste: undefined,
};
const ecran = ECRANS[ECRAN];
if (!ecran) { console.error(`Écran inconnu « ${ECRAN} » (connus : ${Object.keys(ECRANS).join(', ')})`); process.exit(2); }

// ------------------------------------------------------------------ contrats
const contrat = (nom, cle = 'exemple') => JSON.parse(fs.readFileSync(path.join(SAMPLES, `${nom}.json`), 'utf8'))[cle];

// Lane fix-reception — Réception : les réserves sont TENUES comme le serveur les tient (départ : les
// réserves de l'exemple recette_ci, forme reserves_contrat) ; « Ajouter » allonge la liste, « Lever »
// la lève : l'écran relit et MONTRE la réserve ajoutée. pack-remise n'a pas d'exemple de contrat :
// pièces aux libellés de services.assemble_handover_pieces (forme type/libelle/reference/present/
// obligatoire/detail), état « non persisté » ; les présences sont celles de l'instrument, rien de plus.
const RESERVES_RECEPTION = { liste: null, prochain: 1000 };
const reservesReception = () => (RESERVES_RECEPTION.liste ??= contrat('recette_ci').reserves.map((r) => ({ ...r })));
if (ECRANS.Reception) {
  ECRANS.Reception.routes = (p) => {
    if (/^\/installations\/chantiers\/101\/reserves\/?$/.test(p)) return [200, reservesReception()];
    if (/^\/installations\/chantiers\/101\/pack-remise\/?$/.test(p)) {
      return [200, { installation: 101, reference: null, complet: false, persiste: false, pieces: [
        { type: 'as_built', libelle: 'Dossier as-built / schéma unifilaire', reference: null, present: true, obligatoire: true, detail: '' },
        { type: 'datasheets', libelle: 'Fiches techniques des équipements', reference: null, present: true, obligatoire: false, detail: '' },
        { type: 'garanties', libelle: 'Garanties matériel & production', reference: null, present: true, obligatoire: true, detail: '' },
        { type: 'commissioning', libelle: 'Certificat de recette IEC 62446-1', reference: null, present: true, obligatoire: true, detail: '' },
        { type: 'dossier_8221', libelle: 'Dossier réglementaire loi 82-21', reference: null, present: false, obligatoire: true, detail: '' },
        { type: 'monitoring', libelle: 'Accès monitoring / application', reference: null, present: false, obligatoire: false, detail: '' },
      ] }];
    }
    return null;
  };
  ECRANS.Reception.ecrit = (p, method, corps) => {
    if (method === 'POST' && /^\/installations\/chantiers\/101\/reserves\/?$/.test(p)) {
      const r = { id: RESERVES_RECEPTION.prochain++, description: String(corps?.description ?? ''), origine: corps?.origine ?? 'recette',
        bloquante: !!corps?.bloquante, date_echeance: corps?.date_echeance ?? null, responsable: corps?.responsable ?? '', statut: 'ouverte', levee_le: null };
      reservesReception().push(r);
      return [201, r];
    }
    const lever = p.match(/^\/installations\/chantiers\/101\/reserves\/(\d+)\/lever\/?$/);
    if (method === 'POST' && lever) {
      const r = reservesReception().find((x) => x.id === Number(lever[1]));
      if (r) { r.statut = 'levee'; r.levee_le = '2026-12-23'; return [200, r]; }
    }
    return null;
  };
}

// fin-ecrans — Matériel en technicien : le serveur sert la réponse réduite `{date, a_charger}` (variante
// exemple_technicien du contrat) ; l'écran s'attend sur la liste à charger, commune aux deux réponses.
ECRANS.Materiel.attend = (pg) => pg.getByRole('heading', { name: 'À charger demain matin' }).first().waitFor({ timeout: 15000 });
ECRANS.Materiel.routes = (p, P) => (P.role === 'technicien' && /^\/installations\/chantiers\/materiel\/?$/.test(p)
  ? [200, contrat('chantiers_materiel', 'exemple_technicien')] : null);

// fin-ecrans — Planning : hauteur de document mesurée (tient dans 900 px ?) puis dialogue « Planifier la pose » ouvert (marge du titre).
ECRANS.Planning.geste = async (pg) => {
  console.log(`  docH : ${await pg.evaluate(() => document.documentElement.scrollHeight)}`);
  if (process.env.MENU) { await pg.getByText('Autres vues').click(); await pg.getByRole('button', { name: 'Camionnettes' }).waitFor({ timeout: 5000 }); return; }
  await pg.getByRole('button', { name: 'Planifier', exact: true }).first().click();
  await pg.getByRole('dialog').waitFor({ timeout: 5000 });
};
// ------------------------------------------------------------------ profils
const PERMS_BASE = ['chantiers_voir', 'installation_voir', 'installations_voir'];
const PROFIL = {
  directeur: {
    role: 'admin', role_nom: 'Directeur', username: 'directeur', superuser: true,
    permissions: [...PERMS_BASE, 'installation_gerer', 'installation_modifier', 'installations_modifier', 'intervention_gerer', 'ventes_voir', 'ventes_modifier', 'devis_voir', 'devis_gerer', 'stock_voir', 'parametres_voir', 'crm_voir'],
    detail: 'exemple', argent: 'exemple', fil: 'exemple', synthese: 'exemple',
  },
  commercial: {
    role: 'commercial', role_nom: 'Commercial', username: 'salma.ouazzani', superuser: false,
    permissions: [...PERMS_BASE, 'ventes_voir', 'devis_voir', 'crm_voir'],
    detail: 'exemple', argent: 'exemple_sans_cout_pour_non_directeur', fil: 'exemple', synthese: 'exemple',
  },
  technicien: {
    role: 'technicien', role_nom: 'Technicien', username: 'hamza.idrissi', superuser: false,
    permissions: [...PERMS_BASE, 'intervention_gerer'],
    detail: 'exemple_technicien_sans_ventes', argent: null, fil: 'exemple_technicien', synthese: 'exemple_sans_droit_ventes',
  },
};
// Matériel : le directeur de la maquette a le droit d'acheter (bouton « Préparer la commande »).
if (ECRAN === 'Materiel') PROFIL.directeur.permissions.push('achats_commander');
if (ECRAN === 'Main') PROFIL.directeur.permissions.push('achats_commander'); // « Commander les manques » ouvre « Préparer la commande » comme sur Matériel

const BASE_CHANTIER = {
  id: 101, reference: 'CHT-202612-0101', client_nom: 'Villa Bennani — Casablanca', client: 301, lead_nom: 'Villa Bennani — Casablanca',
  statut: 'planifie', statut_display: 'Planifié', statut_canonique: 'planifie', statut_ordre: 2,
  type_installation: 'residentiel', type_installation_display: 'Résidentiel', puissance_kwc: 6.96, nb_panneaux: 12,
  site_ville: 'Casablanca', site_adresse: '14, rue des Orangers, Californie, Casablanca',
  date_pose_prevue: '2026-12-23', date_pose_reelle: null, technicien_responsable: 11, technicien_nom: 'Hamza Idrissi',
  checklist_completion: 0, nb_interventions: 2, interventions: [], est_parc: false, annule: false, motif_annulation: '',
  cloture_verrouillee: false, devis_reference: 'DEV-202611-0148', raccordement: 'monophase', raccordement_display: 'Monophasé',
  regime_8221: 'declaration', dossier_statut: 'en_cours', notes: '', date_creation: '2026-12-01T18:02:00+01:00',
  avertissements_cloture: null, divergence_devis: null, calepinage: null,
};

// ACHT1301 — « Tous les chantiers » : les chantiers de la maquette, chacun sur une variante du contrat
// chantiers_liste_carte (seuls nom, ville, étape et identifiants changent ; aucun champ de carte inventé).
const CARTES_MAQUETTE = [
  [111, 'Villa El Amrani', 'Témara', 'signe', 'exemple_equipe_a_choisir_sans_materiel'],
  [112, 'Boulangerie Nour', 'Salé', 'signe', 'exemple_equipe_a_choisir_sans_materiel'],
  [113, 'Ferme Aït Lahcen', 'Berrechid', 'materiel_commande', 'exemple_manque'],
  [101, 'Villa Bennani', 'Casablanca', 'planifie', 'exemple'],
  [102, 'Villa Idrissi', 'Mohammedia', 'planifie', 'exemple'],
  [103, 'Riad Fassi', 'Fès', 'planifie', 'exemple_manque'],
  [104, 'Hôtel Al Kasbah', 'Marrakech', 'en_cours', 'exemple_en_retard'],
  [105, 'Usine Atlas Plast', 'Mohammedia', 'en_cours', 'exemple'],
  [106, 'Villa Chraibi', 'Rabat', 'installe', 'exemple'],
  [107, 'Coopérative Agdal', 'Meknès', 'installe', 'exemple'],
  [108, 'Villa Tazi', 'Casablanca', 'receptionne', 'exemple'],
  [109, 'École Al Manar', 'Kénitra', 'receptionne', 'exemple'],
].map(([id, nom, ville, statut, variante]) => ({
  ...BASE_CHANTIER, ...contrat('chantiers_liste_carte', variante), id, client_nom: nom, lead_nom: nom, ville, site_ville: ville,
  statut, statut_canonique: statut, reference: `CHT-202612-0${id}`,
}));
// ACHT1350 — champs de l'intervention 31 (sérialiseur existant) et réponses de ses routes existantes.
const INTERVENTION_31 = {
  installation: 12, installation_reference: 'CHT-202612-0012', client_nom: 'Usine Atlas Plast', type_intervention_display: 'Pose',
  statut: 'sur_site', arrivee_site_le: '2026-12-18T08:12:00', arrivee_gps_lat: 33.6861, arrivee_gps_lng: -7.3833,
};
const SAFETY_31 = {
  signe: true, signe_par_nom: 'Hamza Idrissi', signe_le: '2026-12-18T08:20:00+01:00',
  items: [['harnais', 'Harnais'], ['ligne_vie', 'Ligne de vie'], ['balisage', 'Balisage']].map(([cle, libelle]) => ({ cle, libelle, coche: true })),
};
const VIGNETTE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#6b7280"/></svg>')}`;
const PHOTOS_31 = {
  groupes: {
    pendant: [['fixations', 'Fixations'], ['etancheite', 'Étanchéité'], ['cablage', 'Câblage'], ['coffret', 'Coffret ouvert'], ['onduleur', 'Onduleur'], ['etiquettes', 'Étiquettes'], ['reperage', 'Repérage']]
      .map(([cle, libelle], i) => ({ cle, libelle, obligatoire: i < 6, photos: i < 5 ? [{ id: i + 1, url: VIGNETTE, filename: `${cle}.jpg` }] : [] })),
  },
  autres: [],
};
const CHECKLIST_12 = { completion: 100, items: Array.from({ length: 11 }, (_, i) => ({ cle: `c${i}`, libelle: `Point ${i + 1}`, fait: true })) };

// Fiche : entrée la plus ancienne du fil de la maquette (Fiche.dc.html, « Mar. 1er 18:02 »), servie en page 2.
const FIL_PAGE_2 = {
  id: 'creation-1', genre: 'creation', date_heure: '2026-12-01T18:02:00+01:00', titre: 'Devis signé : chantier créé tout seul',
  detail: 'DEV-202611-0148 · le matériel et le plan de pose viennent du devis · vendu par Salma', auteur: null, lien: null,
};
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const page = (results) => ({ count: results.length, next: null, previous: null, results });

function routeur(profil, vides) {
  const P = PROFIL[profil];
  return (url, method, corps = null) => {
    const p = new URL(url).pathname.replace(/^\/api\/django/, '').replace(/^\/api/, '');
    if (method !== 'GET' && ecran.ecrit) { const r = ecran.ecrit(p, method, corps); if (r) return r; }
    if (method !== 'GET') return [200, { ok: true, id: 1 }];
    if (ecran.routes) { const r = ecran.routes(p, P); if (r) return r; }
    if (ecran.anonyme && /\/auth\/me\/?$/.test(p)) return [401, { detail: 'Non authentifié.' }];
    if (/^\/public\/installations\/intervention\/[^/]+\/?$/.test(p)) {
      return [200, {
        statut: 'planifiee', statut_display: 'Planifiée', technicien_nom: 'Hamza I.', technicien_avatar_url: null,
        fenetre_debut: '2026-12-23T08:00:00+00:00', fenetre_fin: '2026-12-23T09:00:00+00:00', date_prevue: '2026-12-23',
        distance_km: null, eta_minutes: null, site_ville: 'Casablanca', suivi_client: contrat('chantier_suivi_client'),
      }];
    }
    if (/\/auth\/me\/?$/.test(p)) {
      return [200, {
        id: 1, username: P.username, email: `${P.username}@taqinor.ma`, first_name: 'Reda', last_name: 'Benjelloun', role: P.role,
        menu_tier: P.superuser ? 'admin' : P.role, role_legacy: P.role, role_nom: P.role_nom, permissions: P.permissions,
        modules_desactives: [], must_change_password: false, is_staff: P.superuser, is_superuser: P.superuser,
        company: { id: 1, nom: 'TAQINOR' }, company_nom: 'TAQINOR', langue_interface: 'fr', portee: 'interne',
      }];
    }
    if (/maintenance-windows|\/onboarding\/tours|impersonation|messages-accueil|mes-entites/.test(p)) return [200, []];
    if (/^\/installations\/chantiers\/planning-semaine\/?$/.test(p)) return [200, contrat('chantiers_planning_semaine')];
    if (/^\/installations\/chantiers\/synthese\/?$/.test(p)) return [200, contrat('chantiers_synthese', P.synthese)];
    if (/^\/installations\/chantiers\/aujourdhui\/?$/.test(p)) {
      // ACHT1311 — même exemple ; sans droit ventes, la clé a_encaisser n'est pas servie (ACHT1310).
      const d = contrat('chantiers_aujourdhui', 'exemple');
      if (P.synthese !== 'exemple') delete d.synthese.a_encaisser;
      return [200, d];
    }
    if (/^\/installations\/chantiers\/materiel\/?$/.test(p)) return [200, contrat('chantiers_materiel')];
    if (/^\/installations\/chantiers\/101\/argent\/?$/.test(p)) {
      return P.argent ? [200, contrat('chantier_argent', P.argent)] : [403, { detail: 'Vous n’avez pas accès aux montants de ce chantier.' }];
    }
    if (/^\/installations\/chantiers\/101\/suivi-client\/?$/.test(p)) return [200, contrat('chantier_suivi_client')];
    if (/^\/installations\/chantiers\/101\/fil\/?$/.test(p)) {
      // Page 2 du fil : le contrat ne sert que la page 1 ; la suite reprend l'entrée la plus ancienne de la maquette.
      if (new URL(url).searchParams.get('page') === '2') return [200, { ...contrat('chantier_fil', P.fil), entrees: [FIL_PAGE_2], suite: 0, page: 2 }];
      return [200, contrat('chantier_fil', P.fil)];
    }
    // ACHT1380 — Réception : recette (contrat recette_ci) et dossier contractuel (contrat documents/dossier_contractuel).
    if (/^\/installations\/chantiers\/101\/recette\/?$/.test(p)) return [200, contrat('recette_ci')];
    if (/^\/documents\/chantiers\/101\/contrats\/?$/.test(p)) {
      return [200, JSON.parse(fs.readFileSync(path.join(ROOT, 'backend/django_core/apps/documents/contract_samples/dossier_contractuel.json'), 'utf8')).exemple];
    }
    if (/^\/installations\/chantiers\/101\/historique\/?$/.test(p)) { vides.add(`GET ${p}`); return [200, []]; }
    if (/^\/installations\/chantiers\/101\/(approvisionnement|checklist|historique|etapes|cout|besoin-materiel|reserves|plan-pose)\/?$/.test(p)) {
      vides.add(`GET ${p}`); return [200, { lignes: [], items: [], results: [], reserves: [] }];
    }
    if (/^\/installations\/chantiers\/101\/?$/.test(p)) {
      const d = { ...BASE_CHANTIER, ...contrat('chantier_pret_a_poser', P.detail) };
      (ecran.sansCles || []).forEach((k) => delete d[k]);
      return [200, d];
    }
    if (ECRAN === 'Chantiers' && /^\/installations\/chantiers\/?$/.test(p)) return [200, page(CARTES_MAQUETTE)];
    if (/^\/installations\/chantiers\/?$/.test(p)) return [200, page([BASE_CHANTIER])];
    // ACHT1350 — arrêt du jour (contrat ma_tournee_journee + champs de l'intervention existante) et ses gestes.
    if (/^\/installations\/interventions\/ma-tournee\/?$/.test(p)) {
      const t = contrat('ma_tournee_journee');
      return [200, { ...t, stops: t.stops.map((s, i) => (i ? s : { ...s, ...INTERVENTION_31 })) }];
    }
    if (/^\/installations\/gps-consentements\/mon-consentement\/?$/.test(p)) return [200, { statut: 'actif' }];
    if (/^\/installations\/interventions\/31\/safety\/?$/.test(p)) return [200, SAFETY_31];
    if (/^\/installations\/interventions\/31\/photos\/?$/.test(p)) return [200, PHOTOS_31];
    // fix-tel — formes servies : listes nues (séries, mémos, réserves, retour d'outils), lien du compte rendu.
    if (/^\/installations\/interventions\/\d+\/(serials|memos|reserves|tool-return)\/?$/.test(p)) return [200, []];
    if (/^\/installations\/interventions\/\d+\/lien-rapport\/?$/.test(p)) return [200, { url: 'https://exemple.invalid/rapport/JETON-DEMO' }];
    if (/^\/installations\/chantiers\/12\/checklist\/?$/.test(p)) return [200, CHECKLIST_12];
    // Formes réelles du serveur : /crm/assignable-users/ sert first_name (crm/views.py) ;
    // calendrier (views/intervention.py) et historique (views/installation.py) sont
    // pagination_class=None, donc une liste nue, jamais {count, results}.
    if (/^\/crm\/assignable-users\/?$/.test(p)) {
      return [200, [{ id: 11, username: 'hamza.idrissi', first_name: 'Hamza', last_name: 'Idrissi' }, { id: 12, username: 'karim.benali', first_name: 'Karim', last_name: 'Benali' }]];
    }
    if (/^\/installations\/interventions\/calendrier\/?$/.test(p)) return [200, []];
    if (/^\/installations\/chantiers\/\d+\/historique\/?$/.test(p)) return [200, []];
    if (/assignable|users|techniciens/.test(p)) return [200, [{ id: 11, nom: 'Hamza Idrissi', username: 'hamza.idrissi', full_name: 'Hamza Idrissi' }]];
    if (/\/notifications\/.*(count|non-lues|unread)/.test(p)) return [200, { count: 0, unread: 0, non_lues: 0 }];
    vides.add(`GET ${p}`);
    return [200, page([])];
  };
}

// ------------------------------------------------------------------ rendu
const b64 = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
const browser = await pw.chromium.launch();
let echecs = 0;
for (const profil of PROFILS) {
  if (!PROFIL[profil]) { console.error(`Profil inconnu : ${profil}`); echecs++; continue; }
  const suffixe = profil === 'directeur' ? '' : `-${profil}`;
  const ctx = await browser.newContext({ viewport: { width: ecran.w, height: ecran.h }, deviceScaleFactor: 1, ...((ecran.tactile || ecran.mobile) ? { hasTouch: true, isMobile: true, timezoneId: 'Africa/Casablanca' } : {}) });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1');
      localStorage.setItem('taqinor:gps:consent', '1');
    } catch { /* */ }
  });
  // ACHT1301 — l'écran Chantiers s'ouvre sur la vue par étape (choix mémorisé de la page).
  if (ECRAN === 'Chantiers') await ctx.addInitScript(() => { try { localStorage.setItem('taqinor.chantiers.view', 'etape'); } catch { /* */ } });
  const pg = await ctx.newPage();
  if (ecran.avant) await ecran.avant(pg);
  const erreurs = [];
  const vides = new Set();
  // Le seul refus attendu : `argent` en 403 pour un profil sans droit ventes
  // (contrat chantier_argent). Le navigateur le journalise comme ressource en
  // échec ; ce n'est pas une erreur de l'écran. Tout autre échec reste compté.
  const refusAttendu = (url) => !PROFIL[profil]?.argent && /\/installations\/chantiers\/\d+\/argent\/?(\?|$)/.test(url || '');
  pg.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (/Failed to load resource/.test(m.text()) && refusAttendu(m.location()?.url)) return;
    erreurs.push(`console: ${m.text().slice(0, 200)} ${m.location()?.url || ''}`);
  });
  pg.on('pageerror', (e) => erreurs.push(`pageerror: ${String(e).slice(0, 200)}`));
  const rep = routeur(profil, vides);
  await pg.route((u) => /^\/api\//.test(u.pathname), (route) => {
    let corps = null;
    try { corps = JSON.parse(route.request().postData() || 'null'); } catch { corps = null; }
    const [status, body] = rep(route.request().url(), route.request().method(), corps);
    return json(route, body, status);
  });
  await pg.goto(BASE + ecran.url, { waitUntil: 'domcontentloaded' });
  try { await ecran.attend(pg); } catch { erreurs.push('écran non apparu dans les 15 s'); }
  await pg.waitForLoadState('networkidle').catch(() => {});
  const reel = path.join(HERE, `${ECRAN}-reel${suffixe}.png`);
  await pg.screenshot({ path: reel, fullPage: false });

  // montage maquette | réel, rendu par une page HTML
  const mp = await ctx.newPage();
  await mp.setViewportSize({ width: ecran.w * 2 + 30, height: ecran.h + 50 });
  await mp.setContent(`<body style="margin:0;background:#888;font:600 16px sans-serif;color:#fff"><div style="display:flex;gap:30px">`
    + `<div>Maquette<br><img src="${b64(path.join(MAQ, `${ecran.maquette || ECRAN}.png`))}"></div>`
    + `<div>Réel (${profil})<br><img src="${b64(reel)}"></div></div></body>`);
  await mp.screenshot({ path: path.join(HERE, `${ECRAN}-paire${suffixe}.png`) });

  // MESURE=1 : mesures DOM du premier plan (dialogue s'il y en a un) — cibles < 44 px (zone cliquable réelle,
  // pseudo-élément compris, sondée par elementFromPoint), plus petit texte visible, boutons dorés visibles.
  if (process.env.MESURE) {
    // MESURE=deplie : « Tout le détail » ouvert d'abord (l'ancien détail mesuré aussi).
    if (process.env.MESURE === 'deplie') {
      await pg.getByRole('button', { name: 'Ouvrir tout le détail' }).click();
      await pg.getByRole('tablist').first().waitFor({ timeout: 5000 });
    }
    const m = await pg.evaluate(() => {
      const racine = document.querySelector('[role="dialog"]') || document.body;
      const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[hidden]'); };
      const cibles = [...racine.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=tab], [role=combobox]')].filter(vis);
      const petites = cibles.map((el) => {
        const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; let h = r.height;
        if (h < 44) { let haut = r.top; let bas = r.bottom; for (let y = r.top - 1; y > r.top - 12; y -= 1) { const t = document.elementFromPoint(cx, y); if (t && (t === el || el.contains(t))) haut = y; else break; } for (let y = r.bottom; y < r.bottom + 12; y += 1) { const t = document.elementFromPoint(cx, y); if (t && (t === el || el.contains(t))) bas = y + 1; else break; } h = Math.round(bas - haut); }
        return { l: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40), boite: Math.round(r.height), zone: h };
      }).filter((c) => c.zone < 44);
      const tailles = new Map();
      const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const n = w.currentNode; const el = n.parentElement; if (!n.textContent.trim() || !el || !vis(el)) continue; const fs = parseFloat(getComputedStyle(el).fontSize); if (!tailles.has(fs)) tailles.set(fs, n.textContent.trim().slice(0, 30)); }
      const or = getComputedStyle(document.querySelector('.chantiers-v2') || document.body).getPropertyValue('--ch-or').trim();
      const sonde = document.createElement('i'); sonde.style.color = or; document.body.appendChild(sonde); const rgbOr = getComputedStyle(sonde).color; sonde.remove();
      const dores = cibles.filter((el) => getComputedStyle(el).backgroundColor === rgbOr).map((el) => el.textContent.trim().slice(0, 30));
      const brut = /undefined|null|NaN|\[object/.test(racine.innerText);
      return { petites, minTexte: Math.min(...tailles.keys()), sous12: [...tailles].filter(([k]) => k < 12), dores, brut };
    });
    console.log(`  mesures : ${JSON.stringify(m)}`);
  }
  // Geste propre à l'écran (facultatif) : capturé APRÈS la vue d'ouverture, dans <Ecran>-geste[-profil].png.
  if (ecran.geste) {
    try { await ecran.geste(pg); await pg.screenshot({ path: path.join(HERE, `${ECRAN}-geste${suffixe}.png`) }); } catch (e) { erreurs.push(`geste : ${String(e).slice(0, 160)}`); }
  }
  console.log(`${profil} → ${path.basename(reel)} ${ecran.w}x${ecran.h}`);
  console.log(erreurs.length ? `  ERREURS :\n   ${erreurs.slice(0, 6).join('\n   ')}` : '  aucune erreur console');
  console.log(`  routes servies vides : ${[...vides].join(' | ') || 'aucune'}`);
  if (erreurs.length) echecs++;
  await ctx.close();
}
await browser.close();
process.exit(echecs ? 1 : 0);
