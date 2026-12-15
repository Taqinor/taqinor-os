import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, ecrire, OUT } from './_e2lib'
test('pdf', async ({ page }) => {
  test.setTimeout(150_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, process.env.CAL || '16', '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByRole('button', { name: /Documents/ }).click(); await page.waitForTimeout(4000)
  const b = page.getByTestId(process.env.BTN || 'cal-doc-bouton-planche_pdf')
  r.grise = await b.isDisabled().catch(() => 'absent')
  r.carte = await page.getByTestId((process.env.BTN || 'cal-doc-bouton-planche_pdf')).evaluate(e => e.closest('li,article,section,div[data-testid]')?.innerText.slice(0, 400)).catch(() => null)
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), b.click()])
  await d.saveAs(OUT + '/' + (process.env.TAG || 'ACAL1713_planche') + '.pdf'); r.nom = d.suggestedFilename()
  ecrire(process.env.TAG || 'pdf', r)
})
