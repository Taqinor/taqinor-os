import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1987c', async ({ page }) => {
  test.setTimeout(200_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: /Déplacer les panneaux/ }).first().click(); await page.waitForTimeout(1200)
  R.ids = await page.evaluate(() => { const m = {}; document.querySelectorAll('[data-testid]').forEach(e => { const t = e.dataset.testid; if (/^pc-|tactile|deplac|slot|libre/i.test(t)) m[t] = (m[t] || 0) + 1 }); return m })
  R.btns = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)).filter(t => /dépl|\+|−|-|panneau|libre|annul/i.test(t)))
  await page.locator('[data-testid=pc-panneau]').first().scrollIntoViewIfNeeded().catch(() => {})
  await cap(page, 'ACAL1987c_1')
  ecrire('1987c', R)
})
