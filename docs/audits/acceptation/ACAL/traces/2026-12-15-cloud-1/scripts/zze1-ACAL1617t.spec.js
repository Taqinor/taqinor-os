import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('ACAL1617t', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(3000); await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(4000); await page.getByText('Verdict électrique',{exact:true}).first().click(); await page.waitForTimeout(4000)
  await page.waitForTimeout(4000); const h = page.getByTestId('acal737-carte')
  R.n = await page.getByTestId('acal737-carte').count()
  await h.scrollIntoViewIfNeeded().catch(()=>{}); await page.waitForTimeout(800)
  R.box = await h.boundingBox().catch(()=>null)
  R.txt = await h.evaluate((e) => e.closest('section,div[data-testid]')?.innerText.slice(0,500)).catch(()=>null)
  await cap(page, 'ACAL1617t-ecretage')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Resultats.dc.html'); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1617t-maquette-resultats')
  ecrire('ACAL1617t', R)
})
