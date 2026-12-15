import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('ACAL2058', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { cal: 189 }
  await ouvrir(page, 189); await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: 'Expert' }).click(); await page.waitForTimeout(1500)
  for (const lg of ['FR', 'EN']) {
    await page.getByTestId('cal-doc-langue-rapport_etude').selectOption(lg); await page.waitForTimeout(800)
    r['boutons_' + lg] = await page.evaluate(() => [...document.querySelectorAll('[data-testid*="rapport_etude"]')].map(e => e.tagName + ':' + e.dataset.testid + ':' + (e.getAttribute('aria-label') || e.innerText.slice(0, 30))))
    const b = page.locator('[data-testid*="rapport_etude"]').filter({ hasNot: page.locator('select') }).locator('xpath=self::button').first()
    r['n_btn'] = await page.locator('button[data-testid*="rapport_etude"]').count()
    const bt = page.locator('button[data-testid*="rapport_etude"]').first()
    const dl = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), bt.click()]).then(x => x[0]).catch(e => { r['erreur_' + lg] = String(e).slice(0, 150); return null })
    if (dl) { await dl.saveAs(`${OUT}/ACAL2058_rapport_${lg}.pdf`); r['fichier_' + lg] = dl.suggestedFilename() }
    await page.waitForTimeout(1500)
  }
  await cap(page, 'ACAL2058_1_documents_rapport')
  ecrire('ACAL2058', r)
})
