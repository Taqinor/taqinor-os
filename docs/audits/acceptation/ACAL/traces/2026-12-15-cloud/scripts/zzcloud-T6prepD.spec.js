import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
import { ouvrirOnglet } from './_t3lib'
test('T6 prep D', async ({ page }) => {
  test.setTimeout(450_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500)
  r.onglets = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map(e => e.innerText + '|' + (e.dataset.testid || '')))
  r.boutons = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => (e.dataset.testid || '') + '|' + e.innerText.trim()).filter(t => /lanc|simul|calcul/i.test(t)))
  await cap(page, 'T6prep_9_resultats')
  const t0 = Date.now()
  for (let i = 0; i < 14; i++) { await page.waitForTimeout(10000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours/.test(t)) break }
  r.dureeAttente = Date.now() - t0
  r.boutons2 = await page.evaluate(() => [...document.querySelectorAll('button,[role=button]')].filter(e => e.offsetParent).map(e => (e.dataset.testid || '') + '|' + e.innerText.trim().slice(0,60)).filter(t => /lanc|simul|calcul|relanc/i.test(t)))
  r.panneau = await page.evaluate(() => (document.querySelector('[data-testid=cal-panneau-etape]')?.innerText || document.body.innerText).slice(0, 3500))
  await cap(page, 'T6prep_10_apres_simuler')
  ecrire('T6prepD', r)
})
