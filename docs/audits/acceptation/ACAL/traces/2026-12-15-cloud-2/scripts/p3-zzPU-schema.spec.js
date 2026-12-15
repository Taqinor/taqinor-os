import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('schema guide', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, '16', ''); await page.waitForTimeout(2000)
  const rail = page.getByTestId('cal-rail-etapes')
  r.rail = await rail.innerText()
  r.mode = await page.getByRole('radio').evaluateAll(b=>b.map(x=>x.innerText+':'+x.getAttribute('aria-checked'))).catch(()=>null)
  // vérifier décision
  await rail.getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1551r_3_electrique_guide')
  r.elecTxt = (await page.locator('body').innerText()).slice(0,3000)
  await page.getByTestId('cal-elec-schema-voir').getByRole('button',{name:'Voir'}).click(); await page.waitForTimeout(5000)
  await cap(page, 'ACAL1551r_4_schema_guide')
  r.schemaTxt = await page.locator('body').innerText()
  r.url = page.url()
  const dl = page.waitForEvent('download', {timeout:90000})
  await page.getByRole('button', { name: /Télécharger \(PDF\)/ }).click()
  const d = await dl; await d.saveAs('/home/user/sortie/p3/ACAL1551r_schema.pdf'); r.dl = d.suggestedFilename()
  r.err = err
  ecrire('ACAL1551r_schema', r)
})
