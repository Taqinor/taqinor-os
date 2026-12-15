import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, CAL } from './_t1lib'
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1' })
const lire = (page) => page.evaluate(() => {
  const t = document.querySelector('[data-testid=cal-coque]')?.innerText || ''
  const m = document.querySelector('#rp9-map')?.getBoundingClientRect()
  return { consignes: t.split('\n').filter(l => /cliqu|clic|touch|toucher|coin|Terminer|plein écran/i.test(l)), status: document.querySelector('#rp9-status')?.innerText, carte: m && { x: m.x, y: m.y, w: m.width, h: m.height }, plein: !!document.fullscreenElement, classes: document.querySelector('[data-testid=cal-coque]')?.dataset.cadre, undo: (() => { const u = document.querySelector('#rp9-undo-point'); if (!u) return null; const r = u.getBoundingClientRect(); return { dis: u.disabled, x: r.x, y: r.y, w: r.width, h: r.height, vis: r.width > 0 } })(), scrollY: scrollY, vh: innerHeight, scrollH: document.documentElement.scrollHeight }
})
test('ACAL1808', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T2-1808', null, { gps_lat: '31.63', gps_lng: '-8.0' })
  const r = { id, pas: {} }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  r.pas.ouverture = await lire(page); await cap(page, 'ACAL1808_1_ouverture')
  // forme « Tracé libre »
  const libre = page.getByRole('button', { name: /Tracé libre/ }).filter({ visible: true }).first()
  r.libreCount = await libre.count()
  if (r.libreCount) { await libre.tap(); await page.waitForTimeout(1500) }
  r.pas.avantTracer = await lire(page)
  r.pas.apresTraceLibre = await lire(page); await cap(page, 'ACAL1808_2_trace_libre')
  const m = page.locator('#rp9-map')
  const b = await m.boundingBox(); r.boite = b
  const cx = b.x + b.width / 2, cy = Math.max(b.y, 0) + Math.min(b.height, 844 - Math.max(b.y, 0)) / 2
  const pts = [{ x: 90, y: 440 }, { x: 250, y: 440 }, { x: 250, y: 510 }, { x: 90, y: 510 }]
  r.pts = pts
  let i = 0
  for (const p of pts) { await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(700); i++; r.pas['coin' + i] = await lire(page); await cap(page, `ACAL1808_3_coin${i}`) }
  await page.touchscreen.tap(pts[0].x, pts[0].y); await page.waitForTimeout(1800)
  r.pas.premierCoin = await lire(page); await cap(page, 'ACAL1808_4_premier_coin')
  await page.touchscreen.tap(90, 461); await page.waitForTimeout(1800)
  r.pas.premierCoinPrecis = await lire(page); await cap(page, 'ACAL1808_5_premier_coin_precis')
  const enr = page.getByRole('button', { name: /Enregistrer le calepinage/ }).filter({ visible: true }).first(); await enr.tap(); await page.waitForTimeout(3500)
  r.pas.apresEnregistrer = await lire(page); await cap(page, 'ACAL1808_6_enregistre')
  const l = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json()
  r.doc = { zones: l.roof_layout?.zones?.length, outline: l.roof_layout?.outline?.length, sommets: l.roof_layout?.zones?.[0]?.vertices?.length }
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3500)
  r.rouvert = await page.evaluate(() => document.querySelector('[data-testid=cal-projet-sous-titre]')?.innerText); await cap(page, 'ACAL1808_7_rouvert')
  ecrire('ACAL1808', r)
})

test('ACAL1808 annuler', async ({ page, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T2-1808b', null, { gps_lat: '31.63', gps_lng: '-8.0' })
  const r = { id, pas: {} }
  await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.touchscreen.tap(90, 440); await page.waitForTimeout(900); r.pas.un = await lire(page)
  await page.getByRole('button', { name: /Annuler le dernier point/ }).filter({ visible: true }).first().tap(); await page.waitForTimeout(1200)
  r.pas.annule = await lire(page); await cap(page, 'ACAL1808_8_apres_annuler')
  ecrire('ACAL1808b', r)
}) 
