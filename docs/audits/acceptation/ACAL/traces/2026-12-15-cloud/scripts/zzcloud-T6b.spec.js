import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6 b', async ({ page }) => {
  test.setTimeout(500_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  const rail = () => page.getByTestId('cal-rail-etapes')
  await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  // 22 deg replay
  await rail().getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1500)
  await page.evaluate(()=>0)
  const t = page.locator('#rp9-tilt-range'); await t.focus()
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight')
  r.tilt = await page.locator('#rp9-tilt-value').innerText().catch(()=>null)
  await page.waitForTimeout(1500)
  await page.getByRole('button',{name:'Enregistrer le calepinage'}).click(); await page.waitForTimeout(2500)
  await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500)
  const b = page.getByTestId('calx48-lancer-bouton'); await b.scrollIntoViewIfNeeded(); r.bouton = await b.innerText(); await b.click()
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(8000); const x = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours/.test(x)) break }
  r.apres22 = await page.evaluate(() => { const m=document.body.innerText.match(/[^\n]*(lat illisible|illisible|PVGIS|indisponible)[^\n]*/gi); return m })
  await page.getByTestId('calx48-lancer-bouton').scrollIntoViewIfNeeded()
  await cap(page, 'T6_22deg_enregistre')
  ecrire('T6b', r)
})
