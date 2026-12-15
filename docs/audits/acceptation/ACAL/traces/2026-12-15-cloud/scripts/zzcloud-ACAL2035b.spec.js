import { test } from '@playwright/test'
import fs from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_t1lib'
const T = async (page) => page.evaluate(() => document.body.innerText)
test('ACAL2035b', async ({ page, context }) => {
  test.setTimeout(300_000)
  const id = fs.readFileSync(OUT + '/T8-cal2-id.txt', 'utf8').trim()
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id)
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(3000)
  const b = page.getByTestId('cal-docs-telecharger-rapport_etude')
  await b.scrollIntoViewIfNeeded(); await cap(page, 'ACAL2035_5_rapport_bouton')
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }).catch((e) => { r.dlErr = String(e).slice(0, 200); return null }), b.click()])
  await page.waitForTimeout(3000)
  if (dl) { r.fichier = dl.suggestedFilename(); await dl.saveAs(OUT + '/ACAL2035_rapport_etude.pdf') }
  r.apres = (await T(page)).replace(/\s+/g, ' ').match(/Rapport d.étude.{0,300}/)?.[0]
  r.reviser = await page.getByText(/Réviser le devis/).count()
  await cap(page, 'ACAL2035_6_apres_rapport')
  fs.writeFileSync(OUT + '/ACAL2035b.json', JSON.stringify(r, null, 1))
})
