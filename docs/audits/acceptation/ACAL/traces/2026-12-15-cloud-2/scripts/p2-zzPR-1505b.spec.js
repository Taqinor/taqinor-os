import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1505rb', async ({ page }) => {
  test.setTimeout(300_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 35, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3500)
  const c = page.getByText('De la consommation', { exact: false }).first()
  await c.scrollIntoViewIfNeeded()
  r.carteHtml = await c.evaluate(e => { let p = e; for (let i = 0; i < 3; i++) p = p.parentElement || p; return p.innerText })
  await page.screenshot({ path: '/home/user/sortie/p2/captures/ACAL1505r_3_carte_couverture.png' })
  await page.getByText('Comparer les poses').first().click(); await page.waitForTimeout(25000)
  const row = page.locator('#rp9-compare tr', { hasText: '0° · plein sud · paysage' }).first()
  await row.scrollIntoViewIfNeeded(); r.row = await row.innerText()
  await page.screenshot({ path: '/home/user/sortie/p2/captures/ACAL1505r_4_ligne_0_plein_sud.png' })
  ecrire('ACAL1505rb', r)
})
