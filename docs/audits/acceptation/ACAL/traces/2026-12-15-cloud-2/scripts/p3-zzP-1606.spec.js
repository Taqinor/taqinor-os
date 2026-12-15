import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('ACAL1606', async ({ page }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  const t = page.getByText('Écart avec PVGIS').first()
  r.n = await t.count()
  if (r.n) { await t.scrollIntoViewIfNeeded(); await page.waitForTimeout(500) }
  await cap(page, 'ACAL1606_1_tuile')
  r.texte = await page.evaluate(() => { const e = [...document.querySelectorAll('*')].filter(x => x.children.length < 6 && /Écart avec PVGIS/.test(x.innerText || '')).pop(); let p = e; for (let i = 0; i < 3 && p?.parentElement; i++) p = p.parentElement; return { e: e?.innerText, p: p?.innerText } })
  r.pvgis = await page.evaluate(() => (document.body.innerText.match(/[^\n]*(pertes? système|PVGIS|perte totale)[^\n]*/gi) || []).slice(0, 30))
  ecrire('ACAL1606', r)
})
