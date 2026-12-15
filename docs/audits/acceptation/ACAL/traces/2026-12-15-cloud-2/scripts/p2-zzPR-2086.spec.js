import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('2086r', async ({ page, request }) => {
  test.setTimeout(600_000)
  const r = { ech: [] }
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 12, roofType: 'pitched', pitchDeg: 20 })
  const a = await creerCal(request, 'PR2086', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  r.cal = a
  let fin = false, nAltere = 0
  await page.context().route(/\/calepinage\/calepinages\/\d+\/resultat\//, async (route) => {
    if (fin || route.request().method() !== 'GET') return route.continue()
    try { const rep = await route.fetch(); const j = await rep.json(); j.simulation_automatique = { ...(j.simulation_automatique || {}), en_cours: true, job_id: 'etalon-p2' }; nAltere++; await route.fulfill({ response: rep, json: j }) } catch { route.continue() }
  })
  await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click()
  await page.waitForTimeout(3000)
  const bt = page.getByTestId('cal-panneaux-retirer-un'); if (await bt.count() && !(await bt.isDisabled())) { await bt.click(); await page.waitForTimeout(1500) }
  const bouton = page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
  const w = page.waitForResponse((x) => x.request().method() !== 'GET' && /\/layout\/$/.test(new URL(x.url()).pathname), { timeout: 60000 }); await bouton.click(); r.save = (await w).status()
  const t0 = Date.now()
  const puce = () => page.evaluate(() => document.querySelector('[data-testid=cal-sur-carte-resume]')?.innerText ?? null)
  for (const s of [5, 35, 70]) {
    await page.waitForTimeout(Math.max(0, s * 1000 - (Date.now() - t0)))
    r.ech.push({ s, nAltere, puce: await puce() })
  }
  await page.locator('[data-testid=cal-sur-carte-resume]').screenshot({ path: '/home/user/sortie/p2/captures/ACAL2086r2_1_puce_t70_en_cours.png' }).catch(() => {})
  await cap(page, 'ACAL2086r2_1b_panneaux_t70')
  fin = true; const tLeve = Date.now()
  r.apresLevee = []
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(3000); const p = await puce(); r.apresLevee.push({ dt: Math.round((Date.now() - tLeve) / 1000), puce: p }); if (p && /kWh/.test(p) && !/en cours/i.test(p)) break }
  r.urlMemePage = page.url()
  await cap(page, 'ACAL2086r2_2_panneaux_apres_fin')
  await page.locator('[data-testid=cal-sur-carte-resume]').screenshot({ path: '/home/user/sortie/p2/captures/ACAL2086r2_2_puce_apres_fin.png' }).catch(() => {})
  // Production / Résultats
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  r.resultatsTxt = await page.evaluate(() => (document.body.innerText.match(/[^\n]*\d[  ]?\d{3}[^\n]*kWh[^\n]*/g) || []).slice(0, 8))
  r.p50Resultats = await page.evaluate(() => document.body.innerText.match(/PRODUCTION ANNUELLE[^\n]*\n?[^\n]*/i)?.[0] ?? null)
  await cap(page, 'ACAL2086r2_3_resultats')
  const prod = page.getByRole('tab', { name: /Production/ }); r.tabProd = await prod.count()
  if (r.tabProd) { await prod.first().click(); await page.waitForTimeout(2500); r.prodTxt = await page.evaluate(() => (document.body.innerText.match(/[^\n]*\d[  ]?\d{3}[^\n]*kWh[^\n]*/g) || []).slice(0, 8)); await cap(page, 'ACAL2086r2_4_production') }
  // pose modifiée non enregistrée
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  r.avantModif = await puce()
  const b = page.getByTestId('cal-panneaux-retirer-un'); r.retirerCount = await b.count()
  if (r.retirerCount) { r.retirerDisabled = await b.isDisabled(); if (!r.retirerDisabled) { await b.click(); await page.waitForTimeout(2500) } }
  r.apresModif = await puce(); r.entete = await page.locator('[data-testid=cal-barre-projet]').innerText()
  await cap(page, 'ACAL2086r2_5_pose_modifiee_non_enregistree')
  ecrire('ACAL2086r2', r)
})
