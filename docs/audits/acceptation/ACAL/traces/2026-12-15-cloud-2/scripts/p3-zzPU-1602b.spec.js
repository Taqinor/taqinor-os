import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1602b', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '16', ''); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'Modifier une chaîne' }).click(); await page.waitForTimeout(2500)
  const sel = async () => { for (const n of [11,12,13]) await page.getByTestId('cal234-module-z1#'+n).click({modifiers:['Shift']}) }
  r.champs = await page.locator('[data-testid^=cal234-champ-]').evaluateAll(e=>e.map(x=>x.getAttribute('data-testid')+'='+x.value+' '+(x.getAttribute('placeholder')||'')))
  // tentative A : chaîne vide
  await sel(); await page.getByTestId('cal234-affecter').click(); await page.waitForTimeout(3000)
  await page.getByTestId('cal234-affecter').scrollIntoViewIfNeeded()
  await cap(page, 'ACAL1602r_2_tentA_chaine_vide')
  r.A = await page.getByTestId('cal234-verdict').innerText().catch(()=>null)
  r.Aerr = await page.locator('[data-testid^=cal234-erreur]').allInnerTexts()
  r.Agrille = await page.locator('[data-testid^=cal234-module-]').evaluateAll(e=>e.map(x=>x.innerText+':'+x.getAttribute('data-source')))
  // tentative B : chaîne 0
  await page.getByTestId('cal234-champ-chaine').fill('0').catch(e=>r.Bfill=e.message.slice(0,100))
  await page.getByTestId('cal234-affecter').click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1602r_3_tentB_chaine_0')
  r.B = await page.getByTestId('cal234-verdict').innerText().catch(()=>null)
  r.Berr = await page.locator('[data-testid^=cal234-erreur]').allInnerTexts()
  r.Bgrille = await page.locator('[data-testid^=cal234-module-]').evaluateAll(e=>e.map(x=>x.innerText+':'+x.getAttribute('data-source')))
  ecrire('ACAL1602r_b', r)
})
