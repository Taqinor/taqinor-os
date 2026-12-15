import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6bis C : 1668 1666 1932 relance', async ({ page }) => {
  test.setTimeout(580_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, e: {} }
  const f = (i, v) => page.locator('#' + i).fill(v)
  const rail = () => page.getByTestId('cal-rail-etapes')
  const txt = () => page.evaluate(() => { const p = [...document.querySelectorAll('[role=tabpanel]')].filter(e => e.offsetParent); return (p.map(e => e.innerText).join('\n==\n') || document.body.innerText).replace(/\n+/g, ' | ') })
  const relancer = async (tag) => {
    const b = page.getByRole('button', { name: 'Enregistrer et relancer la simulation' })
    await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(4000)
    for (let i = 0; i < 40; i++) { if (!(await page.getByText(/Simulation en cours|Calcul en cours/).count())) break; await page.waitForTimeout(3000) }
    await page.waitForTimeout(2500)
    r.e[tag] = await txt()
    r.e[tag + '_perimee'] = await page.getByText(/simulation périmée/).count()
  }
  r.err0 = await ouvrir(page, id); await page.waitForTimeout(2500)
  await rail().getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const ond = page.getByRole('combobox', { name: 'Onduleur', exact: true })
  r.e.ondAvant = await ond.locator('option:checked').innerText()
  await ond.selectOption({ label: 'Onduleur hybride Deye 10kW Triphasé (Deye) · En stock' }); await page.waitForTimeout(1500)
  await cap(page, 'T6bis_C_0_onduleur_deye')
  await page.getByTestId('cal-enregistrer-calepinage').click(); await page.waitForTimeout(3500)
  r.e.ondApres = await ond.locator('option:checked').innerText()
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2500)
  await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1200)
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(2000)
  await cap(page, 'T6bis_C_0_ouverture'); r.e.txt0 = (await txt()).slice(0,1500); r.e.nProdPerimee = await page.locator('#acal167-produit').count(); const rl = page.getByRole('button', { name: /^Relancer la sim/ }).first(); r.e.rl = await rl.count(); if (r.e.rl) { await rl.scrollIntoViewIfNeeded(); await rl.click(); await page.waitForTimeout(4000); for (let i=0;i<40;i++){ if(!(await page.getByText(/Simulation en cours|Calcul en cours/).count())) break; await page.waitForTimeout(3000)} await page.waitForTimeout(2500); await cap(page,'T6bis_C_0b_apres_relance') } const prod = page.locator('#acal167-produit'); r.e.nProd = await prod.count(); if (!r.e.nProd) { ecrire('T6bis_C', r); return }
  r.e.produitRelu = { valeur: await prod.inputValue(), libelle: await prod.locator('option:checked').innerText() }
  const st = page.locator('#acal167-strategie'); const opts = await st.locator('option').allInnerTexts()
  const choisir = async (re) => { await st.scrollIntoViewIfNeeded(); await st.selectOption({ label: opts.find((s) => re.test(s)) }); await page.waitForTimeout(500) }
  // 1668 : une batterie du stock + stratégie autoconsommation
  await prod.selectOption({ label: 'Batterie Dyness 10 kWh — 9,22 kWh utiles' })
  await choisir(/Autoconsommation/)
  const cp = page.locator('#acal167-couplage'); if (await cp.count()) await cp.selectOption({ index: 1 }).catch(() => {})
  const np = page.locator('#acal167-nombre_packs'); if (await np.count()) await np.fill('2')
  await cap(page, 'T6bis_C_1_stock_autoconso')
  await relancer('stock'); await cap(page, 'T6bis_C_2_resultat_stock')
  r.e.stockApresRelance = { valeur: await prod.inputValue().catch(() => null), tableau: await page.getByTestId('calx14-groupes').innerText().catch(() => null) }
  // 1666
  await choisir(/secours/i)
  await page.getByTestId('acal788-ajouter').click(); await page.getByTestId('acal788-ajouter').click()
  await f('acal788-0-nom', 'Frigo'); await f('acal788-0-puissance_continue_kw', '0.15'); await f('acal788-0-puissance_pointe_kw', '0.6'); await f('acal788-0-quantite', '1')
  await f('acal788-1-nom', 'Lumières'); await f('acal788-1-puissance_continue_kw', '0.2'); await f('acal788-1-puissance_pointe_kw', '0.2'); await f('acal788-1-quantite', '5')
  await f('acal788-duree', '4')
  await relancer('secours'); await cap(page, 'T6bis_C_3_resultat_secours')
  r.e.reserveSecours = await page.getByText(/Réserve de secours déduite/).allInnerTexts()
  await choisir(/pointe/i); await f('acal167-seuil_effacement_kw', '1.2')
  await relancer('pointe'); await cap(page, 'T6bis_C_4_resultat_pointe')
  r.e.reservePointe = await page.getByText(/Réserve de secours déduite/).allInnerTexts()
  // 1932
  const act = page.locator('#acal167-actif'); await act.scrollIntoViewIfNeeded()
  r.e.actifAvant = await act.isChecked().catch(() => null)
  if (!r.e.actifAvant) await act.check().catch(() => {})
  await f('acal167-jours', '2'); await f('acal791-veille_pct', '30'); await f('acal791-entretien_pct', '20'); await f('acal791-arret_pct', '10')
  const g = page.locator('#acal803-actif'); await g.scrollIntoViewIfNeeded(); if (!(await g.isChecked())) await g.check()
  await f('acal803-puissance_kw', '5'); await f('acal803-soc_demarrage_pct', '20'); await f('acal803-soc_arret_pct', '80')
  await relancer('groupe'); await cap(page, 'T6bis_C_5_resultat_groupe')
  r.e.phraseGroupe = await page.getByText(/ne démarre jamais|ne tournera jamais|sous la veille|0 h/i).allInnerTexts()
  r.e.blocGroupe = await page.evaluate(() => { const t = document.body.innerText; const i = t.search(/groupe a tourné|Groupe électrogène|heures de marche/i); return i < 0 ? null : t.slice(Math.max(0, i - 300), i + 600).replace(/\n+/g, ' | ') })
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 900); await page.waitForTimeout(600); await cap(page, 'T6bis_C_6_resultat_groupe_bas')
  ecrire('T6bis_C', r)
})
