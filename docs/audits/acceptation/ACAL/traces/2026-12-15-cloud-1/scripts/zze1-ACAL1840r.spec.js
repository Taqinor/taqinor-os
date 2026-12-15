import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e1lib'
const ID = 61
for (const [nom, w, h] of [['bureau', 1440, 900], ]) {
  test('ACAL1840 ' + nom, async ({ page, context }) => {
    test.setTimeout(240_000)
    await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: w, height: h })
    const err = []; page.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 150)) })
    await page.goto(`/calepinage/${ID}/client`); await page.waitForTimeout(9000)
    const r = { url: page.url(), err }
    r.texte = (await page.evaluate(() => document.body.innerText)).slice(0, 2500)
    r.tuilesKwh = await page.evaluate(() => [...document.querySelectorAll('[data-testid="client-tuile-kwh"]')].map((e) => e.innerText))
    r.tuiles = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="client-tuile"]')].map((e) => (e.dataset.testid) + '|' + e.innerText.replace(/\n/g, ' ')))
    r.motsInterdits = await page.evaluate(() => /au plus|borne haute/i.test(document.body.innerText))
    r.kwhVisibles = await page.evaluate(() => (document.body.innerText.match(/[\d  ]+\s?kWh[^\n]*/g) || []))
    await cap(page, `ACAL1840-reprise61-${nom}`)
    ecrire('ACAL1840-reprise61-' + nom, r)
  })
}
