import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('2023', async ({ page, request }) => {
  test.setTimeout(500_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const a = await creerCal(request, 'P2023a', rect({ W: 12, H: 8, n: 18, roofType: 'pitched', pitchDeg: 20 }))
  const b = await creerCal(request, 'P2023b', null)
  r.a = a; r.b = b
  for (const [k, c] of [['a', a], ['b', b]]) {
    r['err' + k] = await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(1500)
    await cap(page, `ACAL2023_${k}1_atelier`)
    const lien = page.getByTestId('cal-barre-montrer-client')
    r['lien' + k] = await lien.count() ? await lien.innerText() : null
    await lien.click(); await page.waitForTimeout(4000)
    r['url' + k] = page.url()
    await cap(page, `ACAL2023_${k}2_vueclient`)
    r['txt' + k] = await page.evaluate(() => document.body.innerText)
    r['tuiles' + k] = await page.evaluate(() => { const t = document.querySelector('[data-testid=client-tuiles]'); return t ? t.innerText : null })
    r['pertes' + k] = await page.evaluate(() => { const t = document.querySelector('[data-testid=client-mention-pertes]'); return t ? t.innerText : null })
    r['sim' + k] = await page.evaluate(() => { const t = document.querySelector('[data-testid=client-mention-simulation]'); return t ? t.innerText : null })
    await page.reload(); await page.waitForTimeout(5000)
    r['txtReload' + k] = await page.evaluate(() => document.body.innerText)
    await cap(page, `ACAL2023_${k}3_recharge`)
  }
  ecrire('ACAL2023', r)
})
