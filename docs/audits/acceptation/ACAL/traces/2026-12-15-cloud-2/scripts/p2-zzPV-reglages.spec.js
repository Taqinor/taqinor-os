import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('reglages', async ({ page }) => {
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(3500)
  const R = {}
  R.lignes = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="calx69-ligne-"]')].map(e => e.dataset.testid + ' | ' + e.innerText.split('\n').slice(0,2).join(' / ')))
  await cap(page, 'ACAL2037r_reglages_dbg')
  ecrire('zzPV-reglages', R)
})
