import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('recalc', async ({ page }) => {
  test.setTimeout(400_000)
  const id = readFileSync(OUT + '/P6-sim-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { net: [] }
  page.on('response', (x) => { if (x.request().method() !== 'GET' || /resultat|simul/.test(x.url())) r.net.push(x.request().method() + ' ' + x.status() + ' ' + x.url().replace(/^.*\/api/, '')) })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  r.net.push('--- clic Recalculer')
  await page.getByTestId('calx48-lancer-bouton').click()
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(6000); r.t = i * 6 }
  r.txt = await page.evaluate(() => document.body.innerText.match(/Ce qui manque encore[\s\S]{0,1500}/)?.[0])
  await cap(page, 'ACAL1607_recalc')
  ecrire('recalc', r)
})
