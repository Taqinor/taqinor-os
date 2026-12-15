import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('1412', async ({ page, request }) => {
  test.setTimeout(500_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 6, roofType: 'pitched', pitchDeg: 20 })
  const a = await creerCal(request, 'P1412', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  r.cal = a
  r.err = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(1500)
  const liste = () => page.evaluate(() => document.querySelector('#rp9-areas-list, #rp9-areas')?.innerText ?? null)
  await page.locator('#rp9-add-area').click()
  const box = await page.locator('#rp9-map').boundingBox()
  const coins = [[60, 60], [380, 60], [380, 300], [60, 300]].map(([dx, dy]) => ({ x: box.x + dx, y: box.y + dy }))
  for (const pt of coins) { await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(400) }
  await page.locator('#rp9-finish').click(); await page.waitForTimeout(1500)
  r.apresTrace = await liste()
  await cap(page, 'ACAL1412_1_trace')
  const pose = page.locator('[data-pose-enregistrer]')
  await page.locator('[data-pose-genre]').selectOption('sol')
  await pose.scrollIntoViewIfNeeded(); await pose.click(); await page.waitForTimeout(2000)
  r.statut = await page.locator('#rp9-status').innerText()
  r.apresEnreg = await liste()
  r.poseListe = await page.locator('[data-pose-liste]').innerText()
  r.erreursPose = await page.evaluate(() => [...document.querySelectorAll('[data-pose-erreur],[data-pose-motif-plan]')].map(e => e.innerText).filter(Boolean))
  await cap(page, 'ACAL1412_2_apres_enregistrer_contour')
  r.annulerVisible = await page.locator('[data-pose-annuler]').isVisible()
  ecrire('ACAL1412', r)
})
