import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('var', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}; const net = []
  page.on('response', x => { if (x.request().method() !== 'GET' || /variante/.test(x.url())) net.push(x.request().method() + ' ' + x.status() + ' ' + x.url().slice(-70)) })
  const err = []; page.on('console', m => { if (m.type() === 'error') err.push(m.text().slice(0, 100)) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '15', '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  const lire = async (t) => page.evaluate(() => ({ perime: (document.body.innerText.match(/[^\n]*simulation périmée[^\n]*/gi) || []), p50: (document.body.innerText.match(/PRODUCTION ANNUELLE \(P50\)\s*\n?[^\n]*/) || [])[0] }))
  r.avant = await lire()
  await page.getByRole('tab', { name: /Comparer les variantes/ }).click(); await page.waitForTimeout(2500)
  r.variantesTxt = await page.locator('body').innerText().then(t => t.slice(t.indexOf('Variante') - 100, t.indexOf('Variante') + 1500))
  r.btns = await page.getByRole('button').evaluateAll(b => b.map(x => x.innerText.trim()).filter(t => /variante|conception|Retenir|Créer/i.test(t)))
  await cap(page, 'ACAL1659_variantes_avant')
  const cr = page.getByRole('button', { name: /Créer une variante depuis la conception/ }); r.cr = await cr.count()
  if (r.cr) { await cr.first().click(); await page.waitForTimeout(1500); await page.getByPlaceholder('Nom de la variante').fill('Variante P6'); await page.getByRole('button', { name: 'Créer', exact: true }).click(); await page.waitForTimeout(4000) }
  await cap(page, 'ACAL1659_variantes_creee')
  const ret = page.getByRole('button', { name: /^Retenir/ }); r.ret = await ret.count(); r.btns2 = await page.getByRole('button').evaluateAll(b => b.map(x => x.innerText.trim()).filter(t => /Retenir|retenue|Supprimer/i.test(t)))
  if (r.ret) { await ret.first().click(); await page.waitForTimeout(4000) }
  await cap(page, 'ACAL1659_variantes_retenue')
  await page.getByRole('tab', { name: /^Production$/ }).click(); await page.waitForTimeout(2500)
  r.apres = await lire(); await cap(page, 'ACAL1659_production_apres')
  await page.reload(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  r.recharge = await lire(); await cap(page, 'ACAL1659_production_recharge')
  r.reglages = await page.evaluate(() => (document.body.innerText.match(/Réglages utilisés[\s\S]{0,700}/) || [])[0] || null)
  r.net = net; r.err = err
  ecrire('var', r)
})
