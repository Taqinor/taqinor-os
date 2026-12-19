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
  // ACHT1350 — téléphone « Sur le toit » : 390×844, écran tactile.
  TelIntervention: { url: '/ma-journee/sur-le-toit/31', w: 390, h: 844, tactile: true, attend: (pg) => pg.getByText('Prendre la photo suivante').first().waitFor({ timeout: 15000 }) },
};
const ecran = ECRANS[ECRAN];
if (!ecran) { console.error(`Écran inconnu « ${ECRAN} » (connus : ${Object.keys(ECRANS).join(', ')})`); process.exit(2); }

// ------------------------------------------------------------------ contrats
const contrat = (nom, cle = 'exemple') => JSON.parse(fs.readFileSync(path.join(SAMPLES, `${nom}.json`), 'utf8'))[cle];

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

// ACHT1350 — champs de l'intervention 31 (sérialiseur existant) et réponses de ses routes existantes.
const INTERVENTION_31 = {
  installation: 12, installation_reference: 'CHT-202612-0012', client_nom: 'Usine Atlas Plast', type_intervention_display: 'Pose',
  statut: 'en_cours', arrivee_site_le: '2026-12-18T08:12:00', arrivee_gps_lat: 33.6861, arrivee_gps_lng: -7.3833,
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

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const page = (results) => ({ count: results.length, next: null, previous: null, results });

function routeur(profil, vides) {
  const P = PROFIL[profil];
  return (url, method) => {
    const p = new URL(url).pathname.replace(/^\/api\/django/, '').replace(/^\/api/, '');
    if (method !== 'GET') return [200, { ok: true, id: 1 }];
    if (/\/auth\/me\/?$/.test(p)) {
      return [200, {
        id: 1, username: P.username, email: `${P.username}@taqinor.ma`, first_name: 'Reda', last_name: 'Benjelloun', role: P.role,
        menu_tier: P.superuser ? 'admin' : P.role, role_legacy: P.role, role_nom: P.role_nom, permissions: P.permissions,
        modules_desactives: [], must_change_password: false, is_staff: P.superuser, is_superuser: P.superuser,
        company: { id: 1, nom: 'TAQINOR' }, company_nom: 'TAQINOR', langue_interface: 'fr', portee: 'interne',
      }];
    }
    if (/maintenance-windows|\/onboarding\/tours|impersonation|messages-accueil|mes-entites/.test(p)) return [200, []];
    if (/^\/installations\/chantiers\/synthese\/?$/.test(p)) return [200, contrat('chantiers_synthese', P.synthese)];
    if (/^\/installations\/chantiers\/101\/argent\/?$/.test(p)) {
      return P.argent ? [200, contrat('chantier_argent', P.argent)] : [403, { detail: 'Vous n’avez pas accès aux montants de ce chantier.' }];
    }
    if (/^\/installations\/chantiers\/101\/fil\/?$/.test(p)) return [200, contrat('chantier_fil', P.fil)];
    if (/^\/installations\/chantiers\/101\/historique\/?$/.test(p)) { vides.add(`GET ${p}`); return [200, []]; }
    if (/^\/installations\/chantiers\/101\/(approvisionnement|checklist|historique|etapes|cout|besoin-materiel|reserves|plan-pose)\/?$/.test(p)) {
      vides.add(`GET ${p}`); return [200, { lignes: [], items: [], results: [], reserves: [] }];
    }
    if (/^\/installations\/chantiers\/101\/?$/.test(p)) return [200, { ...BASE_CHANTIER, ...contrat('chantier_pret_a_poser', P.detail) }];
    if (/^\/installations\/chantiers\/?$/.test(p)) return [200, page([BASE_CHANTIER])];
    // ACHT1350 — arrêt du jour (contrat ma_tournee_journee + champs de l'intervention existante) et ses gestes.
    if (/^\/installations\/interventions\/ma-tournee\/?$/.test(p)) {
      const t = contrat('ma_tournee_journee');
      return [200, { ...t, stops: t.stops.map((s, i) => (i ? s : { ...s, ...INTERVENTION_31 })) }];
    }
    if (/^\/installations\/gps-consentements\/mon-consentement\/?$/.test(p)) return [200, { statut: 'actif' }];
    if (/^\/installations\/interventions\/31\/safety\/?$/.test(p)) return [200, SAFETY_31];
    if (/^\/installations\/interventions\/31\/photos\/?$/.test(p)) return [200, PHOTOS_31];
    if (/^\/installations\/chantiers\/12\/checklist\/?$/.test(p)) return [200, CHECKLIST_12];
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
  const ctx = await browser.newContext({ viewport: { width: ecran.w, height: ecran.h }, deviceScaleFactor: 1, ...(ecran.tactile ? { hasTouch: true, isMobile: true, timezoneId: 'Africa/Casablanca' } : {}) });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1');
      localStorage.setItem('taqinor:gps:consent', '1');
    } catch { /* */ }
  });
  const pg = await ctx.newPage();
  const erreurs = [];
  const vides = new Set();
  pg.on('console', (m) => { if (m.type() === 'error') erreurs.push(`console: ${m.text().slice(0, 200)}`); });
  pg.on('pageerror', (e) => erreurs.push(`pageerror: ${String(e).slice(0, 200)}`));
  const rep = routeur(profil, vides);
  await pg.route((u) => /^\/api\//.test(u.pathname), (route) => {
    const [status, body] = rep(route.request().url(), route.request().method());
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
    + `<div>Maquette<br><img src="${b64(path.join(MAQ, `${ECRAN}.png`))}"></div>`
    + `<div>Réel (${profil})<br><img src="${b64(reel)}"></div></div></body>`);
  await mp.screenshot({ path: path.join(HERE, `${ECRAN}-paire${suffixe}.png`) });

  console.log(`${profil} → ${path.basename(reel)} ${ecran.w}x${ecran.h}`);
  console.log(erreurs.length ? `  ERREURS :\n   ${erreurs.slice(0, 6).join('\n   ')}` : '  aucune erreur console');
  console.log(`  routes servies vides : ${[...vides].join(' | ') || 'aucune'}`);
  if (erreurs.length) echecs++;
  await ctx.close();
}
await browser.close();
process.exit(echecs ? 1 : 0);
