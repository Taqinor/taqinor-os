import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2016', async ({ page }) => {
  test.setTimeout(590_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  for (const id of [53, 9, 1, 2]) {
    r['e' + id] = await ouvrir(page, id, '?mode=expert').catch(e => 'ERR ' + e.message.slice(0, 100)); await page.waitForTimeout(1500)
    await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(4000)
    r[id] = await page.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('Prêt à envoyer'); const s = t.slice(i, i + 2500); const m = s.split('\n').filter(l => /Rapport de puissance|Non calculé|conception|1,50|1,35|capacité|ratio/i.test(l)); return { entete: (t.match(/(\d+|Aucun) panneaux?[^\n]*/) || [''])[0], lignes: m.slice(0, 8), debut: s.slice(0, 120) } })
    const el = page.getByText('Prêt à envoyer').first(); await el.scrollIntoViewIfNeeded().catch(() => {})
    await page.getByTestId('cal-pret-plus-ratio_dc_ac').click().catch(() => {}); await page.waitForTimeout(600)
    await page.getByText(/Rapport de puissance|Non calculé/).first().scrollIntoViewIfNeeded().catch(() => {})
    await cap(page, 'ACAL2016_cal' + id)
  }
  ecrire('2016', r)
})
