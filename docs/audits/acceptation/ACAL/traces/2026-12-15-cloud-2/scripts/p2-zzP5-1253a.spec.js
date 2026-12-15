import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1253a', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(3000)
  const b = page.getByTestId('cal-fiche-dupliquer')
  const vis = await b.isVisible()
  await b.scrollIntoViewIfNeeded().catch(()=>{})
  await b.click({ timeout: 10000 }).catch(e=>err.push('click: '+e.message.slice(0,100)))
  await page.waitForTimeout(1500)
  await page.getByTestId('cal-fiche-dupliquer-confirmation').scrollIntoViewIfNeeded().catch(()=>{})
  await cap(page, 'ACAL1253_1_dupliquer')
  const sel = await page.evaluate(() => { const e=document.querySelector('[data-testid=cal-fiche-dupliquer-lead]'); return e ? e.innerHTML.slice(0,800) : null })
  ecrire('ACAL1253a', { err, vis, sel })
})
