import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, CAL } from './_e2lib'
test('2037', async ({ page, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const f = rect({ W: 14, H: 9, n: 11, neededPanels: 11, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' }, lat: 33.57, lng: -7.59 })
  const a = await creerCal(request, 'P4-2037', (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; return d }); R.cal = a
  R.err = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500)
  R.onglets = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map((e) => e.innerText + '|' + (e.dataset.testid || '')))
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(8000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours|Calcul en cours/.test(t)) break }
  await cap(page, 'ACAL2037_1_resultats')
  R.txt = await page.evaluate(() => document.body.innerText.split('\n').filter((l) => /pertes?|borne haute|plafond|incompl|non renseign|Parmi elles/i.test(l)).slice(0, 30))
  R.tids = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((t) => /acal52|perte|borne|incompl|resultat/i.test(t)))
  ecrire('ACAL2037', R)
})
