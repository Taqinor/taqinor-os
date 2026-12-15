import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire } from './_e2lib'
const L = process.env.PW_L || '12', W = process.env.PW_W || '8', OND = new RegExp(process.env.PW_OND || 'Huawei 10kW'), TAG = process.env.PW_TAG || 'A', TYPE = process.env.PW_TYPE || ''
test('PW prep', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCal(request, 'PW-' + TAG, (d) => { d.zones = []; d.outline = []; d.activeAreaId = ''; d.pin = { lat: 33.5731, lng: -7.5898 }; d.exclusionZones = []; d.environment = []; d.measurements = []; d.result = { panels: 0, kwc: 0, annualKwh: 0 }; delete d.scene; delete d.poseSurfaces; delete d.optimisation; d.horizonProfile = null; return d }, { ville: 'Casablanca', facture_hiver: process.env.PW_FACT || '800' })
  const r = { id, lead }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByPlaceholder('Longueur (m)').first().fill(L); await page.getByPlaceholder('Largeur (m)').first().fill(W)
  await page.getByText('Créer le toit', { exact: true }).click(); await page.waitForTimeout(5000)
  const tilt = page.locator('#rp9-tilt-range'); await tilt.scrollIntoViewIfNeeded().catch(() => {}); await tilt.fill('20'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  const sel = page.locator('#rp9-pan-module-select')
  await sel.selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  const dep = page.getByRole('button', { name: /Déplacer les panneaux/ }).first(); if (await dep.count()) { await dep.scrollIntoViewIfNeeded(); await dep.click(); await page.waitForTimeout(1200) }
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || []).slice(0, 2))
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-materiel-electrique').click(); await page.waitForTimeout(1000)
  const dd = page.locator('#acal149-champ-onduleur_produit'); await dd.scrollIntoViewIfNeeded()
  r.ond = await dd.evaluate(e => [...e.options].map(o => o.text))
  const h = r.ond.find(t => OND.test(t)); r.choisi = h; if (h) { await dd.selectOption({ label: h }); await page.waitForTimeout(2500) }
  await cap(page, 'PWprep_' + TAG)
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(6000)
  r.statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  ecrire('PWprep_' + TAG, r)
})
