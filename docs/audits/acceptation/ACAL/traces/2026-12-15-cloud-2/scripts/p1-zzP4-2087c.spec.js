import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2087c', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 34, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  const R = {}
  R.liens = await page.locator('a[href*="devis"]').evaluateAll((a) => a.map((x) => [x.innerText.trim().slice(0, 40), x.getAttribute('href')]))
  R.txt = (await page.locator('body').innerText()).split('\n').filter((l) => /devis/i.test(l)).slice(0, 20)
  ecrire('ACAL2087c', R)
})
