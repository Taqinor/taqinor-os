import { test } from '@playwright/test'
import { amorcer, ecrire, ouvrir, carteRefusee } from './_e2lib'
test('1612', async ({ page, context }) => {
  test.setTimeout(120000)
  const R = {}
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  R.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(5000)
  await page.screenshot({ path: '/home/user/sortie/p1/captures/ACAL1612_1.png' })
  const t = await page.locator('body').innerText()
  R.dureeLignes = t.split('\n').filter(l => /dégradation|Dans la durée|simulation|TOUTES LES ZONES|kWh\/an|écart/i.test(l))
  R.pct = /%\s*\/\s*an|%\/an/.test(t)
  const col = page.getByTestId('cal-panneau-etape'); R.colTxt = (await col.innerText().catch(() => '')).slice(0, 1500)
  await page.mouse.move(1240, 500); await page.mouse.wheel(0, 2000); await page.waitForTimeout(800)
  await page.screenshot({ path: '/home/user/sortie/p1/captures/ACAL1612_2.png' })
  ecrire('ACAL1612', R)
})
