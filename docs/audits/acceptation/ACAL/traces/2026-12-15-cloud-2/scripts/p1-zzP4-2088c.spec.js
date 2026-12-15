import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088c', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 34, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const champ = page.getByLabel('Retrait latéral (m)').first()
  await champ.scrollIntoViewIfNeeded(); R.avant = await champ.inputValue(); R.sousTitreAvant = await page.getByTestId('cal-projet-sous-titre').innerText()
  await cap(page, 'ACAL2088_c_retrait_avant')
  await champ.fill('1.5'); await champ.blur(); await page.waitForTimeout(3000)
  R.apres = await champ.inputValue(); R.sousTitreApres = await page.getByTestId('cal-projet-sous-titre').innerText()
  R.msgs = (await page.locator('body').innerText()).split('\n').filter((l) => /retrait/i.test(l)).slice(0, 12)
  await cap(page, 'ACAL2088_c_retrait_apres')
  ecrire('ACAL2088c', R)
})
