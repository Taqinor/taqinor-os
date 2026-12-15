import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
import { id161 } from './_t7lib'
test('T7k restauration module 161', async ({ page, context }) => {
  test.setTimeout(200_000)
  const id = id161(); await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  const sel = page.locator('#rp9-pan-module-select'); const o = await sel.locator('option').allInnerTexts()
  await sel.selectOption({ label: o.find((x) => /Jinko/.test(x)) }); await page.waitForTimeout(3500)
  await page.getByTestId('cal-enregistrer-calepinage').click(); await page.waitForTimeout(4000)
  const r = { apres: await sel.locator('option:checked').innerText(), entete: await page.getByTestId('cal-coque').innerText().then((t) => t.slice(0, 120)) }
  ecrire('T7k', r)
})
