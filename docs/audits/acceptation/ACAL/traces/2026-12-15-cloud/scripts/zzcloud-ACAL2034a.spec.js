import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCalVide, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('ACAL2034a', async ({ page, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCalVide(request, 'T8-ombre')
  writeFileSync(OUT + '/T8-cal2-id.txt', String(id))
  const r = { id, lead }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByPlaceholder('Longueur (m)').first().fill('12'); await page.getByPlaceholder('Largeur (m)').first().fill('8')
  await page.getByText('Créer le toit', { exact: true }).click(); await page.waitForTimeout(5000)
  const tilt = page.locator('#rp9-tilt-range'); await tilt.scrollIntoViewIfNeeded().catch(() => {}); await tilt.fill('20'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.locator('#rp9-pan-module-select').selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  r.entete0 = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux · [^\n]*/) || [''])[0])
  const need = page.locator('#rp9-need-input'); await need.scrollIntoViewIfNeeded(); await need.fill('4'); await need.press('Tab'); await page.waitForTimeout(3500)
  r.entete1 = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux · [^\n]*/) || [''])[0])
  await cap(page, 'ACAL2034_1_quatre_panneaux')
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  r.onduleur = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/onduleur[^\n]*/i) || [''])[0])
  await page.getByRole('button', { name: 'Enregistrer le calepinage' }).first().click().catch(() => {}); await page.waitForTimeout(3500)
  r.statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  ecrire('ACAL2034a', r)
})
