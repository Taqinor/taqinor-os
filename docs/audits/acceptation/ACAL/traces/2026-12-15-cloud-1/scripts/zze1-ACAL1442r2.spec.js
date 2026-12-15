import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('1442r2', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 31); await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  const rel = page.getByRole('button', { name: /Relancer/ }); if (await rel.count()) await rel.first().click()
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(8000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours|Calcul en cours|Calcul à refaire/.test(t)) break }
  R.etat = (await page.evaluate(() => document.body.innerText)).match(/Simulation à jour[^\n]*|Calcul à refaire/)?.[0]
  for (const th of ['Clair', 'Sombre']) {
    await page.getByRole('button', { name: th, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800)
    await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(5000)
    const fen = page.locator('#rp9-areas-window'); R[th] = { n: await fen.count() }
    if (R[th].n) { await fen.scrollIntoViewIfNeeded(); R[th].txt = (await fen.innerText()).slice(0, 900)
      R[th].mes = await fen.evaluate((e) => [...e.querySelectorAll('*')].filter((x) => x.children.length === 0 && /kWh\/an|MAD\/an|kWc/.test(x.textContent)).map((x) => { const r = x.getBoundingClientRect(); return [x.textContent.trim().slice(0, 40), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), x.scrollWidth > x.clientWidth + 1] })) }
    await cap(page, `ACAL1442r2-${th}`)
  }
  ecrire('ACAL1442r2', R)
})
