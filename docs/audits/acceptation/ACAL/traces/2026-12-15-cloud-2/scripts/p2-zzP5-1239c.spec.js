import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire, CAL, OUT } from './_e2lib'
import { API_DJANGO } from '../helpers'
test('1239c', async ({ page, request }) => {
  test.setTimeout(900_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 12, H: 8, n: 8, neededPanels: 8, roofType:'pitched', pitchDeg:20 })
  const cal = await creerCal(request, 'P5-1239c', (ex) => { const d = f(ex); delete d.poseSurfaces; return d }, { facture_hiver: '900', facture_ete: '600' })
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(3000)
  const lireCtx = async () => (await (await request.get(`${CAL}/calepinages/${cal.id}/design-context/`)).json())
  const avant = (await lireCtx()).chiffrage
  const header = await page.getByTestId('cal-projet-sous-titre').innerText()
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Économie', exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1239_3_economie_avant')
  const txtAvant = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l=>/cono|MAD|Année 1/i.test(l))
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(8000)
  await cap(page, 'ACAL1239_4_apres_generer')
  const corps = await page.evaluate(() => document.body.innerText)
  const dev = (await request.get(`${CAL}/calepinages/${cal.id}/`)).ok() ? await (await request.get(`${CAL}/calepinages/${cal.id}/`)).json() : null
  const devisId = dev?.devis || dev?.devis_id || dev?.devis_lie?.id
  const apres = (await lireCtx()).chiffrage
  await page.reload(); await page.waitForTimeout(6000)
  const apresReload = (await lireCtx()).chiffrage
  ecrire('ACAL1239c', { cal, err, header, avant, txtAvant, apres, apresReload, devisId, devKeys: dev && Object.keys(dev), corps: corps.split('\n').filter(l=>/devis|Devis|bloqu/i.test(l)).slice(0,30) })
})
