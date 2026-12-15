import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap } from './_e2lib'
const M = '/home/user/pile/docs/audits/l5-calepinage'
test('PT1802c maquettes', async ({ page, browser }) => {
  test.setTimeout(300_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const [v, d] of []) for (const f of []) {
    await page.goto(`file://${M}/${d}/${f}.dc.html`); await page.waitForTimeout(2500)
    await page.screenshot({ path: `/home/user/sortie/p3/captures/ACAL1802r_mq_${v}_${f}.png` })
  }
  await carteRefusee(page.context()); await amorcer(page)
  await page.addInitScript(() => localStorage.setItem('taqinor-theme', 'dark'))
  await ouvrir(page, '17', ''); await page.waitForTimeout(2000); await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1802r_reel_dark_toit')
})
