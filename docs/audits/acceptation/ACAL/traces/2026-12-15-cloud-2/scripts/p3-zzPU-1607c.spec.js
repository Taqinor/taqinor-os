import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('1607c', async ({ page }) => {
  test.setTimeout(120_000)
  const r = {}
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/stock'); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: /Nouveau produit/ }).first().click(); await page.waitForTimeout(1500)
  await page.locator('#pf-nom').fill('Démo PU module 700W')
  await page.locator('#pf-marque').fill('DemoPU')
  await page.locator('#pf-vente').fill('1000')
  await page.locator('#pf-cat').click(); await page.waitForTimeout(800)
  r.opts = await page.getByRole('option').allInnerTexts()
  await page.getByRole('option', { name: /Panneaux photovolta/ }).first().click(); await page.waitForTimeout(1500)
  r.ids = await page.locator('[id^=pf-ft-]').evaluateAll(e=>e.map(x=>x.id))
  r.summ = await page.locator('summary, [data-state] button').evaluateAll(e=>e.map(x=>x.innerText.slice(0,50))).catch(()=>null)
  await page.getByRole('button', { name: 'Créer le produit' }).click(); await page.waitForTimeout(3000)
  r.after = await page.locator('body').innerText().then(t=>t.slice(0,600))
  r.ids2 = await page.locator('[id^=pf-ft-]').evaluateAll(e=>e.map(x=>x.id))
  await cap(page, 'ACAL1607r_1_form')
  ecrire('ACAL1607r_c', r)
})
