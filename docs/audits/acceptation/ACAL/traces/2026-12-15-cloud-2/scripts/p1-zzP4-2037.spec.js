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
  await page.getByRole('button', { name: 'Lancer la simulation' }).first().click()
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(8000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours|Calcul en cours|Lancer la simulation/.test(t)) break }
  await page.waitForTimeout(3000)
  await cap(page, 'ACAL2037_1_resultats_apres_simulation')
  const lire = () => page.evaluate(() => ({ lignes: document.body.innerText.split('\n').filter((l) => /pertes?\b|borne haute|plafond|incompl|non renseign|Parmi elles|non compt/i.test(l)).slice(0, 30), tids: [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((t) => /acal52|perte|borne|incompl|socle|mention/i.test(t)) }))
  R.production = await lire()
  await page.getByTestId('cal-onglet-pertes').click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL2037_2_onglet_pertes'); R.pertes = await lire()
  R.mention = await page.evaluate(() => { const m = document.querySelector('[data-testid=acal52-mention]'); const s = document.querySelector('[data-testid=acal52-socle-manquant]'); return { m: m?.innerText, s: s?.innerText, n: s ? s.querySelectorAll('li').length : null } })
  await page.getByTestId('cal-onglet-postes-pertes').click(); await page.waitForTimeout(2500); await cap(page, 'ACAL2037_3_postes_pertes'); R.postes = await lire()
  await page.getByTestId('cal-onglet-production').click(); await page.waitForTimeout(2500); await cap(page, 'ACAL2037_4_production_retour')
  ecrire('ACAL2037', R)
})
