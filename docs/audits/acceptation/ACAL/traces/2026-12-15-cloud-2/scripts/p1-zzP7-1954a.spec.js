import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
const grep = (t) => (t.split('\n').filter(l => /1,35|1,50|Passer outre|capacité publiée|Non jugé|ratio|kWc|Rapport de puissance/i.test(l))).slice(0, 40)
test('1954a', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCal(request, 'P7-1954', ((b) => (ex) => { const d = b(ex); d.poseSurfaces = []; d.environment = []; return d })(rect({ W: 10, H: 22, n: 48, roofType: 'flat', pitchDeg: 10, pitch: { mode: 'degres', degres: 10 } })))
  writeFileSync('/home/user/sortie/p1/P7-1954-id.txt', String(id)); const r = { id, lead }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || []).slice(0, 2))
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
  const sel = page.locator('#rp9-pan-module-select'); r.modules = await sel.evaluate(e => [...e.options].map(o => o.text))
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const dd = page.getByRole('combobox', { name: 'Onduleur', exact: true }).first()
  r.ond = await dd.evaluate(e => [...e.options].map(o => o.text))
  ecrire('1954a', r)
})
