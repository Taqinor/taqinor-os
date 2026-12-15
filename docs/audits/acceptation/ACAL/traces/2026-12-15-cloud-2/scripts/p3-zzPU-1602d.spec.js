import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1602d', async ({ page }) => {
  test.setTimeout(240_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '16', ''); await page.waitForTimeout(2000)
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1602r_5_electrique')
  const body = async () => (await page.locator('body').innerText())
  const grep = (t) => t.split('\n').filter(l => /raccord|hors cha|réserve|panneaux|kWc|P50|ratio/i.test(l))
  r.elec = grep(await body())
  await rail.getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1602r_6_resultats_avant')
  r.res0 = grep(await body())
  const rec = page.getByRole('button', { name: /Recalculer|Simuler|Lancer/ })
  r.recBtns = await rec.allInnerTexts()
  if (await rec.count()) { await rec.first().click(); await page.waitForTimeout(60000) }
  await cap(page, 'ACAL1602r_7_resultats_apres')
  r.res1 = grep(await body())
  r.full = (await body()).slice(0, 4000)
  ecrire('ACAL1602r_d', r)
})
