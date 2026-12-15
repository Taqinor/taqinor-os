import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6 e', async ({ page }) => {
  test.setTimeout(500_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  const rail = () => page.getByTestId('cal-rail-etapes')
  const panel = () => page.evaluate(() => { const t=[...document.querySelectorAll('[role=tabpanel]')].filter(e=>e.offsetParent).map(e=>e.innerText).join('\n=====\n'); return t||document.body.innerText })
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2500)
  await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  r.production = await panel()
  await page.getByTestId('cal-onglet-production').scrollIntoViewIfNeeded()
  await cap(page, 'T6_e_prod_0')
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 900); await page.waitForTimeout(600); await cap(page, 'T6_e_prod_1')
  await page.mouse.wheel(0, 900); await page.waitForTimeout(600); await cap(page, 'T6_e_prod_2')
  await page.mouse.wheel(0, 900); await page.waitForTimeout(600); await cap(page, 'T6_e_prod_3')
  await page.getByTestId('cal-onglet-pertes').click(); await page.waitForTimeout(2000)
  r.pertes = await panel(); await cap(page, 'T6_e_pertes')
  await page.getByTestId('cal-onglet-postes-pertes').click(); await page.waitForTimeout(2000)
  r.postes = await panel(); await cap(page, 'T6_e_postes')
  ecrire('T6e', r)
})
