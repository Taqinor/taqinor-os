import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6 c', async ({ page }) => {
  test.setTimeout(500_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  const rail = () => page.getByTestId('cal-rail-etapes')
  const txt = () => page.evaluate(() => document.body.innerText)
  r.err = await ouvrir(page, id, '?mode=guide'); await page.waitForTimeout(2500)
  // Reprendre brouillon? ignore
  await rail().getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
  r.pan_carte = (await txt()).match(/[^\n]*(estimation|simulation :)[^\n]*/gi)
  await cap(page, 'T6_c_guide_panneaux')
  await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3500)
  r.guide_res = (await txt()).slice(0, 6000)
  await cap(page, 'T6_c_guide_resultats_haut')
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 700); await page.waitForTimeout(700)
  await cap(page, 'T6_c_guide_resultats_milieu')
  await page.mouse.wheel(0, 800); await page.waitForTimeout(700)
  await cap(page, 'T6_c_guide_resultats_bas')
  r.voir = await page.evaluate(() => [...document.querySelectorAll('button,a,summary,[role=button]')].filter(e=>e.offsetParent).map(e=>(e.dataset.testid||'')+'|'+e.innerText.trim().slice(0,70)).filter(t=>/étape|pertes|voir|renseign/i.test(t)))
  ecrire('T6c', r)
})
