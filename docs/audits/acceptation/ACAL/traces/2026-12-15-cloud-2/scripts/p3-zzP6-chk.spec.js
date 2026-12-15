import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('chk', async ({ page }) => {
  test.setTimeout(200_000)
  const id = readFileSync(OUT + '/P6-sim-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  const r = {}
  r.onglets = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map(e => e.innerText))
  const det = page.getByText('Détails statistiques'); if (await det.count()) await det.first().click()
  await page.waitForTimeout(800)
  r.textContent = await page.evaluate(() => (document.body.textContent.match(/.{80}vraisemblable.{80}/g) || []))
  r.vis = await page.evaluate(() => (document.body.innerText.match(/[^\n]*vraisemblable[^\n]*/g) || []))
  r.scroll = await page.evaluate(() => { const els = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 50); return els.slice(-3).map(e => (e.dataset.testid || e.className).toString().slice(0, 60) + ' ' + e.scrollHeight) })
  await cap(page, 'ACAL1623_chk')
  ecrire('chk', r)
})
