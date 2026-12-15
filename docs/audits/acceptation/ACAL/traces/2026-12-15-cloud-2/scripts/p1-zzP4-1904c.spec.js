import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire } from './_e2lib'
test('1904c', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const a = await creerCal(request, 'P4-1904c', null); R.cal = a
  const trois = async () => { for (const [x, y] of [[300, 260], [560, 260], [560, 320]]) { await page.mouse.click(x, y); await page.waitForTimeout(600) } await page.waitForTimeout(800) }
  const lire = () => page.evaluate(() => ({ labels: [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && / m$/.test((e.textContent || '').trim()) && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().y < 700).map((e) => e.textContent.trim()), indic: [...document.querySelectorAll('.cal-indicateur-valeur')].map((e) => e.textContent.trim().slice(0, 300)) }))
  await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2500)
  await trois(); R.sansZoom = await lire(); await cap(page, 'ACAL1904_7_trois_points_sans_zoom')
  await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2500)
  for (let i = 0; i < 3; i++) { await page.locator('.maplibregl-ctrl-zoom-in').click(); await page.waitForTimeout(1200) }
  await trois(); R.zoom3 = await lire(); await cap(page, 'ACAL1904_8_trois_points_apres_3_zoom_plus')
  ecrire('ACAL1904c', R)
})
