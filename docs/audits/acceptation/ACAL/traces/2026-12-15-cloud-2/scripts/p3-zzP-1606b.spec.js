import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('ACAL1606b', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.err = await ouvrir(page, 2, process.env.QS || ''); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  const tuile = page.locator('[data-tuile=ecart-pvgis]')
  r.n = await tuile.count()
  if (r.n) { await tuile.scrollIntoViewIfNeeded(); r.tuile = await tuile.innerText() }
  await cap(page, 'ACAL1606_' + process.env.TAG + (process.env.QS ? '_expert' : '_guide'))
  r.note = await page.locator('[data-testid=acal854-ecart-pvgis]').allInnerTexts()
  ecrire('ACAL1606' + process.env.TAG + (process.env.QS ? 'x' : 'g'), r)
})
