import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, ecrire, OUT } from './_e2lib'
test('api', async ({ page }) => {
  test.setTimeout(100_000)
  await carteRefusee(page.context()); await amorcer(page)
  let body = null; page.on('response', async x => { if (/16\/schema-unifilaire\/$/.test(x.url())) body = await x.text().catch(() => null) })
  await ouvrir(page, '16', '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(1500)
  await page.getByTestId('cal-onglet-schema').click(); await page.waitForTimeout(5000)
  writeFileSync(OUT + '/schema-api.json', body || '')
  ecrire('api', { len: body && body.length, soc1: body && (body.match(/.{80}SOC1.{80}/g) || []).slice(0, 3), coupure: body && (body.match(/.{60}Coupure d.urgence.{60}/g) || []).slice(0, 3) })
})
