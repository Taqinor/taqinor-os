import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e2lib'
test('2019b', async ({ page }) => {
  test.setTimeout(120_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await page.goto('http://localhost:4173/crm/leads/5'); await page.waitForTimeout(5000)
  R.t = await page.evaluate(() => document.body.innerText)
  R.kwh = (R.t.match(/[^\n]*kWh[^\n]*/g) || []).slice(0, 30)
  await cap(page, 'ACAL2019_3_fiche_lead')
  ecrire('2019b', R)
})
