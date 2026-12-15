import { test } from '@playwright/test'
import { writeFileSync, readFileSync } from 'node:fs'
test('1328p', async ({ page }) => {
  test.setTimeout(300_000)
  const R = { cons: [] }
  await page.setViewportSize({ width: 1440, height: 900 })
  const D = '/home/user/pile/apps/web/node_modules/maplibre-gl/dist/'
  // l'application Astro en mode développement ne sert pas le worker de maplibre : on le sert depuis node_modules (lecture seule)
  await page.route(/\/\.vite\/deps\/maplibre-gl-(worker|shared)\.mjs/, async r => { const f = r.request().url().match(/maplibre-gl-(worker|shared)\.mjs/)[0]; await r.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(D + f, 'utf8') }) })
  await page.route(/\/\.vite\/deps\/maplibre-gl\.js(\?.*)?$/, async r => { const rep = await r.fetch(); const t = await rep.text(); await r.fulfill({ response: rep, body: t + '\n;{const P = Ym.prototype; const o = P.addSource; P.addSource = function (...a) { (window.__mapsP7 ||= []).includes(this) || window.__mapsP7.push(this); return o.apply(this, a) } }\n' }) })
  await page.route(/\/api\/roof-config/, r => r.fulfill({ json: { maptilerKey: 'cle-factice-p7', mapboxToken: '', available: true } }))
  await page.route(/api\.maptiler\.com\/maps\/.*style\.json/, r => r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#2a3a2a' } }], glyphs: 'https://api.maptiler.com/fonts/{fontstack}/{range}.pbf' } }))
  await page.route(/api\.maptiler\.com\/(?!maps\/.*style\.json)/, r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
  page.on('console', m => { if (m.type() === 'error') R.cons.push(m.text().slice(0, 160)) })
  const reqs = []; page.on('request', q => { if (q.method() !== 'GET') reqs.push(q.method() + ' ' + q.url().slice(0, 100)) })
  await page.goto('http://127.0.0.1:4321/devis/mon-toit', { timeout: 120000, waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(8000)
  await page.getByRole('button', { name: /Accepter|Refuser/ }).first().click().catch(() => {})
  await page.locator('#mt-map-facade').click(); await page.waitForTimeout(6000)
  await page.getByText('Dessiner mon toit').first().click(); await page.waitForTimeout(2000)
  await page.locator('#rp9-map').scrollIntoViewIfNeeded()
  const b = await page.locator('#rp9-map').boundingBox(); R.box = b
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2
  const pts = [[-170, -90], [170, -90], [170, 90], [-170, 90]]
  for (const [dx, dy] of pts) { await page.mouse.click(cx + dx, cy + dy); await page.waitForTimeout(700) }
  await page.screenshot({ path: '/home/user/sortie/p1/captures/ACAL1328r_6_public_4points.png' })
  R.btns = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => (e.id || '') + '|' + (e.innerText || '').trim().slice(0, 40)))
  await page.mouse.click(cx + pts[0][0], cy + pts[0][1]); await page.waitForTimeout(2500)
  await page.screenshot({ path: '/home/user/sortie/p1/captures/ACAL1328r_7_public_toit_ferme.png' })
  const sonde = () => page.evaluate(() => { const m = (window.__mapsP7 || [])[0]; if (!m) return { carte: false }; const st = m.getStyle(); return { carte: true, calques: st.layers.map(l => l.id), sources: Object.keys(st.sources), coteLayer: !!m.getLayer('rp9-cotes'), coteSource: !!m.getSource('rp9-cotes') } })
  R.sonde = await sonde()
  R.status = await page.locator('#rp9-status').innerText().catch(() => null)
  R.surface = (await page.locator('body').innerText()).match(/[^\n]*m²[^\n]*/g)
  R.nonGet = reqs
  writeFileSync('/home/user/sortie/p1/ACAL1328rp.json', JSON.stringify(R, null, 2))
})
