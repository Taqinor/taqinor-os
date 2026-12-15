import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('sim', async ({ page }) => {
  test.setTimeout(500_000)
  const id = process.env.CAL || readFileSync(OUT + '/P6-sim-id.txt', 'utf8').trim()
  const tag = process.env.TAG || 'sim'
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, tag, net: [] }
  page.on('response', (x) => { if (/simuler|moteur\/resultat/.test(x.url())) r.net.push(x.request().method() + ' ' + x.status() + ' ' + x.url().replace(/^.*\/api/, '')) })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  await page.getByTestId('calx48-lancer-bouton').click()
  const t0 = Date.now()
  for (let i = 0; i < 40; i++) { await page.waitForTimeout(5000); const t = await page.evaluate(() => document.body.innerText); if (!/simulation périmée/.test(t) && i > 2) break }
  r.duree_s = Math.round((Date.now() - t0) / 1000)
  const txt = await page.evaluate(() => document.body.innerText)
  r.periimee = /simulation périmée/.test(txt)
  r.hits = txt.match(/[^\n]*vraisemblable[^\n]*/g) || []
  r.p50 = (txt.match(/PRODUCTION ANNUELLE \(P50\)\n[^\n]*/) || [''])[0]
  r.prod = (txt.match(/PRODUCTIBLE\n[^\n]*/) || [''])[0]
  r.manque = (txt.match(/Ce qui manque encore[\s\S]*?Base pvgis/) || [''])[0]
  await cap(page, `${tag}_resultats`)
  if (r.hits.length) { await page.getByText(/vraisemblable/).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await cap(page, `${tag}_phrase`) }
  ecrire(tag, r)
})
