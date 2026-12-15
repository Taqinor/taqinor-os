import { test } from '@playwright/test'
import { amorcer, cap, ecrire, CAL } from './_e2lib'
import { API_DJANGO, lireJson } from '../helpers'
test('2047', async ({ page, request }) => {
  test.setTimeout(300_000)
  const R = { posts: [], gets: [], erreurs: [] }
  const cl = await request.post(`${API_DJANGO}/crm/clients/`, { data: { nom: 'PVcli' + Date.now().toString(36), prenom: 'Demo', email: 'pvcli' + Date.now() + '@example.test', telephone: '0612' + String(Date.now()).slice(-6), type_client: 'particulier' } })
  R.clientStatus = cl.status(); const client = await cl.json(); if (!client.id) { ecrire('ACAL2047r_dbg', client); throw new Error('client ' + JSON.stringify(client).slice(0,300)) } R.client = { id: client.id, nom: client.nom }
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  page.on('console', (m) => { if (m.type() === 'error') R.erreurs.push(m.text().slice(0, 160)) })
  let n = 0, g = 0
  await page.route(/\/calepinage\/calepinages\/depuis-modele\//, async (route) => {
    n++; const h = route.request().headers()
    const e = { n, cle: h['idempotency-key'] || null }; R.posts.push(e)
    if (n === 1) { try { const r = await route.fetch(); e.serveur = r.status() } catch (x) { e.serveur = 'err ' + x.message } await new Promise((r) => setTimeout(r, 1500)); await route.abort('failed') }
    else { const r = await route.fetch(); e.serveur = r.status(); e.corps = (await r.text()).slice(0, 200); await route.fulfill({ response: r }) }
  })
  // le repli de l'écran (liste avec depuis=) est coupé : l'écran ne peut pas retrouver le calepinage
  await page.route(/\/calepinage\/calepinages\/\?[^ ]*depuis=/, async (route) => { g++; R.gets.push(route.request().url().slice(-120)); await route.abort('failed') })
  await page.goto('/calepinage/nouveau'); await page.waitForTimeout(2500)
  await page.getByRole('tab', { name: 'Client' }).click(); await page.waitForTimeout(500)
  const nom = 'PV-2047 ' + Date.now().toString(36); R.nom = nom
  await page.getByPlaceholder('Toiture — bâtiment principal').fill(nom)
  await page.getByLabel('Client rattaché au calepinage').click(); await page.keyboard.type(R.client.nom.slice(0, 8)); await page.waitForTimeout(2500)
  await cap(page, 'ACAL2047r_1_choix_client')
  await page.getByText(R.client.nom, { exact: false }).last().click(); await page.waitForTimeout(800)
  await cap(page, 'ACAL2047r_2_client_choisi')
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await page.waitForTimeout(7000)
  await cap(page, 'ACAL2047r_3_apres_premier_envoi')
  R.url1 = page.url(); R.alertes = await page.locator('[role=alert],[role=status]').allInnerTexts()
  R.boutons1 = await page.evaluate(() => [...document.querySelectorAll('button')].map(b => b.innerText.trim()).filter(Boolean).slice(0, 20))
  const b = page.getByRole('button', { name: /Créer le calepinage|Réessayer/ })
  R.boutonRenvoi = await b.count()
  if (R.boutonRenvoi) { await b.first().click(); await page.waitForTimeout(8000); await cap(page, 'ACAL2047r_4_apres_second_envoi') }
  R.url2 = page.url(); R.alertes2 = await page.locator('[role=alert],[role=status]').allInnerTexts()
  // comptage : liste des calepinages du client
  const l = await request.get(`${CAL}/calepinages/?client=${client.id}`); const lj = await l.json()
  R.liste = (lj.results || lj).map(x => ({ id: x.id, ref: x.reference, titre: x.titre }))
  R.nbListe = R.liste.length
  ecrire('ACAL2047r', R)
})
