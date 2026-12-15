import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
const IDS = (process.env.PW_CALS || '68').split(',')
test('deplace', async ({ page }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  for (const id of IDS) {
    await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
    const rail = page.getByTestId('cal-rail-etapes')
    await rail.getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
    const dep = page.getByRole('button', { name: /Déplacer les panneaux/ }).first(); await dep.scrollIntoViewIfNeeded(); await dep.click(); await page.waitForTimeout(1000)
    await page.getByRole('button',{name:'Panneau 1',exact:true}).click(); await page.waitForTimeout(800)
    const pl=page.locator('button').filter({hasText:/^\+$/}).last(); await pl.click(); await page.waitForTimeout(800); await pl.click(); await page.waitForTimeout(1200)
    await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click()
    await page.waitForFunction(() => /Enregistré à/.test(document.body.innerText), null, { timeout: 60000 }).catch(()=>{})
    await page.waitForTimeout(2000)
    R[id] = (await page.getByTestId('cal-coque').innerText()).match(/Enregistré[^\n]*|Modifications non enregistrées|\d+ panneaux[^\n]*/g)
  }
  ecrire('PWdeplace', R)
})
