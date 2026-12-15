import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCalVide, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T8 prep', async ({ page, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCalVide(request, 'T8-demo')
  writeFileSync(OUT + '/T8-cal-id.txt', String(id))
  const r = { id, lead }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByPlaceholder('Longueur (m)').first().fill('12'); await page.getByPlaceholder('Largeur (m)').first().fill('8')
  await page.getByText('Créer le toit', { exact: true }).click(); await page.waitForTimeout(5000)
  const tilt = page.locator('#rp9-tilt-range'); await tilt.scrollIntoViewIfNeeded().catch(() => {}); await tilt.fill('20'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  const sel = page.locator('#rp9-pan-module-select')
  r.modules = await sel.evaluate(e => [...e.options].map(o => o.text))
  await sel.selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  r.fillVisible = await page.locator('#rp9-layout-fill').isVisible().catch(() => false)
  r.boutons = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => (e.dataset.testid || e.id || '') + '|' + e.innerText.trim().slice(0, 50)))
  if (r.fillVisible) { await page.locator('#rp9-layout-fill').click(); await page.waitForTimeout(6000) }
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || []).slice(0, 2))
  await cap(page, 'T8prep_3_panneaux')
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const dd = page.getByRole('combobox', { name: 'Onduleur', exact: true })
  r.ond = await dd.first().evaluate(e => [...e.options].map(o => o.text)).catch(() => null)
  const h = (r.ond || []).find(t => /Huawei 10kW/.test(t)); if (h) { await dd.first().selectOption({ label: h }); await page.waitForTimeout(3000) }
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(3000)
  r.statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-production').click().catch(() => {}); await page.waitForTimeout(1500)
  const b = page.getByRole('button', { name: /Recalculer|Lancer la simulation|Simuler/ }).first()
  r.simBouton = await b.innerText().catch(() => null)
  await b.click().catch(() => {}); await page.waitForTimeout(3000)
  for (let i = 0; i < 40; i++) { if (!(await page.getByText(/Simulation en cours/).count())) break; await page.waitForTimeout(3000) }
  await page.waitForTimeout(2000)
  r.panneau = await page.evaluate(() => (document.querySelector('[data-testid=cal-panneau-etape]')?.innerText || '').slice(0, 2500))
  await cap(page, 'T8prep_5_simule')
  ecrire('T8prep', r)
})
