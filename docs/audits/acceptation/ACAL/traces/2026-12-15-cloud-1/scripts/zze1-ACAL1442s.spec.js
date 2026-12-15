import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('1442s', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(5000)
  for (const th of ['Clair', 'Sombre']) {
    if (th === 'Sombre') { await page.emulateMedia({ colorScheme: 'dark' }); await page.evaluate(() => localStorage.setItem('taqinor-theme', 'dark')); await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(5000) }
    R[th + 'classe'] = await page.evaluate(() => document.documentElement.className + '|' + (document.documentElement.dataset.theme || ''))
    const h = page.getByText('TOTAL — TOUTES LES ZONES', { exact: false }).first(); await h.scrollIntoViewIfNeeded(); await page.waitForTimeout(800)
    R[th + 'box'] = await h.boundingBox()
    await cap(page, `ACAL1442s-${th}`)
  }
  ecrire('ACAL1442s', R)
})
