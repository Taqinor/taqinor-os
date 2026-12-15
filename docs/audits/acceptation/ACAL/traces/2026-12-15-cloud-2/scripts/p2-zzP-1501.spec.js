import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('1501', async ({ page, request }) => {
  test.setTimeout(280_000)
  const r = {}; const cons = []
  page.on('console', m => { if (m.type() === 'error') cons.push(m.text().slice(0, 150)) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 10, H: 7, n: 6, roofType: 'flat', pitchDeg: 0 })
  const a = await creerCal(request, 'P1501', (ex) => { const d = f(ex); delete d.poseSurfaces; return d }, { monthly_bill_mad: 1200 })
  r.cal = a
  await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2000)
  await cap(page, 'ACAL1501_1_toit')
  r.vue = await page.evaluate(() => ({ besoin: document.body.innerText.match(/Besoin[^\n]*\n?[^\n]*/)?.[0] }))
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1501_2_panneaux')
  r.pastille = await page.locator('#rp9-reco-prod').innerText().catch(() => null)
  ecrire('ACAL1501', r)
})
