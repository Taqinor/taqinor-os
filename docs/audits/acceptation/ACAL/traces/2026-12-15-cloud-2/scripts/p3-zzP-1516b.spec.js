import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
test('ACAL1516b', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id } = await creerCal(request, 'P3-1516b', (ex) => { const d = rect({ W: 30, H: 20, n: 20, neededPanels: 20 })(ex); delete d.poseSurfaces; return d })
  const r = { id }
  await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.locator('#rp9-pan-module-select').selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const dd = page.getByRole('combobox', { name: 'Onduleur', exact: true })
  const huawei = (await dd.first().evaluate(e => [...e.options].map(o => o.text))).find(t => new RegExp(process.env.ONDU).test(t))
  if (huawei) { await dd.first().selectOption({ label: huawei }); await page.waitForTimeout(3000) }
  const b = page.getByRole('button', { name: /Raccorder automatiquement/ }).filter({ visible: true }).first()
  await b.click(); await page.waitForTimeout(7000)
  await cap(page, 'ACAL1516_3_'+process.env.TAG+'')
  r.bandeau = await page.evaluate(() => document.body.innerText.match(/[^\n]*(Chaîne|chaîne|× )[^\n]*/g)?.slice(0, 20))
  ecrire('ACAL1516b'+process.env.TAG, r)
})
