import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL, OUT } from './_e2lib'
import { API_DJANGO } from '../helpers'
test('1239f', async ({ page, request }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, 27, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(45000)
  await cap(page, 'ACAL1239_7_apres_generer27')
  const cal = await (await request.get(`${CAL}/calepinages/27/`)).json()
  const ctx = (await (await request.get(`${CAL}/calepinages/27/design-context/`)).json()).chiffrage
  await page.reload(); await page.waitForTimeout(6000)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Économie', exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1239_8_economie27_apres')
  const lines = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l=>/Année 1|Aucun devis|MAD\/an|Moteur du devis/i.test(l))
  ecrire('ACAL1239f', { err, devis: cal.devis_id ?? cal.devis, eco: ctx.economie_annee1_mad, prod: ctx.production_annuelle_kwh, lines })
})
