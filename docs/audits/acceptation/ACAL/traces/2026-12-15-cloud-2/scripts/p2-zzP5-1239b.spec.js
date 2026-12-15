import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL } from './_e2lib'
test('1239b', async ({ page, request }) => {
  test.setTimeout(600_000)
  const id = 25
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(3000)
  const ctx = await (await request.get(`${CAL}/calepinages/${id}/design-context/`)).json()
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1239_2_resultats')
  const body = await page.evaluate(() => document.body.innerText)
  const tabs = await page.getByRole('tab').allInnerTexts()
  ecrire('ACAL1239b', { err, chiffrage: ctx.chiffrage, tabs, lines: body.split('\n').filter(l=>/cono|MAD|an 1|année 1/i.test(l)) })
})
