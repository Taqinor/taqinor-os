import { test } from '@playwright/test'
import fs from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_t1lib'
test('ACAL1629', async ({ page, context }) => {
  test.setTimeout(200_000)
  const id = fs.readFileSync(OUT + '/T8-cal2-id.txt', 'utf8').trim()
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id, '?mode=expert')
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  await page.getByRole('tab', { name: /Optimiser/ }).click().catch(async () => { await page.getByText('Optimiser', { exact: true }).first().click() }); await page.waitForTimeout(2500)
  r.boutons = await page.getByRole('button').evaluateAll(es => es.map(e => (e.dataset.testid || '') + '|' + e.innerText.replace(/\n/g, ' ').slice(0, 60)).filter(x => /ptimis|balay|lancer/i.test(x)))
  const t = await page.evaluate(() => document.body.innerText); const i = t.indexOf('Optimiser pour'); r.texte = t.slice(Math.max(0, i - 600), i + 900).replace(/\s+/g, ' ')
  r.meteo = (t.match(/[^.]*(pluriannuel|année type|série horaire|fenêtre)[^.]*\./gi) || []).slice(0, 6)
  await cap(page, 'ACAL1629_1_optimiser')
  fs.writeFileSync(OUT + '/ACAL1629.json', JSON.stringify(r, null, 1))
})
