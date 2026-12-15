import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('2087 fiche', async ({ page }) => {
  test.setTimeout(200_000)
  await amorcer(page)
  const R = { v: {} }
  const reqs = []; page.on('request', (r) => { if (/proposal|pdf/i.test(r.url())) reqs.push(r.method() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')) })
  for (const id of [15, 8]) for (const [nom, w, h] of [['1440', 1440, 900], ['390', 390, 844]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto('/ventes/devis/' + id); await page.waitForTimeout(4500)
    const k = `${id}_${nom}`
    R.v[k] = { texte: (await page.locator('main').first().innerText()).replace(/\n+/g, ' | '), bord: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      btns: await page.evaluate(() => [...document.querySelectorAll('main button, main a')].map(e => (e.dataset.testid||'') + '|' + e.innerText.trim().slice(0,40)).filter(t => t.length > 1)) }
    await cap(page, `ACAL2087r_fiche_${k}`)
  }
  R.reqs = reqs
  ecrire('ACAL2087r_a', R)
})
