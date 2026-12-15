import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, CAL, OUT } from './_e2lib'
const lignes = (page) => page.evaluate(() => document.body.innerText.split('\n').filter(l => /Année 1|Aucun devis|MAD\/an|Moteur du devis|issue du devis/i.test(l)))
async function lire(page, request, id, tag, r) {
  await page.reload(); await page.waitForTimeout(8000)
  r[tag + '_bandeau'] = await lignes(page)
  const el = page.getByText(/Année 1 ~/).first()
  if (await el.count()) { await el.scrollIntoViewIfNeeded().catch(()=>{}); await el.screenshot({ path: `${OUT}/captures/ACAL1239r_${tag}_bandeau.png` }).catch(()=>{}) }
  await cap(page, `ACAL1239r_${tag}_page`)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Économie', exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, `ACAL1239r_${tag}_economie`)
  r[tag + '_eco_onglet'] = await lignes(page)
  const ctx = (await (await request.get(`${CAL}/calepinages/${id}/design-context/`)).json()).chiffrage
  r[tag + '_api'] = { eco: ctx.economie_annee1_mad, kwh: ctx.production_annuelle_kwh, src: ctx.source_production || ctx.source }
}
test('1239r', async ({ page, request }) => {
  test.setTimeout(900_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCal(request, 'PS-1239', (d) => { d.zones = []; d.outline = []; d.activeAreaId = ''; d.pin = { lat: 33.5731, lng: -7.5898 }; d.exclusionZones = []; d.environment = []; d.measurements = []; d.result = { panels: 0, kwc: 0, annualKwh: 0 }; delete d.scene; delete d.poseSurfaces; delete d.optimisation; d.horizonProfile = null; return d }, { ville: 'Casablanca', facture_hiver: '900', facture_ete: '600' })
  const r = { id, lead }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByPlaceholder('Longueur (m)').first().fill('12'); await page.getByPlaceholder('Largeur (m)').first().fill('8')
  await page.getByText('Créer le toit', { exact: true }).click(); await page.waitForTimeout(5000)
  const tilt = page.locator('#rp9-tilt-range'); await tilt.scrollIntoViewIfNeeded().catch(() => {}); await tilt.fill('20'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.locator('#rp9-pan-module-select').selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  const dep = page.getByRole('button', { name: /Déplacer les panneaux/ }).first(); if (await dep.count()) { await dep.scrollIntoViewIfNeeded(); await dep.click(); await page.waitForTimeout(1200) }
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || []).slice(0, 2))
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(3000)
  r.statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  ecrire('ACAL1239r_a', r)
  await page.waitForTimeout(40000)
  await lire(page, request, id, 'avant', r); ecrire('ACAL1239r_a', r)
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(45000)
  await cap(page, 'ACAL1239r_apres_generer')
  const cal = await (await request.get(`${CAL}/calepinages/${id}/`)).json()
  r.devis = cal.devis_id ?? cal.devis
  ecrire('ACAL1239r_a', r)
  await lire(page, request, id, 'apres', r); ecrire('ACAL1239r_a', r)
  await page.waitForTimeout(60000)
  await lire(page, request, id, 'apres2', r); ecrire('ACAL1239r_a', r)
})
