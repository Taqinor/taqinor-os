import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('1702', async ({ page }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.err = await ouvrir(page, 18, ''); await page.waitForTimeout(1500)
  const rail = page.getByTestId('cal-rail-etapes')
  const cartes = async (tag) => {
    await rail.getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3000)
    const c = page.locator('div').filter({ has: page.getByText(/^Rapport d.étude$/) }).filter({ has: page.locator('button') }).last()
    await c.scrollIntoViewIfNeeded()
    await c.screenshot({ path: OUT + `/captures/ACAL1702r_${tag}_carte_rapport.png` })
    r[tag] = { carte: await c.innerText(), bouton: await c.locator('button').first().isDisabled() }
    const n = page.locator('div').filter({ has: page.getByText(/^Note de calcul$/) }).filter({ has: page.locator('button') }).last()
    if (await n.count()) { await n.scrollIntoViewIfNeeded(); await n.screenshot({ path: OUT + `/captures/ACAL1702r_${tag}_carte_note.png` }); r[tag].note = await n.innerText() }
    await cap(page, `ACAL1702r_${tag}_page`)
  }
  await cartes('avant')
  await rail.getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  const rec = page.getByRole('button', { name: /Relancer la simulation/ })
  r.btn = await rec.count()
  if (r.btn) { await rec.first().click(); await page.waitForTimeout(100000) }
  await cap(page, 'ACAL1702r_resultats_apres_relance')
  await cartes('apres')
  if (!r.apres.bouton) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.locator('div').filter({ has: page.getByText(/^Rapport d.étude$/) }).filter({ has: page.locator('button') }).last().locator('button').first().click()])
    await dl.saveAs(OUT + '/ACAL1702r_rapport.pdf'); r.pdf = dl.suggestedFilename()
  }
  ecrire('ACAL1702r', r)
})
