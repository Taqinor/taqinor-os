import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088b', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const R = {}
  await page.setViewportSize({ width: 768, height: 1024 })
  await ouvrir(page, 34, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL2088_b_768_initial')
  R.tiroirs = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((t) => /tiroir|drawer|sheet|poignee|deplier|replier/i.test(t)))
  R.hist = await page.getByRole('button', { name: /plier|tiroir|Agrandir|Réduire/i }).allInnerTexts()
  ecrire('ACAL2088b', R)
})
