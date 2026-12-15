import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('1607g', async ({ page }) => {
  test.setTimeout(120_000)
  const r = {}
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/stock'); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: /^Panneaux photovoltaïques/ }).click(); await page.waitForTimeout(2500)
  const row = page.getByRole('row', { name: /Démo PU/ }); r.n = await row.count()
  await row.first().scrollIntoViewIfNeeded()
  r.rowBtns = await row.first().getByRole('button').evaluateAll(b=>b.map(x=>x.getAttribute('aria-label')+'|'+x.innerText))
  await cap(page, 'ACAL1607r_2c')
  await row.first().click(); await page.waitForTimeout(2500)
  r.ids = await page.locator('[id^=pf-ft-]').evaluateAll(e=>e.map(x=>x.id))
  await cap(page, 'ACAL1607r_2d')
  ecrire('ACAL1607r_g', r)
})
