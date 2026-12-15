import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('PT1606', async ({ page, request }) => {
  test.setTimeout(580_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCal(request, 'PT1606', (d) => { d.zones = []; d.outline = []; d.activeAreaId = ''; d.pin = { lat: 33.5731, lng: -7.5898 }; d.exclusionZones = []; d.environment = []; d.measurements = []; d.result = { panels: 0, kwc: 0, annualKwh: 0 }; delete d.scene; delete d.poseSurfaces; delete d.optimisation; d.horizonProfile = null; return d }, { ville: 'Casablanca' })
  const r = { id, lead }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByPlaceholder('Longueur (m)').first().fill('12'); await page.getByPlaceholder('Largeur (m)').first().fill('8')
  await page.getByText('Créer le toit', { exact: true }).click(); await page.waitForTimeout(5000)
  const tilt = page.locator('#rp9-tilt-range'); await tilt.scrollIntoViewIfNeeded().catch(() => {}); await tilt.fill('20'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.locator('#rp9-pan-module-select').selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || []).slice(0, 2))
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const dd = page.getByRole('combobox', { name: 'Onduleur', exact: true })
  const ond = await dd.first().evaluate(e => [...e.options].map(o => o.text)).catch(() => null)
  const h = (ond || []).find(t => /Huawei 10kW/.test(t)); if (h) { await dd.first().selectOption({ label: h }); await page.waitForTimeout(3000) }
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  const rec = page.getByTestId('calx48-lancer-bouton'); r.rec = await rec.count()
  if (r.rec) { await rec.click(); await page.waitForTimeout(30000) }
  await cap(page, 'ACAL1606r_1_resultats')
  r.tuile = await page.locator('[data-tuile=ecart-pvgis]').count()
  r.tuileTxt = r.tuile ? await page.locator('[data-tuile=ecart-pvgis]').innerText() : null
  r.note = await page.locator('[data-testid=acal854-ecart-pvgis]').allInnerTexts()
  r.resTxt = await page.getByTestId('cal-panneau-etape').innerText().then(t => (t.match(/[^\n]*(PVGIS|écart|Écart)[^\n]*/g) || [])).catch(() => null)
  ecrire('ACAL1606r_a', r)
  await page.getByTestId('cal-rail-etapes').getByRole('button', { name: /Documents/ }).click(); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1606r_2_documents')
  const b = page.getByTestId('cal-doc-bouton-rapport_etude'); r.grise = await b.isDisabled().catch(() => 'absent')
  const ap = page.getByTestId('cal-doc-apercu-rapport_etude')
  const ctx = page.context(); const np = ctx.waitForEvent('page', { timeout: 60000 }).catch(() => null)
  await ap.click().catch(e => { r.apErr = String(e).slice(0, 150) }); const p2 = await np
  if (p2) { await p2.waitForLoadState().catch(() => {}); r.apUrl = p2.url().slice(0, 120); await p2.waitForTimeout(3000); await p2.screenshot({ path: OUT + '/captures/ACAL1606r_3_apercu.png' }).catch(() => {}) }
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), b.click()])
  await d.saveAs(OUT + '/ACAL1606r_rapport.pdf'); r.nom = d.suggestedFilename()
  ecrire('ACAL1606r', r)
})
