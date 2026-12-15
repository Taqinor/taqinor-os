import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire, CAL } from './_e2lib'
test('1239a', async ({ page, request }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 12, H: 8, n: 8, neededPanels: 8, roofType:'pitched', pitchDeg:20 })
  const cal = await creerCal(request, 'P5-1239', f, { facture_hiver: '900', facture_ete: '600' })
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(2000)
  await cap(page, 'ACAL1239_1_atelier')
  const txt = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map(e=>e.getAttribute('data-testid')).filter((v,i,a)=>a.indexOf(v)===i))
  const body = await page.evaluate(() => document.body.innerText)
  const ctx = await (await request.get(`${CAL}/calepinages/${cal.id}/design-context/`)).json()
  ecrire('ACAL1239a', { cal, err, testids: txt, eco: body.split('\n').filter(l=>/cono|MAD/i.test(l)).slice(0,40), ctxKeys: Object.keys(ctx) })
})
