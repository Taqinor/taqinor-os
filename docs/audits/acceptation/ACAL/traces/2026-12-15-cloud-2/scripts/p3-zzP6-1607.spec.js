import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
const phase = process.env.PHASE || 'avant'
test('ACAL1607 ' + phase, async ({ page }) => {
  test.setTimeout(400_000)
  const id = readFileSync(OUT + '/P6-sim-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, phase }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  if (phase !== 'avant') {
    await page.getByTestId('calx48-lancer-bouton').click(); await page.waitForTimeout(3000)
    for (let i = 0; i < 20; i++) { await page.waitForTimeout(8000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours|Calcul en cours/.test(t)) break }
    await page.waitForTimeout(3000)
  }
  const txt = await page.evaluate(() => document.body.innerText)
  r.avecChaleur = (txt.match(/[^\n]*Chaleur des panneaux[^\n]*/g) || [])
  r.complet = (txt.match(/[^\n]*Pour un résultat complet[^\n]*/g) || [])
  r.noct = (txt.match(/[^\n]*(NOCT|thermique|températures habituelles|forfait)[^\n]*/gi) || [])
  r.manque = (txt.match(/Ce qui manque encore[\s\S]{0,1800}/) || [''])[0]
  r.p50 = (txt.match(/PRODUCTION ANNUELLE[^\n]*\n[^\n]*/i) || [''])[0]
  await cap(page, `ACAL1607_${phase}_1`)
  // chercher l'étape thermique dans le détail des pertes
  const det = page.getByText('Détails statistiques'); if (await det.count()) { await det.first().scrollIntoViewIfNeeded() }
  const el = page.getByText(/Chaleur des panneaux/).first(); if (await el.count()) { await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(500); r.ligneChaleur = await el.evaluate(e => (e.closest('li,tr,div')||e).innerText) ; await cap(page, `ACAL1607_${phase}_2_chaleur`) }
  ecrire('ACAL1607_' + phase, r)
})
