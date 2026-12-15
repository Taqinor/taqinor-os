import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('ACAL2034c', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/T8-cal2-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  const cl = page.locator('#rp9-obstacle-clear'); await cl.scrollIntoViewIfNeeded(); await cl.click(); await page.waitForTimeout(2000)
  await cap(page, 'ACAL2034_C0_efface')
})
