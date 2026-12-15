import { test } from '@playwright/test'
import { cap, ecrire } from './_t1lib'
import { ouvrirBatterie } from './_t3lib'
test('ACAL1666-1667-1932-1668', async ({ page, request }) => {
  test.setTimeout(500_000)
  const { cal, posts, err } = await ouvrirBatterie(page, request, 'T3-1666')
  const r = { cal, err }
  const f = (id, v) => page.locator('#' + id).fill(v)
  const st = page.locator('#acal167-strategie'); await st.scrollIntoViewIfNeeded()
  const opts = await page.locator('#acal167-strategie option').allInnerTexts()
  const choisir = async (re) => { await st.scrollIntoViewIfNeeded(); await st.selectOption({ label: opts.find((s) => re.test(s)) }); await page.waitForTimeout(500) }
  const corps = () => posts.filter((p) => p.m !== 'GET').map((p) => p.body).slice(-1)[0]
  const clic = async () => { const n = posts.length; await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000) }
  // ---------- 1668 : onglet sans simulation
  r.t1668 = {}
  r.t1668.avantSimu = await page.evaluate(() => ({ champs: [...document.querySelectorAll('[data-testid=acal167-declaration] label')].map((l) => l.innerText.trim()), selects: [...document.querySelectorAll('[data-testid=acal167-declaration] select')].map((s) => ({ id: s.id, opts: [...s.options].map((o) => o.text) })), bandeau: document.querySelector('[data-testid=calx14-non-simule]')?.innerText || null, panneau: document.querySelector('[data-testid=calx14-panneau]')?.innerText.slice(0, 600) }))
  await cap(page, 'ACAL1668_1_onglet_sans_simulation')
  // ---------- 1666
  await choisir(/secours/i)
  await page.getByTestId('acal788-ajouter').click(); await page.getByTestId('acal788-ajouter').click()
  await f('acal788-0-nom', 'Frigo'); await f('acal788-0-puissance_continue_kw', '0.15'); await f('acal788-0-puissance_pointe_kw', '0.6'); await f('acal788-0-quantite', '1')
  await f('acal788-1-nom', 'Lumières'); await f('acal788-1-puissance_continue_kw', '0.2'); await f('acal788-1-puissance_pointe_kw', '0.2'); await f('acal788-1-quantite', '5')
  await f('acal788-duree', '4')
  await clic(); r.corpsSecours = corps(); r.msgSecours = await page.getByTestId('acal167-message').innerText().catch(() => null)
  r.reserveTexte1 = await page.getByTestId('acal788-reserve').innerText().catch(() => null)
  await cap(page, 'ACAL1666_1_secours_enregistre')
  await choisir(/pointe/i)
  await f('acal167-seuil_effacement_kw', '1.2')
  r.apresChangement = { secoursVisible: await page.getByTestId('acal788-secours').count(), pointeVisible: await page.getByTestId('acal792-pointe').count() }
  await clic(); r.corpsPointe = corps(); r.msgPointe = await page.getByTestId('acal167-message').innerText().catch(() => null)
  r.erreursApresPointe = await page.evaluate(() => [...document.querySelectorAll('[role=alert]')].map((e) => e.innerText).filter(Boolean))
  await cap(page, 'ACAL1666_2_pointe_enregistre')
  r.getApresPointe = await (await request.get(`http://127.0.0.1:8001/api/calepinage/calepinages/${cal.id}/entree-electrique/`)).text().catch((e) => 'err ' + e)
  await choisir(/secours/i)
  r.retourSecours = await page.evaluate(() => [...document.querySelectorAll('[data-testid=acal788-appareil] input')].map((i) => i.value))
  await cap(page, 'ACAL1666_3_retour_secours')
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  // ---------- 1667 / 1932 : hors réseau, veille 30, groupe démarre à 20
  const { ouvrirOnglet } = await import('./_t3lib')
  await ouvrirOnglet(page, 1440)
  await page.locator('#acal167-strategie').scrollIntoViewIfNeeded()
  const act = page.locator('#acal167-actif'); await act.scrollIntoViewIfNeeded()
  if ((await act.getAttribute('aria-checked')) !== 'true' && (await act.getAttribute('data-state')) !== 'checked') await act.click()
  await page.waitForTimeout(500)
  await f('acal167-jours', '2')
  await f('acal791-veille_pct', '30'); await f('acal791-entretien_pct', '20'); await f('acal791-arret_pct', '10')
  const g = page.locator('#acal803-actif'); await g.scrollIntoViewIfNeeded(); if (!(await g.isChecked())) await g.check()
  await page.waitForTimeout(400)
  await f('acal803-puissance_kw', '5'); await f('acal803-soc_demarrage_pct', '20'); await f('acal803-soc_arret_pct', '80')
  const hm = page.locator('#acal803-heures_max_par_jour'); if (await hm.count()) await hm.fill('8')
  await cap(page, 'ACAL1667_1_saisie')
  await clic()
  r.t1667 = { corps: corps(), message: await page.getByTestId('acal167-message').innerText().catch(() => null), avert: await page.getByTestId('acal167-avertissements').allInnerTexts().catch(() => []), alertes: await page.evaluate(() => [...document.querySelectorAll('[role=alert]')].map((e) => e.innerText).filter(Boolean)) }
  await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await cap(page, 'ACAL1667_2_apres_enregistrement')
  // contrôle : démarrage 40 >= veille 30 : rien
  await f('acal803-soc_demarrage_pct', '40'); await clic()
  r.t1667.controle40 = { message: await page.getByTestId('acal167-message').innerText().catch(() => null), avert: await page.getByTestId('acal167-avertissements').allInnerTexts().catch(() => []), alertes: await page.evaluate(() => [...document.querySelectorAll('[role=alert]')].map((e) => e.innerText).filter(Boolean)) }
  await cap(page, 'ACAL1667_3_controle_40')
  // remise à 20 puis relecture après rechargement
  await f('acal803-soc_demarrage_pct', '20'); await clic()
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  await ouvrirOnglet(page, 1440)
  r.t1667.apresReload = { avert: await page.getByTestId('acal167-avertissements').allInnerTexts().catch(() => []), demarrage: await page.locator('#acal803-soc_demarrage_pct').inputValue().catch(() => null), veille: await page.locator('#acal791-veille_pct').inputValue().catch(() => null) }
  await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await cap(page, 'ACAL1667_4_relu')
  // ---------- 1932 : lancer la simulation
  r.t1932 = {}
  const lancer = page.getByRole('button', { name: /Lancer la simulation|Calculer/ }).last()
  r.t1932.bouton = await lancer.innerText().catch(() => null)
  await lancer.scrollIntoViewIfNeeded(); await lancer.click(); await page.waitForTimeout(8000)
  r.t1932.apres = await page.getByTestId('calx14-panneau').innerText().then((t) => t.slice(-1500)).catch(() => null)
  r.t1932.phrase = await page.getByText(/ne démarre jamais|ne tournera jamais|sous la veille/i).allInnerTexts()
  r.t1932.simule = await page.getByTestId('calx14-batterie').count()
  await cap(page, 'ACAL1932_1_apres_lancer')
  r.t1668.apresSimu = { stock: await page.locator('#acal167-produit').count(), comparer: await page.getByTestId('calx271-comparer').count() }
  ecrire('ACAL1666', r)
})
