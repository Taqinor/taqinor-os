import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, OUT } from './_e1lib'
test('p3f', async ({ page, context }) => {
  test.setTimeout(200000); await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(2000)
  const cb = page.getByRole('checkbox', { name: /hors réseau/ }); const av = await cb.getAttribute('aria-checked')
  if (av === 'true') { await page.getByText('Le site est hors réseau').first().click(); await page.waitForTimeout(1000) }
  const opts = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => [...s.options].map((o) => o.text)))
  writeFileSync(OUT + '/zze1-p3f.json', JSON.stringify({ av, apres: await cb.getAttribute('aria-checked'), opts }, null, 1))
})
