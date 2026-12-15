import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire, CAL } from './_e2lib'
test('1239e', async ({ page, request }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 12, H: 8, n: 8, neededPanels: 8, roofType:'pitched', pitchDeg:20 })
  const cal = await creerCal(request, 'P5-1239e', (ex) => { const d = f(ex); delete d.poseSurfaces; return d }, { facture_hiver: '900', facture_ete: '600' })
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(40000)
  await page.reload(); await page.waitForTimeout(8000)
  const ctx = (await (await request.get(`${CAL}/calepinages/${cal.id}/design-context/`)).json()).chiffrage
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Économie', exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1239_6_sans_devis_attente')
  const lines = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l=>/Année 1|Aucun devis|MAD\/an|prochain/i.test(l))
  ecrire('ACAL1239e', { cal, err, eco: ctx.economie_annee1_mad, lines })
})
