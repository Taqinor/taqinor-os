import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('2086c', async ({ page, request }) => {
  test.setTimeout(300_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 12, roofType: 'pitched', pitchDeg: 20 })
  const a = await creerCal(request, 'P2086c', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  await page.context().route(/\/calepinage\/calepinages\/\d+\/resultat\//, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    try { const rep = await route.fetch(); const j = await rep.json(); j.simulation_automatique = { ...(j.simulation_automatique || {}), en_cours: true, job_id: 'etalon-p2' }; await route.fulfill({ response: rep, json: j }) } catch { route.continue() }
  })
  await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(6000)
  r.txt = await page.evaluate(() => document.body.innerText)
  r.puce = await page.evaluate(() => document.querySelector('[data-testid=cal-puce-simulation-en-cours]')?.innerText ?? null)
  await cap(page, 'ACAL2086_9_panneaux_guide_t6'); ecrire('ACAL2086c', r)
})
