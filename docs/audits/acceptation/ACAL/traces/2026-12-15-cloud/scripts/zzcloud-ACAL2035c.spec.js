import { test } from '@playwright/test'
import fs from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_t1lib'
const T = async (page) => page.evaluate(() => document.body.innerText)
const snip = (t, re, n = 400) => { const m = t.match(re); return m ? t.slice(Math.max(0, m.index - 100), m.index + n).replace(/\s+/g, ' ') : null }
test('ACAL2035c', async ({ page, context }) => {
  test.setTimeout(400_000)
  const id = fs.readFileSync(OUT + '/T8-cal2-id.txt', 'utf8').trim()
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }; const ecrire = () => fs.writeFileSync(OUT + '/ACAL2035c.json', JSON.stringify(r, null, 1))
  r.err = await ouvrir(page, id)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).first().click(); await page.waitForTimeout(2500)
  r.unDeMoins = await page.getByRole('button', { name: /Un de moins/ }).count()
  await page.getByRole('button', { name: /Un de moins/ }).first().click(); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: /Enregistrer le calepinage/ }).click(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: /Recalculer|Relancer la simulation/ }).first().click(); await page.waitForTimeout(25000)
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(3000)
  const t = await T(page)
  r.entete = snip(t, /panneaux? ·/, 80); r.guide = snip(t, /Production de la conception/, 700); r.reviser = await page.getByText(/Réviser le devis/).count()
  await cap(page, 'ACAL2035_7_trois_panneaux_guide'); ecrire()
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(3000)
  const d = await T(page)
  r.docs = { reviser: snip(d, /Réviser/), retenue: snip(d, /retenue par le devis|Production retenue/), simulee: snip(d, /Production simulée/), seul: snip(d, /Un seul chiffre/) }
  r.boutons = await page.getByRole('button').evaluateAll(es => es.map(e => (e.dataset.testid || '') + '|' + e.innerText.replace(/\n/g, ' ').slice(0, 50)).filter(x => /Resynchro|Réviser|devis/i.test(x)))
  await cap(page, 'ACAL2035_8_documents_trois'); ecrire()
})
