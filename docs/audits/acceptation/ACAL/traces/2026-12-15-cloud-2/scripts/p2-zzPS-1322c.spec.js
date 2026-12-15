import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('1322rc', async ({ page }) => {
  test.setTimeout(600_000)
  const r = { reqs: [] }; const st = {}
  page.on('request', q => { if (/pack-technique/.test(q.url()) && q.method() === 'POST') st.t = Date.now() })
  page.on('response', s => { if (/pack-technique/.test(s.url()) && s.request().method() === 'POST') r.reqs.push({ s: s.status(), ms_clic_a_reponse: Date.now() - st.t }) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(4000)
  const carte = page.getByTestId('cal-doc-sortie-rapport_etude'); await carte.scrollIntoViewIfNeeded()
  await carte.screenshot({ path: `${OUT}/captures/ACAL1322r_5_rapport_a_jour.png` })
  r.rapport = await carte.innerText()
  const b = page.getByTestId('cal-doc-bouton-pack_technique'); await b.scrollIntoViewIfNeeded()
  const t1 = Date.now(); await b.click()
  await page.getByTestId('cal-doc-post-resultat').waitFor({ timeout: 300000 })
  r.carte_apparue_ms = Date.now() - t1
  await page.waitForTimeout(1000)
  const pr = page.getByTestId('cal-doc-post-resultat'); await pr.scrollIntoViewIfNeeded()
  await pr.screenshot({ path: `${OUT}/captures/ACAL1322r_6_pack_2e.png` })
  r.err = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-doc-erreur]')].map(e => e.innerText))
  await page.getByTestId('cal-doc-post-lien-ged').click(); await page.waitForTimeout(4000)
  await page.getByText('Dossiers techniques').first().click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1322r_7_ged_dossier_apres_2e')
  r.ged = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l => /Dossier technique|\(v\d+\)|document/i.test(l))
  ecrire('ACAL1322rc', r)
})
