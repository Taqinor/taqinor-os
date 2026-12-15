import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('ACAL1839b', async ({ page }) => {
  test.setTimeout(250_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { err: [] }
  page.on('console', m => { if (m.type() === 'error') r.err.push(m.text().slice(0, 140)) })
  // toit plat
  await page.goto('/calepinage/14/client'); await page.waitForTimeout(15000); await cap(page, 'ACAL1839_bur_14_plat')
  // légende allumée dans l'atelier puis vue client
  await ouvrir(page, 13, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  const t = page.locator('#rp9-heatmap-toggle'); await t.scrollIntoViewIfNeeded()
  if ((await t.getAttribute('aria-pressed')) !== 'true') { await t.click(); await page.waitForTimeout(2500) }
  r.heat = await t.getAttribute('aria-pressed'); await cap(page, 'ACAL1839_leg_1_atelier_allume')
  await page.locator('a:visible, button:visible, [role=button]:visible', { hasText: 'Montrer au client' }).first().click({ force: true }); await page.waitForTimeout(15000)
  r.url = page.url(); await cap(page, 'ACAL1839_leg_2_client_apres')
  await page.locator('a:visible, button:visible', { hasText: 'Retour à l' }).first().click(); await page.waitForTimeout(8000)
  r.url2 = page.url(); r.heat2 = await page.locator('#rp9-heatmap-toggle').getAttribute('aria-pressed').catch(() => null)
  await cap(page, 'ACAL1839_leg_3_atelier_retour')
  ecrire('ACAL1839b', r)
})
