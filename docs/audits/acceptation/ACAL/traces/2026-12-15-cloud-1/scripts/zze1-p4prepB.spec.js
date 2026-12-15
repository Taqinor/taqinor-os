import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e1lib'
test('T6 prep B', async ({ page }) => {
  test.setTimeout(450_000)
  const id = readFileSync(OUT + '/pile2-cal-simule.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const dd = page.getByRole('combobox', { name: 'Onduleur', exact: true })
  r.ond = await dd.first().evaluate(e => [...e.options].map(o => o.text)).catch(() => null)
  const h = (r.ond || []).find(t => /Huawei 10kW/.test(t)); if (h) { await dd.first().selectOption({ label: h }); await page.waitForTimeout(3000) }
  r.ondChoisi = await dd.first().evaluate(e => e.options[e.selectedIndex].text).catch(() => null)
  await cap(page, 'zze1p4_T6prep_5_onduleur')
  // horizon
  await page.goto(`/calepinage/${id}?onglet=horizon&mode=expert`); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  r.horizon = await page.evaluate(() => ({ t: (document.querySelector('[data-testid=cal-horizon]')?.innerText || '').slice(0, 1500), btn: [...(document.querySelector('[data-testid=cal-horizon]')?.querySelectorAll('button') || [])].map(b => (b.dataset.testid || '') + '|' + b.innerText.trim()) }))
  await cap(page, 'zze1p4_T6prep_6_horizon')
  ecrire('zze1p4_T6prepB', r)
})
