import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
const CLE = 'mismatch_fabricant_pct'
test('1958i', async ({ page, context }) => {
  test.setTimeout(480_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(4000)
  let lig = page.getByTestId(`calx69-ligne-${CLE}`); await lig.scrollIntoViewIfNeeded()
  const val = lig.locator(`[data-testid=calx69-valeur-${CLE}] input, [data-testid=calx69-valeur-${CLE}] select`).first()
  const src = lig.locator(`[data-testid=calx69-source-${CLE}] select`)
  const ref = lig.locator(`[data-testid=calx69-reference-${CLE}] input`)
  R.avant = { val: await val.inputValue(), src: await src.inputValue(), ref: await ref.inputValue() }
  await val.fill(''); await src.selectOption(''); await ref.fill('')
  await page.getByTestId('calx69-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3500)
  R.msg = await page.getByTestId('calx69-message').innerText().catch(() => null)
  R.err = await page.locator('[data-testid^=calx69-erreur-]').allInnerTexts()
  ecrire('ACAL1958i-etat', R)
})
