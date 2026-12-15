import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e2lib'
const CLE = 'rendement_specifique_max_kwh_kwc'
test('regset', async ({ page }) => {
  test.setTimeout(100_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages'); await page.getByTestId('calx69-ecran').waitFor(); await page.waitForTimeout(3000)
  const inp = page.getByTestId('calx69-valeur-' + CLE).locator('input').first()
  const sel = page.getByTestId('calx69-source-' + CLE).locator('select')
  const v = process.env.VAL || ''
  await inp.fill(v); if (v) await sel.selectOption({ label: 'Saisie' }); else await sel.selectOption('')
  await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3000)
  await page.reload(); await page.getByTestId('calx69-ecran').waitFor(); await page.waitForTimeout(3000)
  const o = { val: await inp.inputValue(), src: await sel.inputValue(), msg: null }
  ecrire('regset', o)
})
