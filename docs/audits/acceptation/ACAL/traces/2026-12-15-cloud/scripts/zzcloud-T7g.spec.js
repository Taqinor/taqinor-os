import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL } from './_t1lib'
import { id161, reprise, capCadree, attendreFin } from './_t7lib'
test('T7g 1934', async ({ page, context, request }) => {
  test.setTimeout(300_000)
  const id = id161(); await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3500)
  const b0 = page.getByRole('button', { name: /^(Recalculer|Relancer)/ }).first(); r.bouton = await b0.count(); if (r.bouton) { await b0.click(); await attendreFin(page); await page.waitForTimeout(3500) }
  r.pc = await page.evaluate(() => { const t = document.body.innerText; return { complet: /Pour un résultat complet/.test(t), chaleur: (t.match(/[^\n]*Chaleur des panneaux[^\n]*(\n[^\n]*){0,3}/g) || []).slice(0, 3), rapide: (t.match(/[^\n]*Démarrage rapide[^\n]*(\n[^\n]*){0,6}/g) || []).slice(0, 3), vides: (t.match(/[^\n]*réglages? vides?[^\n]*/gi) || []), south: (t.match(/[^\n]*south[^\n]*/g) || []), aucuneValeur: (t.match(/[^\n]*Aucune valeur pour votre société[^\n]*/g) || []) } })
  const l = page.getByText(/Chaleur des panneaux/).filter({ visible: true }).first(); r.nChaleur = await l.count()
  if (r.nChaleur) await capCadree(page, page.getByText(/aucune ligne « Plein sud »/).filter({ visible: true }).first().locator('xpath=../..'), 'T7_1934_1_chaleur')
  const d = page.getByText(/Démarrage rapide/).filter({ visible: true }).first(); r.nRapide = await d.count()
  if (r.nRapide) await capCadree(page, d, 'T7_1934_2_demarrage')
  await cap(page, 'T7_1934_3_page')
  const res = await (await request.get(`${CAL}/calepinages/${id}/resultat/`)).json()
  const c = res.cascade || res.resultat?.cascade || {}
  r.thermique = (c.etapes || []).filter((e) => e.etape === 'thermique').map((e) => ({ motif: e.motif_omission, perte: e.perte_pct }))
  r.lignes = (c.a_renseigner?.lignes || []).map((x) => ({ etape: x.etape, cle: x.cle, nature: x.nature, motif: x.motif }))
  r.demarrageTestid = await page.getByTestId('acal700-demarrage').count(); if (r.demarrageTestid) { await capCadree(page, page.getByTestId('acal700-demarrage').first(), 'T7_1934_4_demarrage_bloc'); r.demarrageTexte = await page.getByTestId('acal700-demarrage-texte').first().innerText() }
  reprise('ACAL1934-T6', 'reprise_t7', r); ecrire('T7g', r)
})
