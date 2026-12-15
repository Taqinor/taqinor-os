import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONTRACT = 'C:/dev/taqinor-os/.claude/worktrees/loving-taussig-e78438/backend/django_core/apps/crm/contract_samples/questionnaire_lead.json';
const c = JSON.parse(fs.readFileSync(CONTRACT, 'utf8'));
// Les trois colonnes neuves de la lane serveur (branche l5q-serveur) : servies au particulier
// même tant que le contrat de cette branche ne les liste pas encore.
const NEUVES = { energie: ['batterie_souhaitee'], equipements: ['equip_chauffe_eau_creneau', 'equip_ve_statut'] };
const cps = { ...c.champs_par_section };
for (const [s, cols] of Object.entries(NEUVES)) cps[s] = [...new Set([...(cps[s] ?? []), ...cols])];

function nullPrefill(champs) {
  const p = {};
  for (const list of Object.values(champs)) for (const k of list) p[k] = null;
  return p;
}
function build(sections, champsSrc, prefillOver = {}, extra = {}) {
  const champs = {};
  for (const s of sections) champs[s] = champsSrc[s] ?? [];
  return {
    entreprise: 'Taqinor',
    prenom: extra.prenom ?? 'Amina',
    sections,
    champs,
    prefill: { ...nullPrefill(champs), ...prefillOver },
    repondu: {},
    interne: extra.interne === true,
  };
}
const RES = ['occupation', 'equipements', 'energie', 'toiture', 'gps', 'photo_facture', 'photo_compteur', 'photo_tableau', 'contact'];
const AGRI = ['pompage', 'gps', 'photo_compteur', 'photo_pompe', 'photo_forage', 'contact'];
const PRO = ['reseau', 'activite', 'site', 'gps', 'photo_factures', 'photo_poste', 'societe', 'contact'];
const proChamps = c.exemple_pro.champs;
// Lane PRO du tour 1 : des liens pro servis comme le vrai serveur (crm/questionnaire.py
// `_colonnes_du_lead`, CIQ412) — un commerce ne reçoit ni les questions d'usine ni le cos φ,
// une usine ne reçoit ni l'activité commerciale ni ses questions ; le contact porte ville + adresse.
function proServi(industriel) {
  const ch = {};
  for (const s of PRO) ch[s] = [...(proChamps[s] ?? [])];
  const sauf = (s, cols) => { ch[s] = ch[s].filter((x) => !cols.includes(x)); };
  if (industriel) sauf('activite', ['categorie_commerciale', 'reponses_categorie']);
  else { sauf('activite', ['secteur_industriel', 'export_ue_declare']); sauf('reseau', ['cos_phi']); }
  ch.contact = ['email', 'adresse', 'ville'];
  return ch;
}

const TOKENS = {
  res: () => build(RES, cps),
  'res-prefill': () => build(RES, cps, {
    occupation_jour: 'present',
    equip_clim: true, equip_chauffe_eau_electrique: true, equip_piscine: false, equip_voiture_electrique: false,
    equip_clim_pieces: 3, equip_chauffe_eau_creneau: 'nuit',
    facture_hiver: 1200, ville: 'Casablanca', gps_lat: 33.5731, gps_lng: -7.5898,
    raccordement: 'monophase', batterie_souhaitee: 'avec',
  }),
  pro: () => ({ ...build(PRO, proChamps, { ...c.exemple_pro.prefill }, { prenom: 'Karim' }), prefill: { ...nullPrefill(proChamps), ...c.exemple_pro.prefill } }),
  // C-1 : un pro SANS aucune réponse connue (premier passage : l'accueil d'abord).
  'pro-vide': () => build(PRO, proServi(false), {}, { prenom: 'Karim' }),
  // Une usine (lead industriel) dont la tension moyenne tension est déjà connue de l'appel.
  'pro-usine': () => build(PRO, proServi(true), { tension_raccordement: 'mt' }, { prenom: 'Nadia' }),
  agri: () => build(AGRI, cps, {}, { prenom: 'Brahim' }),
  'agri-prefill': () => build(AGRI, cps, {
    culture: 'Olivier', surface_irriguee_ha: 3, irrigation_methode: 'goutte', mois_irrigation: [5, 6, 7],
    pompe_alim_actuelle: 'butane', jours_irrigation_semaine: 4,
  }, { prenom: 'Brahim' }),
  'agri-interne': () => build(AGRI, cps, {}, { prenom: 'Brahim', interne: true }),
  interne: () => build(RES, cps, {}, { interne: true }),
};

const send = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj));
};
const re = /^\/api\/django\/crm\/public\/questionnaire\/([^/]+)\/?$/;

// PORT : un second mock pour une lane parallèle (W2-AGRI : PORT=8793) ; défaut inchangé.
const PORT = Number(process.env.PORT || 8791);
http.createServer((req, res) => {
  const m = re.exec(new URL(req.url, 'http://x').pathname);
  if (!m) return send(res, 404, { detail: 'Introuvable.' });
  const tok = decodeURIComponent(m[1]);
  if (req.method === 'GET') {
    const f = TOKENS[tok];
    return f ? send(res, 200, f()) : send(res, 404, { detail: 'Introuvable.' });
  }
  if (req.method === 'POST') {
    if (!TOKENS[tok]) return send(res, 404, { detail: 'Introuvable.' });
    let b = '';
    req.on('data', (d) => (b += d));
    req.on('end', () => {
      let body = null;
      try { body = JSON.parse(b); } catch { body = { raw: b.slice(0, 500) }; }
      if (body && body.photo) body.photo = String(body.photo).slice(0, 40) + '...';
      fs.appendFileSync(path.join(HERE, 'posts.jsonl'), JSON.stringify({ token: tok, body }) + '\n');
      send(res, 200, { ok: true, enregistrees: body && body.photo ? ["photo"] : body && body.reponses && typeof body.reponses === "object" ? Object.keys(body.reponses) : (body && body.section ? ["photo"] : []), devis_possible: false });
    });
    return;
  }
  send(res, 405, { detail: 'no' });
}).listen(PORT, '127.0.0.1', () => console.log(`mock on ${PORT}`));
