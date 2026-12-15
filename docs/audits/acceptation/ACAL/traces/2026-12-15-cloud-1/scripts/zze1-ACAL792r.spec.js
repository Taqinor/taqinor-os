import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
import { ouvrirOnglet } from './_e3lib'
import { API_DJANGO } from './helpers'
const CALAPI = `${API_DJANGO}/calepinage/calepinages`
test('792r fenêtre 10-14 à 80 % enregistrée', async ({ page, context, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const o = {}
  const c = await creerCal(request, 'E1r792b', (ex) => { const d = rect({ W: 22, H: 30, n: 13, neededPanels: 13 })(ex); return d })
  o.cal = c.id
  const rp = await request.post(`${CALAPI}/${c.id}/entree-electrique/`, { data: { onduleur_produit: 28 } })
  o.hyb = rp.status()
  const posts = []
  page.on('request', (q) => { if (q.method() !== 'GET' && /entree-electrique/.test(q.url())) posts.push(q.postData()) })
  await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click()
  for (let i = 0; i < 18; i++) { await page.waitForTimeout(10000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours/.test(t) && i > 0) break }
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(3000)
  o.produitOpts = await page.locator('#acal167-produit option').allInnerTexts().catch(() => null)
  o.ids = await page.evaluate(() => [...document.querySelectorAll('[data-testid=acal167-declaration] [id]')].map(e => e.id))
  await cap(page, 'ACAL792-reprise-b-1-batterie')
  const sel = page.locator('#acal167-produit')
  if (await sel.count() && o.produitOpts.length > 1) { const vals = await sel.locator('option').evaluateAll(os => os.map(x => x.value)); const k = +(process.env.BAT || 1); await sel.selectOption(vals[k]); o.choisi = vals[k] }
  await page.locator('#acal167-strategie').selectOption('decalage'); await page.waitForTimeout(500)
  const aj = (id) => page.getByTestId(id)
  await aj('acal792-ajouter-charge').click(); await aj('acal792-ajouter-decharge').click().catch(() => { o.noDecharge = true })
  await page.locator('#acal792-charge-0-debut').fill('10'); await page.locator('#acal792-charge-0-fin').fill('14'); await page.locator('#acal792-charge-0-soc').fill('80')
  if (!o.noDecharge) { await page.locator('#acal792-decharge-0-debut').fill('18'); await page.locator('#acal792-decharge-0-fin').fill('22') }
  await page.getByTestId('acal792-fenetres').scrollIntoViewIfNeeded()
  await cap(page, 'ACAL792-reprise-b-2-saisie')
  await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded()
  await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3500)
  o.message = await page.getByTestId('acal167-message').allInnerTexts(); o.bandeau = await page.getByTestId('acal167-bandeau').allInnerTexts()
  o.alertes = await page.locator('[role=alert]').allInnerTexts()
  o.posts = posts.slice(-2)
  await cap(page, 'ACAL792-reprise-b-3-enregistre')
  // relecture serveur
  o.serveur = (await (await request.get(`${CALAPI}/${c.id}/entree-electrique/`)).json()).entree?.batterie
  // relancer la simulation
  const bt = page.getByRole('button', { name: /Enregistrer et relancer|Lancer la simulation|Relancer/ })
  o.boutons = await page.locator('button:visible').evaluateAll(b => b.map(x => x.innerText.trim()).filter(t => /relanc|lanc|simul/i.test(t)))
  if (await bt.count()) { await bt.first().scrollIntoViewIfNeeded(); await bt.first().click() }
  for (let i = 0; i < 18; i++) { await page.waitForTimeout(10000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours/.test(t) && i > 0) break }
  o.tout = await page.evaluate(() => document.body.innerText)
  await cap(page, 'ACAL792-reprise-b-4-apres-simulation')
  ecrire('ACAL792rb-mesures', o)
})
