import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
import { id161, reprise, capCadree, relancer, attendreFin, corps } from './_t7lib'
test('T7a 1668 1666 1932', async ({ page }) => {
  test.setTimeout(590_000)
  const id = id161()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, e: {}, posts: [] }
  page.on('request', (q) => { if (q.method() !== 'GET' && /calepinage/.test(q.url()) && q.postData()) r.posts.push({ m: q.method(), url: q.url().replace(/^.*\/api/, ''), body: q.postData().slice(0, 600) }) })
  const f = (i, v) => page.locator('#' + i).fill(v)
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1200)
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(2000)
  const bt = page.getByRole('button', { name: /^(Recalculer|Relancer la sim)/ }).first()
  if (await bt.count()) { await bt.scrollIntoViewIfNeeded(); await bt.click(); await attendreFin(page) }
  const prod = page.locator('#acal167-produit'); r.e.nProd = await prod.count()
  r.e.selecteurs = { produit: r.e.nProd, packs: await page.locator('#acal167-packs').count(), nombre_packs: await page.locator('#acal167-nombre_packs').count() }
  r.e.optionsStock = await prod.locator('option').allInnerTexts()
  // 1668 : liste déroulée, capture cadrée sur le champ
  await capCadree(page, prod, 'T7_1668_1_liste')
  await prod.selectOption({ label: 'Batterie Dyness 10 kWh — 9,22 kWh utiles' })
  const st = page.locator('#acal167-strategie'); const opts = await st.locator('option').allInnerTexts()
  const choisir = async (re) => { await st.scrollIntoViewIfNeeded(); await st.selectOption({ label: opts.find((s) => re.test(s)) }); await page.waitForTimeout(500) }
  await choisir(/Autoconsommation/)
  const cp = page.locator('#acal167-couplage'); if (await cp.count()) await cp.selectOption({ index: 1 }).catch(() => {})
  const pk = page.locator('#acal167-packs'); r.e.packsCount = await pk.count(); await pk.fill('2'); r.e.packsValeur = await pk.inputValue()
  await capCadree(page, pk, 'T7_1668_2_packs2')
  r.posts.length = 0
  await relancer(page)
  r.e.postsAutoconso = r.posts.slice()
  const tab = page.getByTestId('calx14-groupes'); r.e.tableau = await tab.innerText().catch(() => null)
  if (await tab.count()) await capCadree(page, tab, 'T7_1668_3_tableau')
  r.e.produitApresRelance = await prod.inputValue().catch(() => null)
  // relecture après rechargement
  r.err2 = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1200)
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(2500)
  r.e.rechargement = { produit: await page.locator('#acal167-produit').inputValue().catch(() => null), packs: await page.locator('#acal167-packs').inputValue().catch(() => null), tableau: await page.getByTestId('calx14-groupes').innerText().catch(() => null) }
  await cap(page, 'T7_1668_4_recharge')
  // 1666 : secours, 2 appareils
  await choisir(/secours/i)
  const aj = page.getByTestId('acal788-ajouter'); r.e.ajouterCount = await aj.count()
  await aj.click(); await aj.click()
  await f('acal788-0-nom', 'Frigo'); await f('acal788-0-puissance_continue_kw', '0.15'); await f('acal788-0-puissance_pointe_kw', '0.6'); await f('acal788-0-quantite', '1')
  await f('acal788-1-nom', 'Lumières'); await f('acal788-1-puissance_continue_kw', '0.2'); await f('acal788-1-puissance_pointe_kw', '0.2'); await f('acal788-1-quantite', '5')
  await f('acal788-duree', '4')
  await relancer(page)
  const res = page.getByText(/Réserve de secours déduite/).first()
  r.e.reserveSecours = await page.getByText(/Réserve de secours déduite/).allInnerTexts()
  if (r.e.reserveSecours.length) await capCadree(page, res, 'T7_1666_1_secours')
  await choisir(/pointe/i); await f('acal167-seuil_effacement_kw', '1.2')
  r.posts.length = 0
  await relancer(page)
  r.e.postsPointe = r.posts.slice()
  r.e.reservePointe = await page.getByText(/Réserve de secours déduite/).allInnerTexts()
  // même zone : bloc Résultat Stratégie retenue
  const strat = page.getByText(/Stratégie retenue/).first(); r.e.strategieRetenue = await strat.innerText().catch(() => null)
  await capCadree(page, strat, 'T7_1666_2_pointe_meme_zone')
  r.e.pointeCorps = (await corps(page)).match(/.{0,200}(Effacement de pointe|Réserve de secours).{0,200}/g)
  // 1932
  const act = page.locator('#acal167-actif'); await act.scrollIntoViewIfNeeded(); if (!(await act.isChecked().catch(() => true))) await act.check().catch(() => {})
  await f('acal167-jours', '2'); await f('acal791-veille_pct', '30'); await f('acal791-entretien_pct', '20'); await f('acal791-arret_pct', '10')
  const g = page.locator('#acal803-actif'); await g.scrollIntoViewIfNeeded(); if (!(await g.isChecked())) await g.check()
  await f('acal803-puissance_kw', '5'); await f('acal803-soc_demarrage_pct', '20'); await f('acal803-soc_arret_pct', '80')
  await relancer(page)
  const ph = page.getByText(/le groupe ne démarre jamais/i); r.e.phraseCount = await ph.count()
  r.e.phrase = await ph.allInnerTexts()
  if (r.e.phraseCount) { await capCadree(page, ph.first(), 'T7_1932_phrase') }
  r.e.zeroH = await page.getByText(/0 h/).allInnerTexts()
  reprise('ACAL1668', 'reprise_t7', r); ecrire('T7a', r)
})
