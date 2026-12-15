import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('1253r', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  for (const [tag, id] of [['original', 2], ['copie', 28]]) {
    await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(5000)
    r[tag] = { entete: await page.getByTestId('cal-projet-sous-titre').innerText(), titre: await page.getByTestId('cal-coque').innerText().then(t => t.split('\n')[0]) }
    await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(2000)
    r[tag].onglets = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map(e => e.innerText))
    const tab = page.getByRole('tab', { name: 'Production', exact: true }); if (await tab.count()) { await tab.click(); await page.waitForTimeout(2500) }
    const p = page.getByText('PRODUCTION ANNUELLE (P50)').first()
    r[tag].p50_present = await p.count()
    if (r[tag].p50_present) { await p.scrollIntoViewIfNeeded(); const box = await p.evaluate(e => e.getBoundingClientRect().y); await page.screenshot({ path: `${OUT}/captures/ACAL1253r_${tag}_P50.png`, clip: { x: 108, y: Math.max(0, box - 60), width: 1300, height: 260 } }) }
    await cap(page, `ACAL1253r_${tag}_page`)
    r[tag].texte = (await page.evaluate(() => document.body.innerText)).split('\n').filter(l => /P50|kWh\/kWc|Données insuffisantes|onduleur/i.test(l)).slice(0, 14)
    ecrire('ACAL1253r', r)
  }
})
