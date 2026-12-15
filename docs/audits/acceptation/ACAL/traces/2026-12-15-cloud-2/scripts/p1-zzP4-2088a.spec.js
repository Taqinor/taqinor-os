import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088a', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 34, '?mode=expert'); await page.waitForTimeout(2000)
  for (const e of ['Toit', 'Panneaux', 'Électrique', 'Résultats']) {
    await page.getByTestId('cal-rail-etapes').getByText(e, { exact: true }).click(); await page.waitForTimeout(2500)
    R[e] = (await page.getByRole('button').allInnerTexts()).map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean)
    R[e + '_labels'] = (await page.locator('label').allInnerTexts()).map((t) => t.trim()).filter((t) => /retrait|bord|rive|cadre/i.test(t))
    R[e + '_txt'] = (await page.locator('body').innerText()).split('\n').filter((l) => /retrait|Comparer|Appliquer|accès solaire|%/i.test(l)).slice(0, 15)
    await cap(page, 'ACAL2088_a_' + e)
  }
  ecrire('ACAL2088a', R)
})
