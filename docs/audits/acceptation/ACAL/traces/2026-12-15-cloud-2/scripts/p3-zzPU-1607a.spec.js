import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('1607a', async ({ page }) => {
  test.setTimeout(120_000)
  const r = {}
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/stock'); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1607r_0_stock')
  r.btns = await page.getByRole('button').allInnerTexts()
  await page.getByRole('button', { name: /Nouveau produit/ }).first().click(); await page.waitForTimeout(2000)
  r.cat = await page.locator('#pf-cat').evaluate(e => e.tagName + ' ' + (e.innerText||'').slice(0,200))
  r.catOpts = await page.locator('#pf-cat option').allInnerTexts().catch(()=>null)
  r.ids = await page.locator('[id^=pf-]').evaluateAll(e=>e.map(x=>x.id))
  ecrire('ACAL1607r_a', r)
})
