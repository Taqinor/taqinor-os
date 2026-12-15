import { test } from '@playwright/test'
import { ecrire } from './_e2lib'
test('1240', async ({ page }) => {
  const R = {}
  for (const [w,h] of [[1440,900],[390,844]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto('http://localhost:4173/proposition/ROB6RAz16pCZFa0nR8-89u4QLnMNzR34XpS0Byuy69I'); await page.waitForTimeout(4000)
    await page.screenshot({ path: '/home/user/sortie/p1/captures/ACAL1240_'+w+'.png' })
    R[w] = (await page.locator('body').innerText()).slice(0,500)
  }
  ecrire('ACAL1240', R)
})
