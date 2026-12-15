import { test } from '@playwright/test'
import { amorcer, ecrire } from './_e1lib'
test('restaurer', async ({ page }) => {
  test.setTimeout(250_000)
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(4000)
  const lig = page.getByTestId('calx69-ligne-mode_meteo'); await lig.scrollIntoViewIfNeeded()
  await lig.locator('[data-testid=calx69-valeur-mode_meteo] select').selectOption('pluriannuel')
  await lig.locator('[data-testid=calx69-source-mode_meteo] select').selectOption({ index: 1 })
  await lig.locator('[data-testid=calx69-reference-mode_meteo] input').fill('démonstration faux PVGIS')
  await page.getByTestId('calx69-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3500)
  r.message = await page.getByTestId('calx69-message').innerText().catch(() => null)
  r.erreurs = await page.locator('[data-testid^=calx69-erreur-]').allInnerTexts()
  await page.reload(); await page.waitForTimeout(4000)
  const l2 = page.getByTestId('calx69-ligne-mode_meteo'); r.ligne = await l2.innerText()
  r.mode = await l2.locator('[data-testid=calx69-valeur-mode_meteo] select').inputValue()
  const f = page.getByTestId('calx69-ligne-fenetre_annees'); r.fenetre = await f.locator('input,select').first().inputValue().catch(()=>null)
  ecrire('ACAL1958-restauration', r)
})
