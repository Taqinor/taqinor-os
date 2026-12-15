import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2037 cadrage + rapport', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 42, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  const p = page.getByText(/C'est un plafond/).first()
  R.plafond = await p.innerText().catch(() => null)
  await p.scrollIntoViewIfNeeded(); await page.waitForTimeout(800)
  await cap(page, 'ACAL2037r_incomplet_3_plafond')
  R.mentionP50 = await page.getByText(/borne haute —/).first().innerText().catch(() => null)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(15000)
  await cap(page, 'ACAL2037r_incomplet_4b_documents')
  R.txt = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l=>/rapport|étude|borne|PDF/i.test(l)).slice(0,30); R.btns = await page.evaluate(() => [...document.querySelectorAll('button,a')].map(e => (e.dataset.testid||'') + '|' + e.innerText.replace(/\n/g,' ').slice(0,60)).filter(t => /rapport|étude|etude|pdf|tel/i.test(t)))
  ecrire('ACAL2037r_cadrage2', R)
})
