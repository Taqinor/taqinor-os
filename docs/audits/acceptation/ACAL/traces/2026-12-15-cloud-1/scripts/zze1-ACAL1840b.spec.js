import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, cap, ecrire, creerCal, rect, OUT } from './_e1lib'
test('ACAL1840 sans simulation', async ({ page, context, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1x1840', rect({ W: 12, H: 8, n: 6, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 } }))
  writeFileSync(OUT + '/pile2-cal-sans-sim.txt', String(c.id))
  for (const [nom, w, h] of [['bureau', 1440, 900], ['tel', 390, 844]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto(`/calepinage/${c.id}/client`); await page.waitForTimeout(9000)
    const r = { id: c.id }
    r.tuiles = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="client-tuile"]')].map((e) => (e.dataset.testid) + '|' + e.innerText.replace(/\n/g, ' ')))
    r.nbKwh = await page.evaluate(() => document.querySelectorAll('[data-testid="client-tuile-kwh"]').length)
    r.mots = await page.evaluate(() => /au plus|borne haute/i.test(document.body.innerText))
    r.texte = (await page.evaluate(() => document.body.innerText)).slice(0, 1200)
    await cap(page, `ACAL1840-sanssim-${nom}`); ecrire('ACAL1840-sanssim-' + nom, r)
  }
})
