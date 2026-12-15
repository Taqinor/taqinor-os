import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, ecrire, OUT } from './_e2lib'
test('1239rf', async ({ page }) => {
  test.setTimeout(200_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 39, '?mode=expert'); await page.waitForTimeout(6000)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Économie', exact: true }).click(); await page.waitForTimeout(3000)
  const l = page.getByText(/Économie année 1/).first(); await l.scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 0))
  const box = await l.evaluate(e => { const r = e.getBoundingClientRect(); return { y: r.y } })
  await page.screenshot({ path: `${OUT}/captures/ACAL1239r_economie_tableau.png`, clip: { x: 108, y: Math.max(0, box.y - 120), width: 1300, height: 300 } })
  ecrire('ACAL1239r_f', box)
})
