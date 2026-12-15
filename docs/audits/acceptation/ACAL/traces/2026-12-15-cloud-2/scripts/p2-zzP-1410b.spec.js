import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1410b', async ({ page }) => {
  test.setTimeout(120_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 19, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const m = await page.evaluate(() => { const s = document.querySelector('#rp9-search'); const f = document.querySelector('#rp9-address'); return { sansToit: document.querySelector('.cal-coque')?.getAttribute('data-sans-toit'), search: s && getComputedStyle(s).display, champ: f && f.getBoundingClientRect().height } })
  await cap(page, 'ACAL1410_4_avec_contour'); ecrire('ACAL1410b', m)
})
