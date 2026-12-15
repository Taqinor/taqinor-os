import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e2lib'
const LEADS = (process.env.PW_LEADS || '63,65,67').split(',')
test('fiches', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 1100 })
  const R = {}
  for (const l of LEADS) {
    await page.goto('http://localhost:4173/crm/leads/' + l); await page.waitForTimeout(5000)
    const t = await page.evaluate(() => document.body.innerText)
    R[l] = (t.match(/[^\n]*(panneau|kWc|kWh|Recalcul|Conception|calcul)[^\n]*/gi) || []).slice(0, 25)
    await cap(page, 'PWfiche_' + l + (process.env.PW_SUF || ''))
  }
  ecrire('PWfiches' + (process.env.PW_SUF || ''), R)
})
