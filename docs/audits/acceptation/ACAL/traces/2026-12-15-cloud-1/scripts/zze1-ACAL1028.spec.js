import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
test('ACAL1028 schema unifilaire fiche incomplete', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const o = {}
  const c = await creerCal(request, 'E1c1028', rect({ W: 22, H: 30, n: 13, neededPanels: 13 }))
  for (const theme of ['clair', 'sombre']) {
    await page.addInitScript((t) => { try { localStorage.setItem('taqinor-theme', t === 'sombre' ? 'dark' : 'light') } catch {} }, theme)
    await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(1500)
    await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(1500)
    await page.getByRole('tab', { name: 'Schéma unifilaire', exact: true }).click(); await page.waitForTimeout(3000)
    o[theme] = {
      croquis: await page.getByTestId('acal1028-croquis').count(),
      legende: await page.getByTestId('acal1028-legende').allInnerTexts(),
      titreIncomplet: await page.getByText(/Fiche technique incomplète|Onduleur à désigner/).allInnerTexts(),
      vue: await page.getByTestId('csch-vue').count(),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    }
    const cr = page.getByTestId('acal1028-croquis')
    if (await cr.count()) await cr.scrollIntoViewIfNeeded()
    await cap(page, `ACAL1028-${theme}-1-schema`)
  }
  ecrire('ACAL1028-mesures', o)
})
