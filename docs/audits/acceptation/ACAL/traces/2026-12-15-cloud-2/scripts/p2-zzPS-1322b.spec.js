import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('1322rb', async ({ page }) => {
  test.setTimeout(600_000)
  const r = { reqs: [] }; const st = {}
  page.on('request', q => { if (q.method() !== 'GET') st[q.url() + q.method()] = Date.now() })
  page.on('response', s => { const q = s.request(); const k = q.url() + q.method(); if (st[k]) r.reqs.push({ m: q.method(), u: q.url().slice(-90), s: s.status(), ms: Date.now() - st[k] }) })
  page.on('requestfailed', q => { if (q.method() !== 'GET') r.reqs.push({ echec: q.url().slice(-90), err: q.failure()?.errorText, ms: Date.now() - (st[q.url() + q.method()] || 0) }) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/ged'); await page.waitForTimeout(3000)
  await page.getByText('Dossiers techniques').first().click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1322r_4_ged_dossier')
  r.ged = (await page.evaluate(() => document.body.innerText)).split('\n').slice(28, 60)
  ecrire('ACAL1322rb', r)
  await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-doc-remettre-rapport_etude').click()
  const t0 = Date.now()
  await page.waitForFunction(() => /injoignable|n'est pas arrivée|Document remis|Déjà remise/i.test(document.body.innerText), null, { timeout: 420000 }).catch(() => {})
  r.attente_s = (Date.now() - t0) / 1000
  r.msg = await page.evaluate(() => document.body.innerText.split('\n').filter(l => /injoignable|n.est pas arrivée|Document remis|Déjà remise|périmée|Dernière version/i.test(l)))
  ecrire('ACAL1322rb', r)
})
