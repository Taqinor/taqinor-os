import { test } from '@playwright/test'
import { writeFileSync, readFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, rect, ouvrir, cap, ecrire, OUT } from './_e2lib'
const phase = process.env.PHASE || 'avant'
test('1607j ' + phase, async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { phase }
  let id
  if (phase === 'avant') {
    const f = rect({ W: 12, H: 8, n: 13, roofType: 'pitched', pitchDeg: 22 })
    const c = await creerCal(request, 'PU-1607', f, { ville: 'Casablanca' }); id = c.id
    writeFileSync(OUT + '/PU1607-id.txt', String(id))
    r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
    await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
    await page.getByTestId('cal-onglet-materiel-electrique').click(); await page.waitForTimeout(2000)
    r.modOpts = await page.locator('#acal149-champ-module_produit option').allInnerTexts()
    await page.locator('#acal149-champ-module_produit').selectOption({ label: r.modOpts.find(o => /Démo PU/.test(o)) }); await page.waitForTimeout(1500)
    await page.locator('#acal149-champ-onduleur_produit').selectOption({ label: 'Onduleur hybride Deye 5kW Monophasé (Deye) · En stock' }); await page.waitForTimeout(2500)
    await page.getByTestId('acal149-enregistrer').click(); await page.waitForTimeout(3000)
  } else {
    id = readFileSync(OUT + '/PU1607-id.txt', 'utf8').trim()
    r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  }
  r.id = id
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3500)
  await cap(page, `ACAL1607r_5_${phase}_resultats_avant_calcul`)
  const rec = page.getByRole('button', { name: /Relancer la simulation|Lancer|Simuler|Recalculer/ })
  r.btn = await rec.allInnerTexts()
  if (await rec.count()) { await rec.first().click(); await page.waitForTimeout(100000) }
  await cap(page, `ACAL1607r_6_${phase}_resultats`)
  const txt = await page.evaluate(() => document.body.innerText)
  r.complet = (txt.match(/Pour un résultat complet[\s\S]{0,1500}/) || [null])[0]
  r.chaleur = txt.match(/[^\n]*(Chaleur|NOCT|thermique)[^\n]*/gi)
  r.txt = txt.slice(0, 5000)
  ecrire('ACAL1607r_j_' + phase, r)
})
