// G4 — ACAL1839 : l'atelier garde ses matériaux de travail ; teinte d'ensoleillement (ACAL1408) avec la légende. usage : node atelier3d.mjs <passe> <calId>
import { pw, lancer, login, BASE, CAP, carteRefusee, sleep, writeJson } from './lib.mjs'
const [P = '1', calId] = process.argv.slice(2)
const R = { passe: P, calId, t: {}, erreurs: [], ecritures: [], m: {} }
const t0 = Date.now()
const browser = await lancer()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
await carteRefusee(ctx)
await ctx.addInitScript(() => { try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch {} })
await login(ctx.request)
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') R.erreurs.push(m.text().slice(0, 200)) })
page.on('request', (q) => { if (q.method() !== 'GET' && q.url().includes('/api/')) R.ecritures.push({ t: Date.now() - t0, m: q.method(), u: q.url().replace(BASE, '') }) })
const shot = (n) => page.screenshot({ path: `${CAP}/ACAL1839-atelier-${n}-p${P}.png` })
await page.goto(`${BASE}/calepinage/${calId}`); await sleep(5000)
R.m.etapes = await page.locator('[data-testid="cal-rail-etapes"] button, [data-testid="cal-rail-etapes"] a').allInnerTexts().catch(() => [])
// étape Panneaux
await page.screenshot({ path: `${CAP}/ACAL1839-atelier-arrivee-p${P}.png` })
const toit = page.locator('[data-testid="cal-rail-etapes"] button', { hasText: 'Toit' }).first()
await toit.click(); await sleep(2500)
const v3 = page.getByText('3D', { exact: true }).first(); R.m.v3 = await v3.count()
if (R.m.v3) { await v3.click(); await sleep(6000) }
await page.screenshot({ path: `${CAP}/ACAL1839-atelier-toit3d-p${P}.png` })
const pan = page.locator('[data-testid="cal-rail-etapes"] button', { hasText: 'Panneaux' }).first()
if (await pan.count()) { await pan.click(); await sleep(3000) }
R.m.url = page.url().replace(BASE, '')
// vue 3D
const b3d = page.getByRole('radio', { name: '3D' }).or(page.getByRole('button', { name: '3D', exact: true })).first()
R.m.bouton3d = await b3d.count()
await shot('panneaux')
R.m.radios = await page.getByRole('radio').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 20))
if (R.m.bouton3d) { await b3d.click(); await sleep(5000) }
R.m.legende = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => /Ensoleillement de chaque panneau/.test(e.textContent || '') && e.children.length < 3 && e.getBoundingClientRect().width < 600).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 120), l: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) } }).slice(0, 3))
await shot('3d-legende')
writeJson(`ACAL1839-atelier-p${P}.json`, R)
await browser.close()
console.log(JSON.stringify(R).slice(0, 1500))
