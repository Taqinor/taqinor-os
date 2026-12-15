import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e1lib'
test('ACAL1840r2', async ({ page, context }) => {
  test.setTimeout(240_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 390, height: 844 })
  const r = {}
  await page.goto(`/calepinage/${process.env.CALID}/client`); await page.waitForTimeout(6000)
  r.texte = (await page.evaluate(() => document.body.innerText)).slice(0, 2500)
  r.tuiles = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="client-tuile"]')].map((e) => { const b = e.getBoundingClientRect(); return e.dataset.testid + '|' + Math.round(b.width) + 'x' + Math.round(b.height) + '|' + e.innerText.replace(/\n/g, ' ') }))
  r.defH = await page.evaluate(() => document.documentElement.scrollWidth)
  await cap(page, 'ACAL1840r2-tel-ecran')
  await page.screenshot({ path: '/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/captures/ACAL1840r2-tel-ecran-page.png', fullPage: true })
  ecrire('ACAL1840r2', r)
  const m = await context.newPage(); await m.setViewportSize({ width: 390, height: 844 })
  await m.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/TelephoneClient.dc.html'); await m.waitForTimeout(4000)
  await m.screenshot({ path: '/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/captures/ACAL1840r2-tel-maquette.png' })
  await m.screenshot({ path: '/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/captures/ACAL1840r2-tel-maquette-page.png', fullPage: true })
})
