import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('2086b', async ({ page, request }) => {
  test.setTimeout(600_000)
  const r = { echant: [] }
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 12, roofType: 'pitched', pitchDeg: 20 })
  const a = await creerCal(request, 'P2086b', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  r.cal = a
  let fin = false, nAltere = 0
  await page.context().route(/\/calepinage\/calepinages\/\d+\/resultat\//, async (route) => {
    if (fin || route.request().method() !== 'GET') return route.continue()
    try { const rep = await route.fetch(); const j = await rep.json(); j.simulation_automatique = { ...(j.simulation_automatique || {}), en_cours: true, job_id: 'etalon-p2' }; nAltere++; await route.fulfill({ response: rep, json: j }) } catch { route.continue() }
  })
  r.err = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click()
  const t0 = Date.now()
  const lire = () => page.evaluate(() => ({ puce: document.querySelector('[data-testid=cal-puce-simulation-en-cours]')?.innerText ?? null, enCours: (document.body.innerText.match(/Simulation en cours[^\n]*/g) || []).slice(0, 2) }))
  for (const s of [5, 30, 65, 75]) {
    await page.waitForTimeout(Math.max(0, s * 1000 - (Date.now() - t0)))
    r.echant.push({ s, ...(await lire()), nAltere })
    if (s === 5 || s === 75) await cap(page, `ACAL2086_4_panneaux_t${s}`)
  }
  // Résultats pendant en_cours
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  r.resultatsEnCours = await page.evaluate(() => (document.body.innerText.match(/Simulation en cours[^\n]*/g) || []))
  await cap(page, 'ACAL2086_5_resultats_en_cours')
  const prod = page.getByRole('tab', { name: /Production/ }); r.tabProd = await prod.count()
  if (r.tabProd) { await prod.first().click(); await page.waitForTimeout(2000); r.prodEnCours = await page.evaluate(() => (document.body.innerText.match(/Simulation en cours[^\n]*/g) || [])); await cap(page, 'ACAL2086_6_production_en_cours') }
  // fin du retard : la vraie simulation part
  fin = true
  const b = page.getByTestId('calx48-lancer-bouton'); r.lancer = await b.count(); if (r.lancer) { await b.scrollIntoViewIfNeeded(); await b.click() }
  await page.waitForTimeout(25000)
  r.p50Resultats = await page.evaluate(() => document.body.innerText.match(/PRODUCTION ANNUELLE[^\n]*\n?[^\n]*/i)?.[0] ?? null)
  await cap(page, 'ACAL2086_7_resultats_fin')
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  r.panneauxFin = await page.evaluate(() => document.querySelector('[data-testid=cal-barre-projet]')?.innerText + ' || ' + (document.body.innerText.match(/[^\n]*\d[  ]?\d{3}[^\n]*kWh[^\n]*/g) || []).slice(0, 6).join(' | '))
  await cap(page, 'ACAL2086_8_panneaux_fin')
  ecrire('ACAL2086b', r)
})
