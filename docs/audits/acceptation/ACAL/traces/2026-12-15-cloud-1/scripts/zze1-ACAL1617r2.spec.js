import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('ACAL1617r2', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, 31, '?onglet=economie&mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(15000)
  R.dialog = (await page.evaluate(() => document.body.innerText)).slice(0, 500); R.dlg = await page.getByRole('dialog').allInnerTexts().catch(()=>[])
  await cap(page, 'ACAL1617r2-1-apres-generer')
  const btn = page.getByRole('button', { name: /Confirmer|Continuer|Oui|Générer|Utiliser|Garder/ })
  R.btns = await page.getByRole('button').allInnerTexts()
  R.url1 = page.url(); ecrire('ACAL1617r2', R)
})
