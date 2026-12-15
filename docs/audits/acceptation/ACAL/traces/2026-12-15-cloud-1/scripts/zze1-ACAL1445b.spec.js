import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_e1lib'
test('1445b', async ({ page, context }) => {
  test.setTimeout(300_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context); await amorcer(page)
  await ouvrir(page, 53, '?mode=guide'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(4000)
  const R = { avant: await page.evaluate(() => !!document.querySelector('.cal-toit-bulle')) }
  await page.mouse.move(409, 552); await page.mouse.down(); await page.mouse.move(420, 570, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(2000)
  R.apres2s = await page.evaluate(() => !!document.querySelector('.cal-toit-bulle'))
  await cap(page, 'ACAL1445-clair-coin-deplace-2s')
  await page.waitForTimeout(6000)
  R.apres8s = await page.evaluate(() => !!document.querySelector('.cal-toit-bulle'))
  await cap(page, 'ACAL1445-clair-coin-deplace-8s')
  writeFileSync(`${OUT}/ACAL1445b.json`, JSON.stringify(R))
})
