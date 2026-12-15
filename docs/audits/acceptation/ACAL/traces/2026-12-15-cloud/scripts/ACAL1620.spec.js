import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('ACAL1620', async ({ page }) => {
  test.setTimeout(400_000)
  const id = readFileSync(OUT + '/T8-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux · [^\n]*/) || [''])[0])
  r.heatmapExiste = await page.locator('#rp9-heatmap-toggle').count()
  const hm = page.locator('#rp9-heatmap-toggle'); await hm.scrollIntoViewIfNeeded(); await hm.click()
  await page.waitForTimeout(12000)
  const sa = page.locator('#rp9-solar-access'); await sa.scrollIntoViewIfNeeded()
  r.acces = await sa.innerText(); r.accesVisible = await sa.isVisible()
  await cap(page, 'ACAL1620_1_expert_heatmap_12s')
  await sa.screenshot({ path: OUT + '/captures/ACAL1620_2_panneau_acces_cadre.png' })
  // info-bulle : survol de modules
  const map = await page.locator('#rp9-map').boundingBox()
  r.bulles = []; r.bulleDansDom = await page.locator('#rp11-ombrage-bulle').count()
  for (const [x, y] of [[480, 600], [480, 580], [520, 620], [530, 600], [590, 590], [610, 620], [620, 575], [490, 630]]) {
    await page.mouse.move(x - 5, y); await page.mouse.move(x, y, { steps: 4 }); await page.waitForTimeout(900)
    const b = await page.evaluate(() => { const e = document.querySelector('#rp11-ombrage-bulle'); return e ? [getComputedStyle(e).display, e.innerText.replace(/\n+/g, ' | ').slice(0, 250)] : null })
    r.bulles.push({ x, y, b }); if (b && b[1]) { await cap(page, 'ACAL1620_3_bulle'); break }
  }
  r.ombrageParModule = await page.locator('#rp9-shade-hours').innerText().then(t => t.slice(0, 400)).catch(() => null)
  ecrire('ACAL1620', r)
})
