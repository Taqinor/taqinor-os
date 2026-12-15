import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL } from './_e2lib'
test('1239rb', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  const rep = []; page.on('response', x => { if (/devis|generer|chiffr/i.test(x.url()) && x.request().method() !== 'GET') rep.push(x.request().method() + ' ' + x.status() + ' ' + x.url()) })
  await ouvrir(page, 39, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-generer-devis-haut').click()
  for (const t of [3, 10, 30]) { await page.waitForTimeout(t * 1000 - (t===3?0:0)); await cap(page, `ACAL1239r_gen_${t}s`) }
  r.rep = rep
  r.toasts = await page.evaluate(() => document.body.innerText.split('\n').filter(l => /devis|DEV-|impossible|erreur/i.test(l)).slice(0, 20))
  const cal = await (await request.get(`${CAL}/calepinages/39/`)).json()
  r.cal = { devis_id: cal.devis_id, devis: cal.devis, keys: Object.keys(cal) }
  ecrire('ACAL1239r_b', r)
})
