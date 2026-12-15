import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, ecrire } from './_e2lib'
test('2037 rapport', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 42, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(15000)
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.getByTestId('cal-doc-bouton-rapport_etude').click()])
  await dl.saveAs('/home/user/sortie/p2/ACAL2037r_rapport_etude.pdf'); ecrire('ACAL2037r_rapport', { nom: dl.suggestedFilename() })
})
