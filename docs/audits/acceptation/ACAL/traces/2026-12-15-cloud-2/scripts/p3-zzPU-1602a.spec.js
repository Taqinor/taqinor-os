import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1602a', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '16', ''); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'Modifier une chaîne' }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1602r_1_modifier_chaine')
  r.btns = await page.getByRole('button').evaluateAll(b => b.map(x => (x.getAttribute('data-testid') || '') + '|' + x.innerText.trim().slice(0,50)))
  r.txt = await page.locator('body').innerText()
  ecrire('ACAL1602r_a', r)
})
