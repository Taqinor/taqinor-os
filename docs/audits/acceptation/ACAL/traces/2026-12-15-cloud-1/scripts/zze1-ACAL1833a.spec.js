import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('1833a', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(4000)
  const sel = page.locator('#norme'); await sel.scrollIntoViewIfNeeded()
  R.avant = { v: await sel.inputValue(), opts: await sel.locator('option').allInnerTexts(), vals: await sel.locator('option').evaluateAll(o=>o.map(x=>x.value)), ref: await page.locator('#norme-reference').inputValue() }
  const v = R.avant.vals.find((x) => x)
  await sel.selectOption(v); await page.locator('#norme-reference').fill('NF C 15-100 (démo)')
  await page.getByTestId('acal397-norme-enregistrer').click(); await page.waitForTimeout(3000)
  R.msg = await page.getByTestId('acal397-norme-message').innerText().catch(() => null); R.err = await page.getByTestId('acal397-norme-erreur').innerText().catch(() => null)
  await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(3000)
  await page.getByText('Verdict électrique', { exact: true }).first().click(); await page.waitForTimeout(4000)
  R.verdict = (await page.getByText('Dossier électrique').first().locator('xpath=ancestor::*[3]').innerText().catch(() => '')).slice(0, 1500)
  await cap(page, 'ACAL1833a-verdict')
  ecrire('ACAL1833a', R)
})
