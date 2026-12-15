import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL, OUT } from './_e2lib'
import { API_DJANGO } from '../helpers'
test('1239d', async ({ page, request }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, 26, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Économie', exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1239_5_economie_apres_devis')
  const lines = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l=>/cono|MAD|Année 1|an 1/i.test(l))
  const t0 = Date.now()
  const r = await request.get(`${API_DJANGO}/ventes/devis/9/proposal/`, { timeout: 300000 })
  const buf = await r.body(); writeFileSync(`${OUT}/ACAL1239_devis9.pdf`, buf)
  ecrire('ACAL1239d', { err, lines, pdfStatus: r.status(), ms: Date.now()-t0, size: buf.length })
})
