import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1253c', async ({ page }) => {
  test.setTimeout(900_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, 28, '?mode=expert'); await page.waitForTimeout(3000)
  const header = await page.getByTestId('cal-projet-sous-titre').innerText()
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(2000)
  await cap(page, 'ACAL1253_4_copie_avant_simulation')
  const avant = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l=>/P50|simulation|onduleur|omis/i.test(l)).slice(0,20)
  await page.getByRole('button', { name: 'Lancer la simulation' }).first().click({ timeout: 10000 }).catch(e=>err.push('sim: '+e.message.slice(0,150)))
  await page.waitForTimeout(60000)
  await cap(page, 'ACAL1253_5_copie_apres_simulation')
  const apres = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l=>/P50|kWh|onduleur|omis|Étape/i.test(l)).slice(0,40)
  ecrire('ACAL1253c', { err, header, avant, apres })
})
