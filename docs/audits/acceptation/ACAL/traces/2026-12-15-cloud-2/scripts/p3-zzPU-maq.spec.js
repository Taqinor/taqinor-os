import { test } from '@playwright/test'
import { OUT } from './_e2lib'
test('maq', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Schema.dc.html'); await page.waitForTimeout(3000)
  await page.screenshot({ path: `${OUT}/captures/ACAL1551r_5_maquette.png` })
})
