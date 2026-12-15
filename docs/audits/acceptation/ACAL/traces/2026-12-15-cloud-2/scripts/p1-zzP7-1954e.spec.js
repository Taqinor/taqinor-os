import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1954e', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync('/home/user/sortie/p1/P7-1954-id.txt','utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }; r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3500)
  r.pret = await page.evaluate(() => (document.body.innerText.match(/Prêt à envoyer[\s\S]{0,2200}/) || [''])[0])
  const b = page.getByTestId('cal-pret-plus-ratio_dc_ac'); if (await b.count()) { await b.click(); await page.waitForTimeout(800) }
  await page.getByText('Puissance des panneaux face à l’onduleur').first().scrollIntoViewIfNeeded()
  r.ratio = await page.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('Puissance des panneaux face'); return t.slice(i, i + 700) })
  await cap(page, 'ACAL1954e_pret_ratio')
  ecrire('1954e', r)
})
