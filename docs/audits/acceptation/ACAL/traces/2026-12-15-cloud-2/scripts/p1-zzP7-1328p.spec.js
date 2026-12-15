import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
test('1328p', async ({ page }) => {
  test.setTimeout(300_000)
  const R = {}
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route(/\/api\/roof-config/, r => r.fulfill({ json: { maptilerKey: 'cle-factice-p7', mapboxToken: '', available: true } }))
  await page.route(/api\.maptiler\.com\/maps\/.*style\.json/, r => r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#2a3a2a' } }], glyphs: 'https://api.maptiler.com/fonts/{fontstack}/{range}.pbf' } }))
  await page.route(/api\.maptiler\.com\/(?!maps\/.*style\.json)/, r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
  const D = '/home/user/pile/apps/web/node_modules/maplibre-gl/dist/'
  await page.route(/\/\.vite\/deps\/maplibre-gl-(worker|shared)\.mjs/, async r => { const f = r.request().url().match(/maplibre-gl-(worker|shared)\.mjs/)[0]; const { readFileSync } = await import('node:fs'); await r.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(D + f, 'utf8') }) })
  const reqs = []; page.on('requestfailed', q => (R.fail ||= []).push(q.url().slice(0,140)+' '+q.failure()?.errorText)); page.on('response', q => { if (q.status()>=400 && !/maptiler/.test(q.url())) (R.bad ||= []).push(q.status()+' '+q.url().slice(0,140)) }); page.on('request', q => { if (/maptiler|roof-config/.test(q.url())) reqs.push(q.url().slice(0, 120)) }); page.on('console', m => { if (m.type()==='error'||m.type()==='warning') (R.cons ||= []).push(m.text().slice(0,160)) })
  await page.goto('http://127.0.0.1:4321/devis/mon-toit', { timeout: 120000, waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(10000)
  R.facade = await page.locator('#mt-map-facade').count()
  await page.screenshot({ path: '/home/user/sortie/p1/captures/ACAL1328r_1_public_avant.png' })
  if (R.facade) await page.locator('#mt-map-facade').click()
  await page.waitForTimeout(8000)
  await page.screenshot({ path: '/home/user/sortie/p1/captures/ACAL1328r_2_public_carte.png' })
  R.btns = await page.evaluate(() => [...document.querySelectorAll('#rp9-map ~ * button, [id^=rp9] button, #mt-stage button')].filter(e=>e.offsetParent).map(e => (e.id||'')+'|'+(e.getAttribute('aria-label') || '') + '|' + (e.innerText||'').trim().slice(0, 50)))
  R.map = await page.evaluate(() => { const m = document.querySelector('#rp9-map'); const r = m.getBoundingClientRect(); return [r.x, r.y, r.width, r.height] })
  R.status = await page.locator('#rp9-status').innerText().catch(() => null)
  R.reqs = reqs; writeFileSync('/home/user/sortie/p1/ACAL1328rp.json', JSON.stringify(R, null, 2))
})
