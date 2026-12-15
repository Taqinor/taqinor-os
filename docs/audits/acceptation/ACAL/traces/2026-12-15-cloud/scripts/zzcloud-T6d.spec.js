import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6 d', async ({ page }) => {
  test.setTimeout(500_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  const rail = () => page.getByTestId('cal-rail-etapes')
  const txt = () => page.evaluate(() => document.body.innerText)
  r.err = await ouvrir(page, id, '?mode=guide'); await page.waitForTimeout(2500)
  await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  const sy0 = await page.evaluate(() => [...document.querySelectorAll('*')].map(e => e.scrollTop).reduce((a, b) => Math.max(a, b), 0))
  const before = await txt()
  await page.getByText('Voir les 26 étapes').first().click(); await page.waitForTimeout(1500)
  r.sy0 = sy0
  r.sy1 = await page.evaluate(() => [...document.querySelectorAll('*')].map(e => e.scrollTop).reduce((a, b) => Math.max(a, b), 0))
  r.etapes = (await txt()).slice(before.length > 0 ? 0 : 0, 14000)
  await cap(page, 'T6_d_voir_etapes')
  // expert production
  await ouvrir(page, id, '?onglet=production&mode=expert'); await page.waitForTimeout(3500)
  r.prod_expert = (await txt()).slice(0, 9000)
  await cap(page, 'T6_d_expert_production')
  ecrire('T6d', r)
})
