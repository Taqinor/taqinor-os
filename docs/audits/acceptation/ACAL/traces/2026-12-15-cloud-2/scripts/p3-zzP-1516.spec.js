import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
test('ACAL1516', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id } = await creerCal(request, 'P3-1516', (ex) => { const d = rect({ W: 30, H: 20, n: 20, neededPanels: 20 })(ex); delete d.poseSurfaces; return d })
  const r = { id }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1516_1_avant')
  r.avant = await page.getByTestId('cal-panneau-etape').innerText()
  const b = page.getByRole('button', { name: /Raccorder automatiquement/ }).filter({ visible: true }).first()
  r.nb = await b.count()
  if (r.nb) { await b.click(); await page.waitForTimeout(7000) }
  await cap(page, 'ACAL1516_2_apres')
  r.apres = await page.getByTestId('cal-panneau-etape').innerText()
  r.legende = await page.evaluate(() => document.body.innerText.match(/[^\n]*(Chaîne|chaîne)[^\n]*/g)?.slice(0, 20))
  ecrire('ACAL1516', r)
})
