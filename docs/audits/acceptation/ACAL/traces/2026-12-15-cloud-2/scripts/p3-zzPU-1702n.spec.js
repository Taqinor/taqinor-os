import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('1702n', async ({ page }) => {
  test.setTimeout(120_000)
  const r = {}
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages#norme'); await page.waitForTimeout(3000)
  const sel = page.locator('#norme')
  r.options = await sel.locator('option').allInnerTexts()
  await sel.scrollIntoViewIfNeeded()
  await cap(page, 'ACAL1702r_n_1_norme_avant')
  const opt = r.options.find(o => /15-100/.test(o))
  await sel.selectOption({ label: opt })
  await page.getByTestId('acal397-norme-enregistrer').click(); await page.waitForTimeout(2500)
  r.msg = await page.getByTestId('acal397-norme-message').innerText().catch(()=>null)
  r.val = await sel.inputValue()
  await cap(page, 'ACAL1702r_n_2_norme_apres')
  ecrire('ACAL1702r_n', r)
})
