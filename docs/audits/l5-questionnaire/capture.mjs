// Captures + mesures du questionnaire public (L5). Parcourt la page EN RÉPONDANT à chaque
// question (cartes, montants, compteur, GPS, photo, e-mail), une capture par écran.
//   TAG=T1 node capture.mjs                       → res (fr, ar) + pro + agri, Chromium
//   TAG=T1 WEBKIT=1 node capture.mjs              → + WebKit 390×844 (res, fr et ar)
//   TOKENS=res LANGS=fr VIEWS_ONLY=mobile ...     → sous-ensemble
//   TAG=T1-pro TOKENS=pro WEBKIT=1 node capture.mjs → parcours pro (W2-PRO), fr et ar, + WebKit
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire('C:/dev/taqinor-os/frontend/package.json');
const pw = require('playwright');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'captures', process.env.TAG || 'T0');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://127.0.0.1:4391';
const TOKENS = (process.env.TOKENS || 'res,pro,agri').split(',');
const LANGS = (process.env.LANGS || 'fr,ar').split(',');
const VUES = (process.env.VIEWS_ONLY || 'mobile,desktop').split(',');
const ONLY_WEBKIT = process.env.ONLY_WEBKIT === '1';
const PHOTO = path.join(HERE, 'captures', 'maquette-B-facture.png');

const VIEWS = {
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

// Réponse donnée à chaque écran du particulier (valeurs = data-valeur des cartes).
const CARTE = {
  presence: 'present', chauffe_eau: 'nuit', ve_statut: 'possede', compteur: 'monophase',
  toit: 'tuiles', statut: 'proprietaire', batterie: 'les_deux',
};
// Parcours agricole (W2-AGRI) : cartes à choix unique, puis saisies (une valeur par écran).
const CARTE_AGRI = {
  agri_methode: 'goutte', agri_alim: 'diesel', agri_jours: '5', agri_mode: 'existante',
  agri_source: 'forage', agri_compteur_eau: 'non',
};
const SAISIE_AGRI = {
  agri_heures: '6', agri_niveau: '40', agri_besoin: '60', agri_profondeur: '120', agri_debit_pompe: '8', agri_hmt: '65',
};

// Mesures dans la page : seul l'écran visible compte (les autres sont display:none).
const measure = () => {
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  };
  const root = document.querySelector('.q-app') || document.querySelector('main') || document.body;
  // Un <input type=file> est visuellement masqué (sr-only) : on compte son <label>, qui est la cible.
  const fichiers = [...root.querySelectorAll('label')].filter((l) => l.querySelector('input[type=file]')).filter(vis);
  const controls = [...root.querySelectorAll('input:not([type=hidden]):not([type=file]), select, textarea, button[type=button]')].filter(vis);
  const sizes = new Set();
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || !vis(el) || ['SCRIPT', 'STYLE'].includes(el.tagName)) continue;
    sizes.add(getComputedStyle(el).fontSize);
  }
  const tappables = [...root.querySelectorAll('button, input:not([type=hidden]):not([type=file]), select, textarea, a[href], summary')]
    .filter(vis).concat(fichiers);
  let minH = null;
  let minEl = '';
  for (const el of tappables) {
    const h = el.getBoundingClientRect().height;
    if (minH === null || h < minH) { minH = h; minEl = (el.id || el.className || el.tagName).toString().slice(0, 40); }
  }
  const h1 = [...root.querySelectorAll('h1, legend')].filter(vis).length;
  const bar = root.querySelector('.q-bar');
  const scroll = root.querySelector('.q-scroll:not(.hidden)') || root.querySelector('#q-scroll');
  const pied = root.querySelector('.q-pied');
  const hauteur = (el) => (el && vis(el) ? el.getBoundingClientRect().height : 0);
  const ecran = [...root.querySelectorAll('[data-ecran]')].find(vis);
  const horsCadre = ecran ? [...ecran.querySelectorAll('*')].filter((el) => vis(el) && !el.closest('.sr-only')).find((el) => {
    const r = el.getBoundingClientRect();
    return r.right > window.innerWidth + 1 || r.left < -1;
  }) : null;
  return {
    ecran: ecran ? ecran.dataset.ecranId || `groupe-${ecran.dataset.ecran}` : (document.querySelector('#q-done:not(.hidden)') ? 'merci' : '?'),
    titres: h1,
    controls: controls.length + fichiers.length,
    cartes: ecran ? ecran.querySelectorAll('.q-carte').length : 0,
    fontSizes: sizes.size,
    fontSizeList: [...sizes].sort(),
    minTapH: minH === null ? null : Math.round(minH * 10) / 10,
    minTapEl: minEl,
    // Hauteur RÉELLE de l'écran : en-tête + contenu de la zone défilante + pied (≤ 844 = tient sans défiler).
    hauteurContenu: Math.round(hauteur(bar) + (scroll ? [...scroll.children].filter(vis).reduce((t, c) => t + c.getBoundingClientRect().height, 0)
      + parseFloat(getComputedStyle(scroll).paddingTop) + parseFloat(getComputedStyle(scroll).paddingBottom) : 0) + hauteur(pied)),
    defile: scroll ? scroll.scrollHeight > scroll.clientHeight + 1 : false,
    // Le débordement peut être rogné (overflow:hidden) : on compte aussi tout élément visible qui sort du cadre.
    debordeHorizontal: document.documentElement.scrollWidth > window.innerWidth
      || Boolean(horsCadre),
    debordeEl: horsCadre ? `${horsCadre.tagName}#${horsCadre.id}.${horsCadre.className} « ${(horsCadre.textContent || '').trim().slice(0, 20)} » ${Math.round(horsCadre.getBoundingClientRect().left)}→${Math.round(horsCadre.getBoundingClientRect().right)} parent ${horsCadre.parentElement?.className}`.slice(0, 140) : '',
    texts: [...new Set([...root.querySelectorAll('label, legend, h1, h2, p, button')].filter(vis)
      .map((e) => (e.innerText || '').trim().replace(/\s+/g, ' ')).filter(Boolean))],
  };
};

const ecranVisible = (page) => page.evaluate(() => {
  if (document.querySelector('#q-done:not(.hidden)')) return 'merci';
  const el = [...document.querySelectorAll('[data-ecran]')].find((e) => !e.classList.contains('hidden') && e.getClientRects().length > 0);
  return el ? el.dataset.ecranId || `groupe-${el.dataset.ecran}` : '?';
});

// Parcours PRO (W2-PRO) : carte choisie par écran (avance seule), saisies, « Passer ».
const CARTE_PRO = {
  tension: 'mt', contrat: 'mt_general', phase: 'triphase', 'cat.hotel.piscine': 'oui', 'cat.hotel.blanchisserie': 'oui',
  'cat.hotel.reception_24h': 'oui', export_ue: 'non', equipes: 'continu', fermeture: 'non', hors_horaires: 'beaucoup',
  surface: 'toiture', toiture_pro: 'terrasse_beton', orientation: 'sud', tva: 'oui', groupe: 'oui',
};
const SAISIES_PRO = {
  releve: { '#q-releve-kwh-0': '9 800', '#q-releve-kwh-1': '10400', '#q-releve-kwh-2': '11 200' },
  facture_pro: { '#q-facture-reseau': '14 500' }, kva: { '#q-kva': '250' },
  'cat.hotel.chambres': { '#q-rc-hotel-chambres': '40' }, 'cat.hotel.occupation_pct': { '#q-rc-hotel-occupation_pct': '65' },
  'cat.hotel.heures_piscine': { '#q-rc-hotel-heures_piscine': '10' }, secteur: { '#q-secteur': 'Hôtellerie, restauration' },
  heures: { '#q-heure-debut': '7', '#q-heure-fin': '23' }, pente: { '#q-site-pente': '0' }, societe: { '#q-fonction': 'Directeur' },
  identifiants: { '#q-ice': '001234567000089', '#q-rc': '12345', '#q-if-fiscal': '5678' },
  groupe_detail: { '#q-groupe-kva': '100', '#q-groupe-litres': '800', '#q-groupe-depense': '9 000' },
};
async function repondrePro(page, id, sel, suivant) {
  if (CARTE_PRO[id]) { await sel(`.q-carte[data-valeur="${CARTE_PRO[id]}"]`).click(); return true; }
  if (SAISIES_PRO[id]) {
    for (const [s, v] of Object.entries(SAISIES_PRO[id])) await page.locator(s).fill(v);
    await suivant();
    return true;
  }
  switch (id) {
    case 'releve_mt':
      for (const [k, v] of [['kwh_pointe', '1 900'], ['kwh_pleines', '5 200'], ['kwh_creuses', '2 700']]) await sel(`[data-mt-mois]:not(.hidden) [data-mt="${k}"]`).first().fill(v);
      await suivant(); return true;
    case 'categorie':
      await page.locator('#q-cat-cherche').fill('hot');
      await page.waitForTimeout(300);
      await sel('.q-carte[data-valeur="hotel"]').click(); return true;
    case 'jours':
      for (const j of ['1', '2', '3', '4', '5', '6', '7']) await sel(`.q-carte[data-valeur="${j}"]`).click();
      await suivant(); return true;
    case 'photos_pro':
      await page.locator('#q-photo_factures-input').setInputFiles(PHOTO);
      await page.waitForTimeout(500);
      await suivant(); return true;
    case 'contact2': case 'pv_existant':
      await sel('[data-passer]').click(); return true;
    default:
      return false;
  }
}

async function repondre(page, id) {
  const sel = (s) => page.locator(`[data-ecran-id="${id}"] ${s}`);
  const suivant = async () => { await page.locator('#q-next').click(); };
  if (await page.locator('.q-pro').count() && await repondrePro(page, id, sel, suivant)) return;
  if (CARTE[id]) { await sel(`.q-carte[data-valeur="${CARTE[id]}"]`).click(); return; } // avance seule
  if (CARTE_AGRI[id]) { await sel(`.q-carte[data-valeur="${CARTE_AGRI[id]}"]`).click(); return; }
  if (SAISIE_AGRI[id]) { await sel('input').first().fill(SAISIE_AGRI[id]); return suivant(); }
  switch (id) {
    case 'equipements':
      for (const v of ['equip_clim', 'equip_chauffe_eau_electrique', 'equip_voiture_electrique']) await sel(`.q-carte[data-valeur="${v}"]`).click();
      return suivant();
    case 'clim':
      await sel('.q-pm[data-pas="1"]').click(); await sel('.q-pm[data-pas="1"]').click();
      return suivant();
    case 'piscine': await sel('input').first().fill('1,1'); return suivant();
    case 've_km': await sel('input').first().fill('250'); return suivant();
    case 'facture':
      await page.locator('#q-facture-hiver').fill('1 700');
      await sel('.q-seg button[data-valeur="2"]').click();
      return suivant();
    case 'ete':
      await sel('.q-carte[data-valeur="plus"]').click();
      await page.locator('#q-facture-ete').fill('2400');
      return suivant();
    case 'position':
      await page.locator('#q-gps-btn').click();
      await page.waitForTimeout(400);
      return suivant();
    case 'photos':
      await page.locator('#q-photo_compteur-input').setInputFiles(PHOTO);
      await page.waitForTimeout(500);
      return suivant();
    case 'agri_culture':
      await page.locator('#q-culture').fill('Agrumes');
      await page.locator('#q-surface-irriguee').fill('4,5');
      return suivant();
    case 'agri_mois':
      for (const m of ['4', '5', '6', '7', '8', '9']) await sel(`.q-carte[data-valeur="${m}"]`).click();
      return suivant();
    case 'agri_carburant':
      await page.locator('#q-carburant-prix').fill('11,5');
      await page.locator('#q-depense-carburant').fill('2 400');
      return suivant();
    case 'agri_plaque':
      await page.locator('#q-pompe-kw').fill('5,5');
      await sel('.q-seg[data-seg="pompe_actuelle_tension_v"] button[data-valeur="380"]').click();
      await sel('.q-seg[data-seg="pompe_actuelle_phases"] button[data-valeur="tri"]').click();
      return suivant();
    case 'agri_debit_forage': await sel('.q-nsp').click(); return; // « Je ne sais pas » avance seul
    case 'agri_position':
      await page.locator('#q-gps-btn').click();
      await page.waitForTimeout(400);
      return suivant();
    case 'agri_photos':
      await page.locator('#q-photo_forage-input').setInputFiles(PHOTO);
      await page.waitForTimeout(500);
      return suivant();
    case 'recap':
      if (await page.locator('#q-email').isVisible().catch(() => false)) await page.locator('#q-email').fill('amina@example.com');
      return suivant();
    default:
      return suivant(); // accueil, écrans regroupés pro / agricole
  }
}

const errors = [];
const mesures = {};

// Le proxy limite à 30 POST par minute et par adresse (apiPreludeJeton) : une pause entre deux parcours.
let premier = true;
async function run(browserType, bname, token, vname, lang) {
  if (!premier) await new Promise((r) => setTimeout(r, Number(process.env.PAUSE_MS ?? 62_000)));
  premier = false;
  const browser = await browserType.launch();
  const ctx = await browser.newContext({
    ...VIEWS[vname], locale: lang === 'ar' ? 'ar-MA' : 'fr-FR',
    geolocation: { latitude: 33.5731, longitude: -7.5898 }, permissions: ['geolocation'],
  });
  const page = await ctx.newPage();
  const cle = `${token}-${vname}-${lang}${bname === 'webkit' ? '-webkit' : ''}`;
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${cle} console: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => errors.push(`${cle} pageerror: ${String(e).slice(0, 200)}`));
  // Langue choisie comme le ferait le client (gardée par la page dans localStorage `q-lang`).
  await ctx.addInitScript((l) => { try { localStorage.setItem('q-lang', l); } catch { /* */ } }, lang);
  await page.goto(`${BASE}/questionnaire/${token}`, { waitUntil: 'networkidle' });
  // La barre d'outils du serveur de dev Astro n'existe pas en production : masquée sur les captures.
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  await page.waitForTimeout(600);
  for (let i = 1; i <= 50; i++) {
    const nn = String(i).padStart(2, '0');
    const id = await ecranVisible(page);
    await page.screenshot({ path: path.join(OUT, `${cle}-${nn}-${id}.png`), fullPage: false });
    (mesures[cle] ??= []).push({ n: nn, ...(await page.evaluate(measure)) });
    if (id === 'merci' || id === '?') break;
    try { await repondre(page, id); } catch (e) { errors.push(`${cle} écran ${nn} ${id}: ${String(e).slice(0, 200)}`); break; }
    // Pro : ~30 POST par parcours, le proxy en accepte 30 par minute — on ralentit le pas.
    await page.waitForTimeout(token === 'pro' ? 2100 : 1300);
    if ((await ecranVisible(page)) === id && id !== 'recap') {
      // Le proxy limite les POST par minute : un écran resté en place est rejoué une fois, une minute plus tard.
      await page.waitForTimeout(61_000);
      await repondre(page, id).catch(() => {});
      await page.waitForTimeout(2100);
      if ((await ecranVisible(page)) === id) { errors.push(`${cle} bloqué sur ${id}`); break; }
    }
  }
  await browser.close();
}

// Langues et WebKit : les trois parcours (particulier, pro W2-PRO, agricole W2-AGRI).
const multi = (token) => token.startsWith('res') || token === 'pro' || token === 'agri';
for (const token of TOKENS) {
  const langs = multi(token) ? LANGS : ['fr'];
  for (const lang of langs) {
    for (const v of VUES) if (!ONLY_WEBKIT) await run(pw.chromium, 'chromium', token, v, lang);
    if ((ONLY_WEBKIT || process.env.WEBKIT === '1') && multi(token)) {
      try { await run(pw.webkit, 'webkit', token, 'mobile', lang); } catch (e) { errors.push('webkit failed: ' + String(e).slice(0, 300)); }
    }
  }
}
fs.writeFileSync(path.join(OUT, ONLY_WEBKIT ? 'mesures-webkit.json' : 'mesures.json'), JSON.stringify(mesures, null, 1));
fs.writeFileSync(path.join(OUT, 'errors.txt'), errors.join('\n'));
console.log('done; errors:', errors.length);
console.log(errors.join('\n'));
