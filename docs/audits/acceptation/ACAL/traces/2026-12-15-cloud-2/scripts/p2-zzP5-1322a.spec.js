import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1322a', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1322_1_documents')
  const ids = await page.evaluate(() => [...document.querySelectorAll('[data-testid^=cal-doc]')].map(e=>e.getAttribute('data-testid')+' | '+(e.innerText||'').slice(0,60).replace(/\n/g,' ')))
  ecrire('ACAL1322a', { err, ids })
})
