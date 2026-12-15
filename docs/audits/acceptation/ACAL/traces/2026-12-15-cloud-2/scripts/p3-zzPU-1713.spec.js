import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1713', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '16', '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-schema').click(); await page.waitForTimeout(5000)
  await cap(page, 'ACAL1713r_1_expert_schema')
  await page.mouse.click(1200, 220); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1713r_2_apercu')
  r.dialog = await page.evaluate(() => { const d = document.querySelector('[role=dialog]'); if (!d) return null; const s = d.querySelector('svg'); return { txt: d.innerText.slice(0, 3000), svgtxt: s ? [...s.querySelectorAll('text')].map(t=>t.textContent).join(' | ') : null } })
  ecrire('ACAL1713r', r)
})
