import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
import { id161, reprise, capCadree, attendreFin, corps } from './_t7lib'
test('T7c2 1646 simuler', async ({ page }) => {
  test.setTimeout(400_000)
  const id = id161()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, e: {} }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Production', exact: true }).click(); await page.waitForTimeout(4000)
  const b = page.getByRole('button', { name: 'Relancer la simulation' }).first(); r.e.bouton = await b.count()
  await b.scrollIntoViewIfNeeded(); await b.click(); await attendreFin(page)
  await page.getByRole('tab', { name: 'Production', exact: true }).click().catch(() => {}); await page.waitForTimeout(1500)
  const ig = page.getByTestId('calx-charge-ignoree-vehicule'); r.e.ignoreeCount = await ig.count(); r.e.ignoree = await ig.allInnerTexts()
  r.e.sectionCharges = await page.getByTestId('calx-charges-ajoutees').innerText().catch(() => null)
  r.e.codeVehicule = (await corps(page)).match(/.{0,80}vehicule.{0,80}/g)
  r.e.perimee = await page.getByText(/simulation périmée/).count()
  if (r.e.ignoreeCount) await capCadree(page, page.getByTestId('calx-charges-ajoutees'), 'T7_1646_4_ignoree')
  else await cap(page, 'T7_1646_4_production_sans_ligne')
  reprise('ACAL1646-T6', 'reprise_t7_simulation', r); ecrire('T7c2', r)
})
