import { test } from '@playwright/test'
import { amorcer, cap, ecrire, ouvrir, carteRefusee } from './_e2lib'
test('fumee', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, 2); await cap(page, 'fumee')
  ecrire('fumee', { err, t: await page.evaluate(() => document.body.innerText.slice(0, 300)) })
})
