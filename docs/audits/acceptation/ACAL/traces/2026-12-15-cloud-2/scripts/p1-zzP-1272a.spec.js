import { test } from '@playwright/test'
import { amorcer, ecrire, ouvrir, carteRefusee, creerCal } from './_e2lib'
const S = async (page, nom) => page.screenshot({ path: `/home/user/sortie/p1/captures/${nom}.png` })
test('1272a', async ({ page, context, request }) => {
  test.setTimeout(300_000)
  const R = {}
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 390, height: 664 })
  const cal = await creerCal(request, 'P1-trace', null); R.cal = cal
  R.err = await ouvrir(page, cal.id, '?mode=guide'); await page.waitForTimeout(2500)
  await S(page, 'ACAL1272_0_vide_390')
  R.btns = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.innerText || b.getAttribute('aria-label') || b.id || '').slice(0, 40) + '|' + b.id + '|' + b.getAttribute('data-testid')))
  R.txt = await page.evaluate(() => document.body.innerText.slice(0, 800))
  ecrire('ACAL1272a', R)
})
