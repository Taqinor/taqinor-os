// G4 — ACAL1314 / 1837 / 1838 / 1839 : « Montrer au client ». usage : node client.mjs <passe> <tel|bureau> <calId> <prefixe> [depuisReleve]
import { pw, lancer, login, j, BASE, CAL, CAP, OUT, carteRefusee, mesure, cibles, sleep } from './lib.mjs'
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const [P = '1', mode = 'tel', calId, prefixe = 'client', depuisReleve = ''] = process.argv.slice(2)
const R = { passe: P, mode, calId, t: {}, erreurs: [], ecritures: [], m: {} }
const t0 = Date.now(); const T = (k) => { R.t[k] = Date.now() - t0 }
const browser = await lancer()
const api = await pw.request.newContext({ baseURL: BASE }); await login(api)
R.api = {}
for (const k of ['resultat', 'layout']) { const r = await api.get(`${BASE}${CAL}/calepinages/${calId}/${k}/`); R.api[k] = r.status(); if (r.ok()) { const d = await r.json(); if (k === 'resultat') R.api.p50 = d?.production?.total?.p50_kwh ?? null, R.api.couverture = d?.autoconsommation ?? null, R.api.simulation_perimee = d?.simulation_perimee; else R.api.nPanneaux = d.roof_layout?.zones?.reduce((s, z) => s + (z.geometry?.panels?.length || 0), 0), R.api.roofMaterial = d.roof_layout?.zones?.map((z) => z.roofMaterial ?? z.roofType) } }
const opts = mode === 'tel' ? { ...pw.devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
const ctx = await browser.newContext(opts)
await carteRefusee(ctx)
await ctx.addInitScript(() => { try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch {} })
await login(ctx.request)
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') R.erreurs.push(m.text().slice(0, 200)) })
page.on('pageerror', (e) => R.erreurs.push('pageerror ' + String(e).slice(0, 200)))
page.on('request', (q) => { if (q.method() !== 'GET' && q.url().includes('/api/')) R.ecritures.push({ t: Date.now() - t0, m: q.method(), u: q.url().replace(BASE, '') }) })
page.on('popup', () => R.erreurs.push('POPUP ouverte (ne devrait pas)'))
const shot = (n, o = {}) => page.screenshot({ path: `${CAP}/${prefixe}-${n}-p${P}.png`, ...o })
const hashCanvas = async () => { const c = page.locator('canvas').first(); if (!(await c.count())) return null; return createHash('md5').update(await page.screenshot({ clip: await c.boundingBox().then((b) => ({ x: Math.max(0, b.x), y: Math.max(0, b.y), width: Math.min(b.width, opts.viewport.width), height: Math.min(b.height, opts.viewport.height) })) })).digest('hex').slice(0, 10) }
if (depuisReleve) {
  await page.goto(`${BASE}/calepinage/${calId}/releve`); await page.getByTestId('releve-voir-3d').waitFor({ timeout: 60_000 }); T('releve_pret')
  await page.getByTestId('releve-voir-3d').tap()
} else await page.goto(`${BASE}/calepinage/${calId}/client`)
T('goto')
await page.waitForTimeout(600)
R.m.attente = { repli: await mesure(page, '[data-testid="client-repli-2d"]'), attente: await mesure(page, '[data-testid="client-attente"]'), plan: await mesure(page, '[data-testid="client-plan"]'), ciel: await mesure(page, '[data-testid="client-ciel"]') }
await shot('attente')
await page.getByTestId('client-ciel').waitFor({ timeout: 180_000 }).then(() => T('3d_prete'), () => T('3d_jamais'))
await page.waitForTimeout(2500)
const lire = async () => ({
  url: page.url().replace(BASE, ''),
  vue: await mesure(page, '[data-testid="cal-vue-client"]'), scene: await mesure(page, '[data-testid="client-scene"]'),
  canvas: await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => { const r = c.getBoundingClientRect(); return { l: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top) } })),
  projet: await mesure(page, '[data-testid="client-projet"]'), projetIcone: await mesure(page, '.cal-client-puce-icone'),
  aide: await mesure(page, '[data-testid="client-aide-geste"]'),
  tuiles: await mesure(page, '[data-testid="client-tuiles"]'), kwh: await mesure(page, '[data-testid="client-tuile-kwh"]'),
  gros: await mesure(page, '.cal-client-marine-gros'), pilule: await mesure(page, '.cal-client-pilule'), unite: await mesure(page, '.cal-client-marine-unite'), sur: await mesure(page, '.cal-client-marine-sur'),
  chiffres: await mesure(page, '[data-testid^="client-tuile-"]'),
  mentions: await mesure(page, '.cal-client-mention'),
  soleil: await mesure(page, '[data-testid="client-soleil"]'), quand: await mesure(page, '.cal-client-soleil-quand'), etiquette: await mesure(page, '.cal-client-soleil-etiquette'),
  curseur: await page.evaluate(() => { const i = document.querySelector('[aria-label="Heure du soleil"]'); if (!i) return null; const r = i.getBoundingClientRect(); return { min: i.min, max: i.max, value: i.value, l: Math.round(r.width), h: Math.round(r.height) } }),
  saisons: await mesure(page, '[data-testid="client-soleil"] [role="radio"], [data-testid="client-soleil"] .cal-segmente button, [data-testid="client-soleil"] button'),
  retourReleve: await mesure(page, '[data-testid="client-retour-releve"]'), retourAtelier: await mesure(page, '[data-testid="client-retour-atelier"]'),
  envoyer: await mesure(page, '[data-testid="client-envoyer-lien"]'), envoyerDisabled: await page.getByTestId('client-envoyer-lien').isDisabled().catch(() => null), raison: await mesure(page, '[data-testid="client-lien-raison"]'),
  bandeauAtelier: await mesure(page, '[data-testid="cal-barre-projet"], [data-testid="cal-rail-etapes"], [data-testid="cal-barre-releve"]'), deuxDoigts: await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && /deux doigts/.test(e.textContent)).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.slice(0, 80), l: Math.round(r.width), h: Math.round(r.height), vis: getComputedStyle(e).visibility, x: Math.round(r.left), y: Math.round(r.top) } })),
  prix: await page.evaluate(() => (document.body.innerText.match(/[0-9][0-9\s ]*(?:DH|MAD|dirhams?)/gi) || []).slice(0, 5)),
  texte: await page.evaluate(() => document.querySelector('[data-testid="cal-vue-client"]')?.closest('body')?.innerText.slice(0, 1500)),
  petites: (await cibles(page)).filter((c) => c.l < 44 || c.h < 44),
})
R.m.prete = await lire()
await shot('pret')
// geste : tourner
const h0 = await hashCanvas(); R.m.hashAvant = h0
const sc = page.locator('[data-testid="client-scene"] canvas, canvas').first(); const b = await sc.boundingBox()
const cx = b.x + b.width / 2, cy = Math.min(b.y + b.height / 2, opts.viewport.height * 0.35)
if (mode === 'tel') {
  const cdp = await ctx.newCDPSession(page)
  const tp = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: cy, id: 1 }] })
  await tp('touchStart', cx - 80); for (let i = 1; i <= 12; i++) { await tp('touchMove', cx - 80 + i * 14); await sleep(16) } await tp('touchEnd')
} else { await page.mouse.move(cx - 120, cy); await page.mouse.down(); for (let i = 1; i <= 12; i++) await page.mouse.move(cx - 120 + i * 20, cy); await page.mouse.up() }
await sleep(1500); R.m.hashApresGlisser = await hashCanvas(); await shot('tourne')
// curseur : borne basse puis haute
const curseur = page.locator('[aria-label="Heure du soleil"]')
if (await curseur.count()) {
  const setv = (v) => curseur.evaluate((el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }, v)
  const mn = await curseur.getAttribute('min'), mx = await curseur.getAttribute('max')
  await setv(mn); await sleep(1200); R.m.auMin = { quand: await page.locator('.cal-client-soleil-quand').innerText().catch(() => null), hash: await hashCanvas() }; await shot('soleil-min')
  await setv(mx); await sleep(1200); R.m.auMax = { quand: await page.locator('.cal-client-soleil-quand').innerText().catch(() => null), hash: await hashCanvas() }; await shot('soleil-max')
  for (const s of ['Hiver', 'Été']) {
    const btn = page.locator('[data-testid="client-soleil"]').getByText(s, { exact: true }).first()
    if (await btn.count()) { await btn.click(); await sleep(1200); R.m[`saison_${s}`] = { quand: await page.locator('.cal-client-soleil-quand').innerText().catch(() => null), hash: await hashCanvas(), curseur: await page.evaluate(() => { const i = document.querySelector('[aria-label="Heure du soleil"]'); return i && { min: i.min, max: i.max, value: i.value } }) }; await shot(`saison-${s === 'Été' ? 'ete' : 'hiver'}`) }
  }
}
// Retour
const ret = page.getByTestId(depuisReleve ? 'client-retour-releve' : 'client-retour-atelier')
if (await ret.count()) { await ret.click(); await sleep(2500); R.m.urlApresRetour = page.url().replace(BASE, '') }
R.ecrituresTotal = R.ecritures.length
writeFileSync(`${OUT}/run/${prefixe}-p${P}.json`, JSON.stringify(R, null, 2))
await browser.close(); await api.dispose(); console.log('ok')
