import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('1505r', async ({ page, request }) => {
  test.setTimeout(500_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 10, H: 7, n: 8, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 } })
  const a = await creerCal(request, 'PR1505', (ex) => { const d = f(ex); delete d.poseSurfaces; return d }, { facture_hiver: '1200', facture_ete: '1200' })
  r.cal = a; r.t0 = Date.now()
  await page.waitForTimeout(60000); r.attente_s = Math.round((Date.now() - r.t0) / 1000)
  for (const mode of ['', '?mode=expert']) {
    const k = mode ? 'expert' : 'guide'
    await ouvrir(page, a.id, mode); await page.waitForTimeout(2000)
    r['bandeau_' + k] = await page.evaluate(() => /Calcul de la conception du lead en cours/i.test(document.body.innerText))
    await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3500)
    r['pct_lignes_' + k] = await page.evaluate(() => document.body.innerText.split('\n').filter(l => /%|couvre|Couvre|besoin|consommation/i.test(l)))
    r['reco_' + k] = await page.evaluate(() => document.querySelector('#rp9-reco-prod')?.innerText ?? null)
    r['entete_' + k] = await page.locator('[data-testid=cal-barre-projet]').innerText()
    await cap(page, `ACAL1505r_1_panneaux_${k}`)
  }
  // comparateur (Expert)
  await page.getByText('Comparer les poses').first().scrollIntoViewIfNeeded()
  await page.getByText('Comparer les poses').first().click(); await page.waitForTimeout(25000)
  r.lignes = await page.evaluate(() => [...document.querySelectorAll('#rp9-compare tr')].map(tr => [...tr.children].map(c => c.innerText.trim())))
  r.variants = await page.evaluate(() => document.querySelector('#rp9-variants')?.innerText ?? null)
  r.pct_apres = await page.evaluate(() => document.body.innerText.split('\n').filter(l => /couvre|Couvre|besoin/i.test(l)))
  await page.locator('#rp9-compare').scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1505r_2_comparer')
  ecrire('ACAL1505r', r)
})
