import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088j', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const R = {}
  await page.setViewportSize({ width: 390, height: 844 })
  await ouvrir(page, 47, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(3000)
  const t = page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
  const mes = async () => page.evaluate(() => ({ canv: [...document.querySelectorAll('canvas')].filter(c => c.getBoundingClientRect().width > 100).map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }), tiroir: (() => { const b = [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || '') === 'Agrandir ou réduire le panneau du bas'); const r = b.getBoundingClientRect(); return { y: Math.round(r.y), exp: b.getAttribute('aria-expanded') } })() }))
  R.m0 = await mes(); await cap(page, 'ACAL2088r_1422_390_0')
  await t.click(); await page.waitForTimeout(3000); R.m1 = await mes(); await cap(page, 'ACAL2088r_1422_390_deplie')
  await t.click(); await page.waitForTimeout(3000); R.m2 = await mes(); await cap(page, 'ACAL2088r_1422_390_replie')
  ecrire('ACAL2088r_j', R)
})
