import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT, CAL } from './_e1lib'
test('1840p', async ({ page, request }) => {
  test.setTimeout(450_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id } = await creerCal(request, 'E1-1840p', (d) => { d.zones = []; d.outline = []; d.activeAreaId = ''; d.pin = { lat: 33.5731, lng: -7.5898 }; d.exclusionZones = []; d.environment = []; d.measurements = []; d.result = { panels: 0, kwc: 0, annualKwh: 0 }; delete d.scene; delete d.poseSurfaces; delete d.optimisation; d.horizonProfile = null; return d }, { ville: 'Casablanca' })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByPlaceholder('Longueur (m)').first().fill('12'); await page.getByPlaceholder('Largeur (m)').first().fill('8')
  await page.getByText('Créer le toit', { exact: true }).click(); await page.waitForTimeout(5000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.locator('#rp9-pan-module-select').selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  const dep = page.getByRole('button', { name: /Déplacer les panneaux/ }).first(); if (await dep.count()) { await dep.scrollIntoViewIfNeeded(); await dep.click(); await page.waitForTimeout(1200) }
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(4000)
  const statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/calepinage/${id}/client`)
  const log = []; let vu = false
  for (let i = 0; i < 25; i++) { await page.waitForTimeout(2500); const t = await page.evaluate(() => document.body.innerText.split('\n').slice(0, 16).join(' | ')); const k = /Estimation de la pose/.test(t); log.push(i * 2.5 + 's ' + t.slice(60, 220)); if (k && !vu) { vu = true; await cap(page, 'ACAL1840r2-tel-estimation') } if (/Simulation à jour/.test(t)) break }
  writeFileSync(OUT + '/ACAL1840p.json', JSON.stringify({ id, statut, vu, log }, null, 2))
})
