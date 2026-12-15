import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
const LIGNE = 'salissure_mensuelle_pct'
test('2037 vider reglage', async ({ page }) => {
  test.setTimeout(200_000)
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(3500)
  const l = page.getByTestId(`calx69-ligne-${LIGNE}`)
  await l.scrollIntoViewIfNeeded()
  const R = { avant: await l.evaluate(e => ({ v: e.querySelector('[data-testid^=calx69-valeur] input, [data-testid^=calx69-valeur] textarea')?.value, s: e.querySelector('[data-testid^=calx69-source] select')?.value, r: e.querySelector('[data-testid^=calx69-reference] input')?.value })) }
  await cap(page, 'ACAL2037r_reglage_avant')
  const val = l.locator('[data-testid^=calx69-valeur]').locator('input,textarea').first()
  await val.fill(''); await l.locator('[data-testid^=calx69-source] select').selectOption(''); await l.locator('[data-testid^=calx69-reference] input').fill('')
  await cap(page, 'ACAL2037r_reglage_vide')
  await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3000)
  R.msg = await page.evaluate(() => [document.querySelector('[data-testid=calx69-message]')?.innerText, document.querySelector('[data-testid=calx69-erreur-generale]')?.innerText])
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(3500)
  R.apres = await page.getByTestId(`calx69-ligne-${LIGNE}`).evaluate(e => ({ v: e.querySelector('[data-testid^=calx69-valeur] input, [data-testid^=calx69-valeur] textarea')?.value, s: e.querySelector('[data-testid^=calx69-source] select')?.value }))
  ecrire('ACAL2037r_reglage', R)
})
