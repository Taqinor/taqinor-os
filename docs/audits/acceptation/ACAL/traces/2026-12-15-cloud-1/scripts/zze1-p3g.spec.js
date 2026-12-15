import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_e1lib'
test('p3g', async ({ page, context }) => {
  test.setTimeout(300000); await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(2000)
  const o = {}
  await page.locator('select', { has: page.locator('option', { hasText: 'Dyness 10 kWh' }) }).selectOption({ label: 'Batterie Dyness 10 kWh — 9,22 kWh utiles' })
  await page.locator('#acal167-strategie').selectOption({ label: 'Autoconsommation' })
  await page.locator('#acal167-couplage').selectOption({ label: 'AC' }).catch(() => {})
  await page.waitForTimeout(1500)
  const np = page.getByLabel('Nombre de packs'); if (await np.count()) await np.fill('1')
  await page.waitForTimeout(3000)
  o.texteBat = await page.evaluate(() => { const e = document.getElementById('acal167-strategie'); let p = e; for (let i = 0; i < 8 && p.parentElement; i++) p = p.parentElement; return p.innerText.slice(0, 1800) })
  await page.locator('#acal167-strategie').scrollIntoViewIfNeeded(); await cap(page, 'ACAL970r-5-batterie-declaree')
  await page.getByRole('button', { name: 'Enregistrer et relancer la simulation' }).click(); await page.waitForTimeout(45000)
  o.msgs = await page.evaluate(() => (document.body.innerText.match(/[^\n]*(batterie|Batterie)[^\n]*/g) || []).slice(0, 25))
  await cap(page, 'ACAL970r-6-batterie-apres-calcul')
  await page.getByRole('tab', { name: 'Production', exact: true }).click(); await page.waitForTimeout(2500)
  o.parPan = await page.getByTestId('cal236-par-pan').innerText().catch(() => null)
  o.prod = await page.evaluate(() => (document.body.innerText.match(/PRODUCTION ANNUELLE[^\n]*\n[^\n]*|[^\n]*(autonomie|autoconsomm)[^\n]*/gi) || []).slice(0, 12))
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(1500)
  writeFileSync(OUT + '/zze1-p3g.json', JSON.stringify(o, null, 1))
  await page.locator('#acal167-strategie').selectOption({ index: 0 }); await page.locator('#acal167-couplage').selectOption({ index: 0 })
  await page.locator('select', { has: page.locator('option', { hasText: 'Dyness 10 kWh' }) }).selectOption({ index: 0 }); await page.getByLabel('Nombre de packs').fill('')
  await page.getByRole('button', { name: 'Enregistrer et relancer la simulation' }).click(); await page.waitForTimeout(40000)
})
