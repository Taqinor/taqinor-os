import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, rect, ouvrir, cap, ecrire } from './_e2lib'
test('1718', async ({ page, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const { id } = await creerCal(request, 'P7-1718', (d) => { const x = rect({ W: 12, H: 8, n: 8 })(d); x.environment = []; x.poseSurfaces = [{ id: 'omb-1', kind: 'ombriere', label: 'Ombrière parking', contourM: [[0, 0], [10, 0], [10, 6], [0, 6]], appuis: { pasM: 2.5, sectionM: 0.2 }, engine: { modules: 8, tables: [{ x0: 1, y0: 1, x1: 9, y1: 5 }] } }]; return x })
  R.id = id; writeFileSync('/home/user/sortie/p1/P7-1718-id.txt', String(id))
  R.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3000)
  R.ids = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map(e => e.dataset.testid).filter(t => /plan_pose/.test(t)))
  await cap(page, 'ACAL1718_1_documents')
  const dl = page.waitForEvent('download', { timeout: 60000 }).catch(() => null)
  await page.getByTestId('cal-doc-bouton-plan_pose_pdf').click()
  const d = await dl
  if (d) { await d.saveAs('/home/user/sortie/p1/ACAL1718.pdf'); R.fichier = d.suggestedFilename() } else R.fichier = null
  await page.waitForTimeout(1500); await cap(page, 'ACAL1718_2_apres_telecharger')
  ecrire('1718', R)
})
