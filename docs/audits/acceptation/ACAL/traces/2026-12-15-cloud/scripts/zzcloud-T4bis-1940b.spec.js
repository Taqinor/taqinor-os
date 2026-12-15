import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrireReprise } from './_t1lib'
test('ACAL1940b', async ({ page, context }) => {
  test.setTimeout(200_000)
  await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id: 173 }
  await ouvrir(page, 173); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  r.liste = await page.evaluate(() => document.body.innerText.replace(/\n+/g,' | ').slice(0,4000))
  r.lignesOnduleur = await page.evaluate(() => [...document.querySelectorAll('li,div')].filter(e=>/onduleur/i.test(e.innerText)&&e.innerText.length<260&&!e.querySelector('li')).map(e=>e.innerText.replace(/\n+/g,' | ')))
  await page.mouse.move(1000,600); await page.mouse.wheel(0,900); await page.waitForTimeout(800)
  await cap(page, 'T4b1940_4_liste_bas')
  ecrireReprise('ACAL1940b', r)
})
