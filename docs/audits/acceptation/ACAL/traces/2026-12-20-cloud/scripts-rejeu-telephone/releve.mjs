// G4 — ACAL1313 / ACAL1836 : écran « Relevé de visite » au téléphone (Chromium, iPhone 13, 390×844).
// usage : node releve.mjs <passe>
import { pw, lancer, login, j, BASE, CAL, CAP, OUT, documentDuBanc, nouveauCalepinage, carteRefusee, scriptCapteurs, mesure, cibles, sleep } from './lib.mjs'
import { writeFileSync } from 'node:fs'
const P = process.argv[2] || '1'
const R = { passe: P, t: {}, erreurs: [], ecritures: [], etapes: {} }
const t0 = Date.now(); const T = (k) => { R.t[k] = Date.now() - t0 }
const browser = await lancer()
const api = await pw.request.newContext({ baseURL: BASE }); await login(api)
const { calId } = await nouveauCalepinage(api, { titre: `releve p${P}`, doc: documentDuBanc({ variante: 'releve', nPanneaux: 4, pente: 30 }) })
R.calId = calId
const releveAvant = await j(await api.get(`${BASE}${CAL}/calepinages/${calId}/releve/`), 'releve avant')
R.releveAvant = { n: (releveAvant.releves || []).length, courant: releveAvant.releve_courant_id }
const ctx = await browser.newContext({ ...pw.devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
await carteRefusee(ctx); await ctx.addInitScript(scriptCapteurs)
await ctx.addInitScript(() => { try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch {} })
await login(ctx.request)
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') R.erreurs.push(m.text().slice(0, 200)) })
page.on('pageerror', (e) => R.erreurs.push('pageerror ' + String(e).slice(0, 200)))
page.on('request', (q) => { if (q.method() !== 'GET' && q.url().includes('/api/')) R.ecritures.push({ t: Date.now() - t0, m: q.method(), u: q.url().replace(BASE, '') }) })
const shot = (n, opts = {}) => page.screenshot({ path: `${CAP}/${n}-p${P}.png`, ...opts })
// 1. Atelier au téléphone : le lien « Relevé »
await page.goto(`/calepinage/${calId}`.replace(/^/, BASE)); T('atelier_goto')
const lien = page.getByTestId('cal-barre-releve')
await lien.waitFor({ state: 'visible', timeout: 120_000 }).catch(() => {})
R.etapes.lienAtelier = await mesure(page, '[data-testid="cal-barre-releve"]')
R.etapes.lienMontrer = await mesure(page, '[data-testid="cal-barre-montrer-client"]')
await shot('ACAL1313-c8-atelier')
if (await lien.isVisible().catch(() => false)) { await lien.tap(); T('releve_tap') } else await page.goto(`${BASE}/calepinage/${calId}/releve`)
await page.getByTestId('releve-projet').waitFor({ timeout: 60_000 }); T('releve_pret')
R.etapes.urlApresLien = page.url().replace(BASE, '')
await sleep(1500)
const lire = async () => ({
  projet: await mesure(page, '[data-testid="releve-projet"]'),
  titre: await mesure(page, '.cal-tel-projet-titre'),
  entete: await mesure(page, '.cal-tel-entete'),
  horsLigne: await mesure(page, '[data-testid="releve-hors-ligne"]'),
  attente: await mesure(page, '[data-testid="releve-envoi-attente"]'),
  carte: await mesure(page, '[data-testid="releve-carte-toit"]'),
  coteL: await mesure(page, '[data-testid="releve-cote-longueur"]'), coteW: await mesure(page, '[data-testid="releve-cote-largeur"]'),
  feuille: await mesure(page, '.cal-tel-feuille'),
  photosCompte: await mesure(page, '[data-testid="releve-photos-compte"]'),
  photos: await mesure(page, '[data-testid="releve-photos"]'),
  traits: await page.evaluate(() => { const s = document.querySelector('[data-testid="releve-photos"]'); if (!s) return null; const b = s.querySelector('[class*="barre"], [class*="traits"], [role="progressbar"]'); return b ? { cls: b.className, n: b.children.length, enfants: [...b.children].map((c) => getComputedStyle(c).backgroundColor) } : 'aucune barre trouvée' }),
  tuiles: await page.evaluate(() => [...document.querySelectorAll('[data-testid^="releve-photo-"]')].filter((e) => !e.dataset.testid.endsWith('-etat')).map((e) => ({ tid: e.dataset.testid, cls: e.className, texte: e.innerText.trim().slice(0, 60), border: getComputedStyle(e).borderStyle, l: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }))),
  longueur: await page.getByTestId('releve-longueur').inputValue().catch(() => null), largeur: await page.getByTestId('releve-largeur').inputValue().catch(() => null),
  pente: await mesure(page, '[data-testid="releve-pente"]'), penteValeur: await mesure(page, '[data-testid="releve-pente-valeur"]'),
  penteBouton: await mesure(page, '[data-testid="releve-pente-bouton"]'),
  penteMarque: await mesure(page, '[data-testid="releve-pente-valeur"] *'),
  orientationValeur: await mesure(page, '[data-testid="releve-orientation"] [data-testid$="-valeur"], [data-testid="releve-orientation"] strong, [data-testid="releve-orientation"] b'),
  carteMesures: await page.evaluate(() => { const c = document.querySelector('[data-testid="releve-pente"]')?.parentElement; if (!c) return null; const s = getComputedStyle(c); const r = c.getBoundingClientRect(); return { cls: c.className, l: Math.round(r.width), h: Math.round(r.height), bg: s.backgroundColor, radius: s.borderRadius, shadow: s.boxShadow.slice(0, 60) } }),
  picto: await page.evaluate(() => { const b = document.querySelector('[data-testid="releve-orientation"] button'); return b ? { svg: !!b.querySelector('svg') } : null }),
  explication: await page.getByTestId('releve-cotes-reprises').innerText().catch(() => null),
  orientation: await mesure(page, '[data-testid="releve-orientation"]'),
  orientationBouton: await mesure(page, '[data-testid="releve-orientation"] button'),
  note: await mesure(page, '[data-testid="releve-note-hors-ligne"]'),
  envois: await mesure(page, '[data-testid="releve-envois"]'),
  message: await mesure(page, '[data-testid="releve-message"]'),
  voir3d: await mesure(page, '[data-testid="releve-voir-3d"]'), terminer: await mesure(page, '[data-testid="releve-terminer"]'),
  cibles: (await cibles(page)).filter((c) => c.l < 44 || c.h < 44),
  debordement: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
})
R.etapes.enLigne = await lire()
await shot('ACAL1836-c0-enligne')
// 2. Réseau coupé
await ctx.setOffline(true); T('offline')
await page.getByTestId('releve-hors-ligne').waitFor({ timeout: 10_000 }).catch(() => {}); T('pastille_vue')
// deux photos (2 des 3 catégories)
const img = await page.screenshot({ clip: { x: 0, y: 0, width: 64, height: 64 }, type: 'jpeg' })
const vides = await page.locator('[data-testid^="releve-photo-"] input[type=file]').all()
R.etapes.inputsPhoto = vides.length
for (const inp of vides.slice(0, 2)) { await inp.setInputFiles({ name: 'toit.jpg', mimeType: 'image/jpeg', buffer: img }); await sleep(1200) }
T('photos_deposees')
// trois mesures : longueur, largeur tapées, pente capteur
await page.getByTestId('releve-longueur').fill('12,6'); await page.getByTestId('releve-largeur').fill('8,4')
await page.evaluate(() => { window.__capteur = { alpha: 22.5, beta: 24, gamma: 0 } })
const bp = page.getByTestId('releve-pente-bouton'); R.etapes.boutonPenteTexteAvant = await bp.innerText().catch(() => null)
await bp.tap(); await sleep(1200); T('pente_mesuree')
await page.locator('[data-testid="releve-orientation"] button').first().tap(); await sleep(1200); T('boussole')
await sleep(800)
R.etapes.horsLigne = await lire()
await shot('ACAL1313-c1-horsligne'); await shot('ACAL1313-c1-horsligne-plein', { fullPage: true })
await page.getByTestId('releve-note-hors-ligne').scrollIntoViewIfNeeded().catch(() => {}); await sleep(400); R.etapes.noteVisible = await mesure(page, '[data-testid="releve-note-hors-ligne"]'); await shot('ACAL1313-c5-note')
await page.evaluate(() => document.querySelector('.cal-tel-feuille')?.scrollTo?.(0, 0)); await page.evaluate(() => window.scrollTo(0, 0))
// 3. rechargement hors ligne : la page revient-elle ?
let rechargeOk = true
try { await page.reload({ timeout: 15_000 }); await page.getByTestId('releve-projet').waitFor({ timeout: 15_000 }) } catch (e) { rechargeOk = String(e).slice(0, 160) }
R.etapes.rechargeHorsLigne = rechargeOk
if (rechargeOk === true) { await sleep(1500); R.etapes.apresRechargeHorsLigne = await lire(); await shot('ACAL1313-c6-recharge-horsligne') }
// 4. retour du réseau
await ctx.setOffline(false); T('online')
if (rechargeOk !== true) { await page.goto(`${BASE}/calepinage/${calId}/releve`); await page.getByTestId('releve-projet').waitFor({ timeout: 60_000 }) }
await sleep(8000)
R.etapes.retourReseau = await lire(); await shot('ACAL1313-c6-retour-reseau')
// 5. rouvrir (nouvelle navigation)
await page.goto(`${BASE}/calepinage/${calId}/releve`); await page.getByTestId('releve-projet').waitFor({ timeout: 60_000 }); await sleep(2500)
R.etapes.rouvert = await lire(); await shot('ACAL1313-c6-rouvert')
// 6. fenêtre d'inaction : aucune écriture
const nAvant = R.ecritures.length; await sleep(5000); R.etapes.ecrituresInaction = R.ecritures.slice(nAvant)
const releveApres = await j(await api.get(`${BASE}${CAL}/calepinages/${calId}/releve/`), 'releve apres')
R.releveApres = { n: (releveApres.releves || []).length, courant: releveApres.releve_courant_id }
const photosApi = await api.get(`${BASE}${CAL}/calepinages/${calId}/photos/`).catch(() => null)
R.photosApi = photosApi ? { status: photosApi.status(), extrait: (await photosApi.text()).slice(0, 400) } : null
writeFileSync(`${OUT}/run/releve-p${P}.json`, JSON.stringify(R, null, 2))
await browser.close(); await api.dispose()
console.log('ok', calId)
