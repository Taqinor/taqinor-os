import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('1505', async ({ page, request }) => {
  test.setTimeout(500_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 10, H: 7, n: 8, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 } })
  const a = await creerCal(request, 'P1505', (ex) => { const d = f(ex); delete d.poseSurfaces; return d }, { facture_hiver: '1200', facture_ete: '1200' })
  r.cal = a
  r.err = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  const posé = () => page.evaluate(() => document.querySelector('[data-testid=cal-resume], #rp9-reco-prod')?.innerText ?? null)
  r.carteAvant = await page.evaluate(() => document.querySelector('#rp9-reco-prod')?.innerText ?? null)
  r.enteteAvant = await page.locator('[data-testid=cal-barre-projet]').innerText()
  await cap(page, 'ACAL1505_1_panneaux')
  await page.getByText('Comparer les poses').first().scrollIntoViewIfNeeded()
  await page.getByText('Comparer les poses').first().click(); await page.waitForTimeout(25000)
  await page.locator('#rp9-compare').scrollIntoViewIfNeeded().catch(() => {})
  await cap(page, 'ACAL1505_2_comparer')
  r.thead = await page.evaluate(() => document.querySelector('#rp9-compare')?.closest('table')?.querySelector('thead')?.innerText ?? null)
  r.lignes = await page.evaluate(() => [...document.querySelectorAll('#rp9-compare tr')].map(tr => [...tr.children].map(c => c.innerText.trim())))
  r.variants = await page.evaluate(() => document.querySelector('#rp9-variants')?.innerText ?? null)
  r.phrase = await page.evaluate(() => [...document.querySelectorAll('[data-couverture-max]')].map(e => e.innerText))
  r.carteApres = await page.evaluate(() => document.querySelector('#rp9-reco-prod')?.innerText ?? null)
  r.enteteApres = await page.locator('[data-testid=cal-barre-projet]').innerText()
  ecrire('ACAL1505', r)
})
