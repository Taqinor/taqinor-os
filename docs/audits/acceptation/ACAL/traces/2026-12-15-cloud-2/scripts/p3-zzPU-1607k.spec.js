import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('1607k', async ({ page }) => {
  test.setTimeout(120_000)
  const r = {}
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/stock'); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: /^Panneaux photovoltaïques/ }).click(); await page.waitForTimeout(2500)
  const row = page.getByRole('row', { name: /Démo PU/ })
  await row.first().getByRole('button',{name:/Plus d'actions/}).click(); await page.waitForTimeout(500)
  await page.getByRole('menuitem',{name:'Éditer'}).click(); await page.waitForTimeout(2500)
  r.ids = await page.locator('[id^=pf-ft-]').evaluateAll(e=>e.map(x=>x.id))
  const f = { 'pf-ft-pmax':'700','pf-ft-voc':'49.5','pf-ft-isc':'18.0','pf-ft-vmp':'41.5','pf-ft-imp':'16.9','pf-ft-tcvoc':'-0.25','pf-ft-tcpmax':'-0.29','pf-ft-long':'2384','pf-ft-larg':'1303' }
  for (const [k,v] of Object.entries(f)) { const e = page.locator('#'+k); if (await e.count()) await e.fill(v); else (r.absent ||= []).push(k) }
  await page.locator('#pf-ft-noct').fill('44'); r.noct = await page.locator('#pf-ft-noct').inputValue()
  await page.locator('#pf-ft-noct').scrollIntoViewIfNeeded().catch(()=>{})
  await cap(page, 'ACAL1607r_7_fiche_avec_noct')
  await page.getByRole('button', { name: /Enregistrer|Mettre à jour/ }).last().click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1607r_8_apres_enreg')
  r.rowTxt = await page.getByRole('row', { name: /Démo PU/ }).first().innerText().catch(()=>null)
  ecrire('ACAL1607r_k', r)
})
