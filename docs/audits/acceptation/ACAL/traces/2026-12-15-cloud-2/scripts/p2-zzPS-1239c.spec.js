import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1239rc', async ({ page }) => {
  test.setTimeout(200_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { rep: [] }
  page.on('response', async x => { if (/generer-devis/.test(x.url())) r.rep.push({ s: x.status(), b: (await x.text()).slice(0, 1500) }) })
  await ouvrir(page, 39, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(6000)
  r.alertes = await page.evaluate(() => [...document.querySelectorAll('[role=alert],[role=status],[data-testid*=toast],[class*=toast]')].map(e => e.innerText).filter(Boolean))
  await cap(page, 'ACAL1239r_gen_6s')
  ecrire('ACAL1239r_c', r)
})
