import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, CAL } from './_t1lib'
test('ACAL2038', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T4-2038', null, { gps_lat: '31.63', gps_lng: '-8.0', facture_ete: '600' })
  await page.setViewportSize({ width: 1440, height: 900 })
  const writes = []
  page.on('request', (q) => { if (!['GET', 'HEAD', 'OPTIONS'].includes(q.method()) && /127\.0\.0\.1:8001|\/api\//.test(q.url())) writes.push(Date.now() + ' ' + q.method() + ' ' + q.url().replace(/^https?:\/\/[^/]+/, '')) })
  page.on('response', async (rp) => { if (rp.request().method() === 'POST' && /layout/.test(rp.url())) writes.push('REP ' + rp.status() + ' ' + rp.url().replace(/^https?:\/\/[^/]+/, '')) })
  const r = { id, pas: {}, writes }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  const lire = () => page.evaluate(() => ({ etat: document.querySelector('[data-testid=cal-etat-enregistrement]')?.innerText || null, barre: document.querySelector('[data-testid=cal-enregistrer-calepinage]')?.innerText, entete: document.querySelector('[data-testid=cal-barre-projet]')?.innerText.replace(/\n+/g, ' | '), brouillon: (document.body.innerText.match(/[^\n]*(brouillon|Brouillon)[^\n]*/g) || []), status: document.querySelector('#rp9-status')?.innerText, sous: document.querySelector('[data-testid=cal-projet-sous-titre]')?.innerText }))
  r.pas.ouverture = await lire(); await cap(page, 'ACAL2038_1_ouverture')
  const m = page.locator('#rp9-map'); const b = await m.boundingBox(); r.boite = b
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2
  const pts = [[cx - 70, cy - 55], [cx + 70, cy - 55], [cx + 70, cy + 55], [cx - 70, cy + 55]]
  for (let i = 0; i < 3; i++) { await page.mouse.click(pts[i][0], pts[i][1]); await page.waitForTimeout(600) }
  await page.mouse.dblclick(pts[3][0], pts[3][1]); await page.waitForTimeout(4000)
  r.pas.apresTrace = await lire(); await cap(page, 'ACAL2038_2_apres_trace')
  const enr = page.getByRole('button', { name: /Enregistrer le calepinage/ }).filter({ visible: true }).first()
  r.boutonEnreg = await enr.count()
  if (r.boutonEnreg) {
    const t0 = Date.now(); await enr.click()
    await page.waitForTimeout(3000); r.pas.t3s = await lire(); r.pas.t3s.dt = Date.now() - t0; await cap(page, 'ACAL2038_3_apres_3s')
    await page.waitForTimeout(13000); r.pas.t16s = await lire(); r.pas.t16s.dt = Date.now() - t0; await cap(page, 'ACAL2038_4_apres_16s')
  }
  const l = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json()
  r.doc = { zones: l.roof_layout?.zones?.length, panneaux: l.roof_layout?.zones?.[0]?.geometry?.panels?.length, result: l.roof_layout?.result }
  await page.goto(`/calepinage/${id}`); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(4000)
  r.pas.rouvert = await lire(); await cap(page, 'ACAL2038_5_rouvert')
  ecrire('ACAL2038', r)
})
