import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2086rb', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 37, ''); await page.waitForTimeout(1500)
  const kwh = () => page.evaluate(() => document.body.innerText.split('\n').filter(l => /kWh/.test(l)))
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  r.panneaux = await page.evaluate(() => document.querySelector('[data-testid=cal-sur-carte-resume]')?.innerText ?? null)
  await page.locator('[data-testid=cal-sur-carte-resume]').screenshot({ path: '/home/user/sortie/p2/captures/ACAL2086r2_6_puce_panneaux.png' }).catch(() => {})
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3500)
  r.resultats = await kwh(); await cap(page, 'ACAL2086r2_7_resultats')
  r.onglets = await page.evaluate(() => [...document.querySelectorAll('[role=tab], [role=tablist] button')].map(e => e.innerText))
  const prod = page.getByRole('tab', { name: /Production/i }).or(page.getByRole('button', { name: /^Production/i })).first()
  if (await prod.count()) { await prod.click(); await page.waitForTimeout(2500); r.production = await kwh(); await cap(page, 'ACAL2086r2_8_production') }
  ecrire('ACAL2086r2b', r)
})
