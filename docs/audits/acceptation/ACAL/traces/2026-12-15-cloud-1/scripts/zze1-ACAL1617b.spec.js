import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('ACAL1617 devis', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, 50, '?onglet=economie&mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(8000)
  R.url = page.url(); R.texte = (await page.evaluate(() => document.body.innerText)).slice(0, 1500)
  await cap(page, 'ACAL1617-apres-generer-devis')
  ecrire('ACAL1617b', R)
})
