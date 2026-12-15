import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire } from './_e2lib'
test('1904', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const a = await creerCal(request, 'P4-1904', null); R.cal = a
  R.err = await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1904_1_ouverture')
  const box = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { id: e.id, cls: String(e.className).slice(0, 60), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), pe: cs.pointerEvents, z: cs.zIndex } }), sel)
  R.search = await box('#rp9-search'); R.zoom = await box('.maplibregl-ctrl-zoom-in, .maplibregl-ctrl-group, [class*=zoom]'); R.compass = await box('#rp9-compass, .maplibregl-ctrl-compass')
  R.testids = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).slice(0, 80))
  R.fields = await box('#rp9-search input, #rp9-search button, #rp9-search label')
  R.avant = await page.evaluate(() => document.querySelector('[data-testid=cal-coque]')?.innerText.slice(0, 600))
  // zoom +
  const zoomTxt = () => page.evaluate(() => { const m = window.__taqinorMap || window.map; return m && m.getZoom ? m.getZoom() : null })
  R.zoom0 = await zoomTxt()
  R.etat0 = await page.locator('#rp9-status').innerText().catch(() => null)
  await page.locator('.maplibregl-ctrl-zoom-in').click(); await page.waitForTimeout(1500)
  R.zoom1 = await zoomTxt(); await cap(page, 'ACAL1904_2_apres_zoom_plus')
  // boussole
  await page.locator('#rp9-compass').click(); await page.waitForTimeout(1000); await cap(page, 'ACAL1904_3_apres_boussole')
  // point de tracé sous la carte d'adresse (y<332) : 3 points
  const pts = [[300, 260], [560, 260], [560, 320]]
  R.elemSous = []
  for (const [x, y] of pts) { R.elemSous.push(await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || e.tagName + '.' + String(e.className).slice(0, 50)) : null }, [x, y])) }
  for (const [x, y] of pts) { await page.mouse.click(x, y); await page.waitForTimeout(700) }
  await cap(page, 'ACAL1904_4_trois_points')
  R.etat1 = await page.locator('#rp9-status').innerText().catch(() => null)
  R.apres = await page.evaluate(() => document.querySelector('[data-testid=cal-panneau-etape]')?.innerText.slice(0, 500))
  R.search2 = await box('#rp9-search')
  ecrire('ACAL1904', R)
})
