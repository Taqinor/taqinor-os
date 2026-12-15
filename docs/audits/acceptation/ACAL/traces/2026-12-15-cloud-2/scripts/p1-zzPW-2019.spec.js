import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
const kwh = (t) => [...new Set((t.match(/[^\n]*kWh[^\n]*/g) || []).map(x => x.trim().slice(0, 140)))].slice(0, 14)
test('2019', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 71, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  R.avant = kwh(await page.evaluate(() => document.body.innerText))
  const posts = []; page.on('request', q => { if (q.method() !== 'GET') posts.push(q.method() + ' ' + q.url().slice(-50)) })
  await page.getByRole('button', { name: 'Recalculer' }).first().click()
  for (let i = 0; i < 15; i++) { await page.waitForTimeout(2000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours/.test(t) && i > 2) break }
  R.posts = posts
  R.resultats = kwh(await page.evaluate(() => document.body.innerText)); await cap(page, 'ACAL2019r_1_resultats')
  R.entete = await page.getByTestId('cal-coque').innerText().then(t => t.slice(0, 200))
  await page.goto('http://localhost:4173/crm/leads/70'); await page.waitForTimeout(5000)
  R.fiche = kwh(await page.evaluate(() => document.body.innerText)); await cap(page, 'ACAL2019r_2_fiche')
  await ouvrir(page, 71, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByText('Montrer au client').first().click(); await page.waitForTimeout(5000)
  R.client = kwh(await page.evaluate(() => document.body.innerText)); await cap(page, 'ACAL2019r_3_client')
  ecrire('PW2019', R)
})
