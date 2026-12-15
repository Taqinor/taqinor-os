import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088k', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 47, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  R.clair = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  await cap(page, 'ACAL2088r_1828_clair')
  await page.evaluate(() => localStorage.setItem('taqinor-theme', 'dark'))
  await page.reload(); await page.waitForTimeout(500)
  await ouvrir(page, 47, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(3500)
  R.sombre = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  await cap(page, 'ACAL2088r_1828_sombre')
  await page.evaluate(() => localStorage.setItem('taqinor-theme', 'light'))
  ecrire('ACAL2088r_k', R)
})
