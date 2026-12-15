import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('1833c', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(3000)
  await page.getByText('Saisies électriques', { exact: true }).first().click(); await page.waitForTimeout(3000)
  const F = [['Température minimale', '-5'], ['Température maximale', '70'], ['Longueur de liaison DC', '20'], ['Longueur de liaison AC', '15'], ['Descente de toiture', '6'], ['Coffret vers onduleur', '4'], ['Onduleur vers TGBT', '12'], ['Phases du branchement', '3'], ['Régime de neutre', 'TT']]
  for (const [l, v] of F) { const e = page.getByLabel(new RegExp(l)).first(); if (await e.count()) await e.fill(v); else R['absent ' + l] = true }
  await page.getByTestId('acal153-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('acal153-enregistrer').click(); await page.waitForTimeout(4000)
  R.err = await page.locator('[data-testid^=acal153-erreur],[data-testid=acal153-bandeau]').allInnerTexts()
  R.rail = await page.getByTestId('cal-etape-electrique').innerText()
  await page.getByText('Verdict électrique', { exact: true }).first().click(); await page.waitForTimeout(4000)
  R.verdict = (await page.getByText('Dossier électrique').first().locator('xpath=ancestor::*[3]').innerText().catch(() => '')).slice(0, 2500)
  ecrire('ACAL1833c', R)
})
