import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('1659', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '15', '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  await page.getByRole('tab', { name: /Comparer les variantes/ }).click(); await page.waitForTimeout(2500)
  r.variantes = await page.getByText(/Retenue/).allInnerTexts()
  await page.getByRole('tab', { name: /^Production$/ }).click(); await page.waitForTimeout(2500)
  const d = page.getByTestId('acal52-reglages-utilises'); r.n = await d.count()
  await d.first().scrollIntoViewIfNeeded()
  await d.first().locator('summary').click(); await page.waitForTimeout(800)
  await d.first().scrollIntoViewIfNeeded()
  await d.first().screenshot({ path: `${OUT}/captures/ACAL1659r_1_table.png` })
  await cap(page, 'ACAL1659r_2_page')
  r.lignes = await page.getByTestId('acal52-reglage').evaluateAll(tr => tr.map(t => [...t.querySelectorAll('td')].map(c => c.innerText.replace(/\n/g,' / ')).join(' | ')))
  r.brutes = r.lignes.filter(l => /(^|\s)[a-z]+(_[a-z0-9]+)+/.test(l.split(' | ')[0]) )
  ecrire('ACAL1659r', r)
})
