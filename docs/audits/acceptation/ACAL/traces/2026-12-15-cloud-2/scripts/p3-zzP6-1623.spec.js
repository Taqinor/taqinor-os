import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
const CLE = 'rendement_specifique_max_kwh_kwc'
async function reglage(page, valeur, source, tag) {
  await page.goto('/calepinage/reglages'); await page.getByTestId('calx69-ecran').waitFor(); await page.waitForTimeout(3000)
  const l = page.getByTestId('calx69-ligne-' + CLE)
  await l.scrollIntoViewIfNeeded()
  const inp = page.getByTestId('calx69-valeur-' + CLE).locator('input').first()
  const sel = page.getByTestId('calx69-source-' + CLE).locator('select')
  const avant = { valeur: await inp.inputValue(), source: await sel.inputValue(), texte: await l.innerText() }
  await inp.fill(valeur)
  if (source) await sel.selectOption({ label: source }); else await sel.selectOption('')
  await cap(page, `ACAL1623_${tag}_reglage`)
  await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3000)
  const msg = await page.getByTestId('calx69-message').innerText().catch(() => null)
  const err = await page.getByTestId('calx69-erreur-generale').innerText().catch(() => null)
  await page.getByTestId('calx69-ligne-' + CLE).scrollIntoViewIfNeeded(); await cap(page, `ACAL1623_${tag}_enregistre`)
  return { avant, msg, err, apres: { valeur: await inp.inputValue(), source: await sel.inputValue() } }
}
async function simuler(page, id, tag) {
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  await page.getByTestId('calx48-lancer-bouton').click()
  await page.waitForTimeout(45_000)
  const txt = await page.evaluate(() => document.body.innerText)
  await cap(page, `ACAL1623_${tag}_resultats`)
  const hits = txt.match(/[^\n]*vraisemblable[^\n]*/g) || []
  if (hits.length) { await page.getByText(/vraisemblable/).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await cap(page, `ACAL1623_${tag}_phrase`) }
  return { hits, periimee: /simulation périmée/.test(txt), prod: (txt.match(/PRODUCTIBLE\n[^\n]*/) || [''])[0], p50: (txt.match(/PRODUCTION ANNUELLE \(P50\)\n[^\n]*/) || [''])[0] }
}
test('ACAL1623', async ({ page }) => {
  test.setTimeout(580_000)
  const id = readFileSync(OUT + '/P6-sim-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.s1500 = await reglage(page, '1500', 'Saisie', 'a1500'); r.sim1500 = await simuler(page, id, 'a1500')
  ecrire('ACAL1623', r)
  r.s800 = await reglage(page, '800', 'Saisie', 'b800'); r.sim800 = await simuler(page, id, 'b800')
  ecrire('ACAL1623', r)
  r.efface = await reglage(page, '', null, 'c_efface'); r.simEfface = await simuler(page, id, 'c_efface')
  ecrire('ACAL1623', r)
})
