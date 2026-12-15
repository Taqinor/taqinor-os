import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap } from './_e1lib'
import { readFileSync } from 'node:fs'
test('1827b', async ({ page, context }) => {
  test.setTimeout(200000)
  const id = JSON.parse(readFileSync('/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/ACAL1827-mesures.json', 'utf8')).reel.id
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, id); await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-toit-obstacles').scrollIntoViewIfNeeded(); await page.waitForTimeout(800)
  await cap(page, 'ACAL1827-3-reel-obstacles-defile')
})
