import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1954p', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  for (const [k, id] of [['in_cap', 69], ['hors_cap', 70]]) {
    await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
    await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3500)
    for (const a of await page.getByText(/Autres contrôles/).all()) { await a.click().catch(()=>{}); await page.waitForTimeout(400) }
    const b = page.getByTestId('cal-pret-plus-ratio_dc_ac'); if (await b.count()) { await b.click({ timeout: 4000 }).catch(()=>{}); await page.waitForTimeout(800) }
    const t = await page.evaluate(() => document.body.innerText)
    R[k] = t.split('\n').filter(l => /ratio|Rapport de puissance|Puissance des panneaux|capacité publiée|1,35|Non jugé|Passer outre/i.test(l)).map(x => x.trim().slice(0, 300))
    await page.getByText('Puissance des panneaux face').first().scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1954r_pret_' + k)
  }
  ecrire('PW1954p', R)
})
