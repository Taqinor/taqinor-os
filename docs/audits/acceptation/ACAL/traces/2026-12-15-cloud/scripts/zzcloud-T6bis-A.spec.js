import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6bis A : 1668 1666 1932', async ({ page }) => {
  test.setTimeout(560_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, etapes: {} }
  const posts = []
  page.on('request', (q) => { if (q.method() !== 'GET' && /entree|electrique/i.test(q.url())) posts.push(q.postData()) })
  const f = (i, v) => page.locator('#' + i).fill(v)
  const rail = () => page.getByTestId('cal-rail-etapes')
  const bat = async () => { await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1200); await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(2000) }
  const txt = () => page.evaluate(() => { const p = [...document.querySelectorAll('[role=tabpanel]')].filter(e => e.offsetParent); return (p.map(e => e.innerText).join('\n==\n') || document.body.innerText).replace(/\n+/g, ' | ') })
  const simuler = async (tag) => {
    await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1200)
    await page.getByTestId('cal-onglet-production').click(); await page.waitForTimeout(1500)
    const b = page.getByRole('button', { name: /Recalculer|Lancer la simulation/ }).first()
    r.etapes[tag + '_bouton'] = await b.innerText().catch(() => null)
    await b.click().catch((e) => { r.etapes[tag + '_clicErr'] = String(e).slice(0, 150) })
    await page.waitForTimeout(3000)
    for (let i = 0; i < 40; i++) { if (!(await page.getByText(/Simulation en cours/).count())) break; await page.waitForTimeout(3000) }
    await page.waitForTimeout(1500)
    await bat()
  }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2500)
  await bat()
  r.etapes.depart = { txt: (await txt()).slice(0, 2500), produit: await page.locator('#acal167-produit').count(), selects: await page.evaluate(() => [...document.querySelectorAll('[data-testid=acal167-declaration] select')].map(s => ({ id: s.id, opts: [...s.options].map(o => o.text) }))) }
  await cap(page, 'T6bis_A_1_batterie_depart')
  // ---- 1668 : choix d'une batterie du stock
  const prod = page.locator('#acal167-produit')
  if (await prod.count()) {
    r.etapes.stock = await prod.locator('option').allInnerTexts()
    const o = await prod.locator('option').evaluateAll(os => os.filter(x => x.value).map(x => x.value))
    if (o.length) await prod.selectOption(o[0])
    await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await cap(page, 'T6bis_A_2_stock_choisi')
    await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000)
    r.etapes.corpsStock = posts.slice(-1)[0]
    await simuler('stock'); r.etapes.apresStock = (await txt()).slice(0, 2500); await cap(page, 'T6bis_A_3_apres_simu_stock')
  }
  // ---- 1666 : secours puis effacement de pointe
  const st = page.locator('#acal167-strategie'); const opts = await st.locator('option').allInnerTexts(); r.etapes.strategies = opts
  const choisir = async (re) => { await st.scrollIntoViewIfNeeded(); await st.selectOption({ label: opts.find((s) => re.test(s)) }); await page.waitForTimeout(500) }
  await choisir(/secours/i)
  await page.getByTestId('acal788-ajouter').click(); await page.getByTestId('acal788-ajouter').click()
  await f('acal788-0-nom', 'Frigo'); await f('acal788-0-puissance_continue_kw', '0.15'); await f('acal788-0-puissance_pointe_kw', '0.6'); await f('acal788-0-quantite', '1')
  await f('acal788-1-nom', 'Lumières'); await f('acal788-1-puissance_continue_kw', '0.2'); await f('acal788-1-puissance_pointe_kw', '0.2'); await f('acal788-1-quantite', '5')
  await f('acal788-duree', '4')
  await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000)
  r.etapes.corpsSecours = posts.slice(-1)[0]
  await simuler('secours'); r.etapes.apresSecours = (await txt()).slice(0, 3000); await cap(page, 'T6bis_A_4_resultat_secours')
  r.etapes.reserveSecours = await page.getByText(/Réserve de secours déduite/).allInnerTexts()
  await choisir(/pointe/i); await f('acal167-seuil_effacement_kw', '1.2')
  await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000)
  r.etapes.corpsPointe = posts.slice(-1)[0]
  await simuler('pointe'); r.etapes.apresPointe = (await txt()).slice(0, 3000); await cap(page, 'T6bis_A_5_resultat_pointe')
  r.etapes.reservePointe = await page.getByText(/Réserve de secours déduite/).allInnerTexts()
  // ---- 1932 : hors réseau, veille 30 / démarrage 20
  const act = page.locator('#acal167-actif'); await act.scrollIntoViewIfNeeded()
  if ((await act.getAttribute('aria-checked')) !== 'true' && (await act.getAttribute('data-state')) !== 'checked') await act.click().catch(() => {})
  await page.waitForTimeout(500)
  await f('acal167-jours', '2').catch(() => {})
  await f('acal791-veille_pct', '30').catch(() => {}); await f('acal791-entretien_pct', '20').catch(() => {}); await f('acal791-arret_pct', '10').catch(() => {})
  const g = page.locator('#acal803-actif'); await g.scrollIntoViewIfNeeded(); if (!(await g.isChecked().catch(() => true))) await g.check()
  await page.waitForTimeout(400)
  await f('acal803-puissance_kw', '5'); await f('acal803-soc_demarrage_pct', '20'); await f('acal803-soc_arret_pct', '80')
  const hm = page.locator('#acal803-heures_max_par_jour'); if (await hm.count()) await hm.fill('8')
  await cap(page, 'T6bis_A_6_saisie_groupe')
  await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000)
  r.etapes.corpsGroupe = posts.slice(-1)[0]
  r.etapes.avertGroupe = await page.getByTestId('acal167-avertissements').allInnerTexts().catch(() => [])
  await simuler('groupe'); r.etapes.apresGroupe = (await txt()).slice(0, 4000)
  r.etapes.phraseGroupe = await page.getByText(/ne démarre jamais|ne tournera jamais|sous la veille/i).allInnerTexts()
  r.etapes.heures = await page.getByText(/tourné|0 h/).allInnerTexts()
  await cap(page, 'T6bis_A_7_resultat_groupe')
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 700); await page.waitForTimeout(600); await cap(page, 'T6bis_A_8_resultat_groupe_bas')
  ecrire('T6bis_A', r)
})
