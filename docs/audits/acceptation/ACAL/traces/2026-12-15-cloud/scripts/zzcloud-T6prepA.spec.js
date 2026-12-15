import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6 prep A', async ({ page, request }) => {
  test.setTimeout(450_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCal(request, 'T6-demo', (d) => { d.zones = []; d.outline = []; d.activeAreaId = ''; d.pin = { lat: 33.5731, lng: -7.5898 }; d.exclusionZones = []; d.environment = []; d.measurements = []; d.result = { panels: 0, kwc: 0, annualKwh: 0 }; delete d.scene; delete d.poseSurfaces; delete d.optimisation; d.horizonProfile = null; return d }, { ville: 'Casablanca' })
  writeFileSync('/tmp/claude-0/s/266761517275/scratchpad/sortie/traces/T6-cal-id.txt', String(id))
  const r = { id, lead }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByPlaceholder('Longueur (m)').first().fill('12'); await page.getByPlaceholder('Largeur (m)').first().fill('8')
  await page.getByText('Créer le toit', { exact: true }).click(); await page.waitForTimeout(5000)
  r.tiltAvant = await page.locator('#rp9-tilt-value').textContent().catch(() => null)
  const tilt = page.locator('#rp9-tilt-range'); await tilt.scrollIntoViewIfNeeded().catch(() => {}); await tilt.fill('20'); await page.waitForTimeout(1500)
  r.tilt = await page.locator('#rp9-tilt-value').textContent().catch(() => null)
  await cap(page, 'T6prep_2_toit')
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  const sel = page.locator('#rp9-pan-module-select')
  r.modules = await sel.evaluate(e => [...e.options].map(o => o.text))
  await sel.selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  const dep = page.getByRole('button', { name: /Déplacer les panneaux/ }).first(); if (await dep.count()) { await dep.scrollIntoViewIfNeeded(); await dep.click(); await page.waitForTimeout(1200) }
  r.fillVisible = await page.locator('#rp9-layout-fill').isVisible().catch(() => false)
  
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || []).slice(0, 2))
  r.tilt2 = await page.locator('#rp9-tilt-value').textContent().catch(() => null)
  await cap(page, 'T6prep_3_panneaux')
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const dd = page.getByRole('combobox', { name: 'Onduleur', exact: true })
  r.ond = await dd.first().evaluate(e => [...e.options].map(o => o.text)).catch(() => null)
  const h = (r.ond || []).find(t => /Huawei 10kW/.test(t)); if (h) { await dd.first().selectOption({ label: h }); await page.waitForTimeout(3000) }
  await cap(page, 'T6prep_4_onduleur')
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(3000)
  r.statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  r.onglets = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map(e => e.innerText + '|' + (e.dataset.testid || '')))
  ecrire('T6prepA', r)
})
