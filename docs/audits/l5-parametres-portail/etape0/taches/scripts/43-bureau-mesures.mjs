import { session } from './lib.mjs'
import { fin } from './common.mjs'
const vis = (l) => l.locator('visible=true')
for (const role of ['rev_responsable', 'rev_commercial', 'rev_technicien']) {
  const s = await session(role, 'desk'); const { page } = s
  await s.goto('/apps'); await s.shot('mes', 'apps')
  let t = Date.now()
  await vis(page.getByText('CRM', { exact: true })).first().click(); await s.settle(600); s.log.u1 = page.url(); await s.shot('mes', 'crm')
  const lien = vis(page.getByText('Mes activités', { exact: true }))
  s.log.lienVisible = await lien.count()
  if (s.log.lienVisible) { await lien.first().click(); await s.settle(600); s.log.clics = 2 }
  s.log.ms = Date.now() - t; s.log.u2 = page.url(); await s.shot('mes', 'activites')
  fin(s, '43-' + role.replace('rev_', '')); await s.browser.close()
}
const s = await session('rev_directeur', 'desk'); const { page } = s
const nom = 'essai-l5-etape0-bureau2'
await s.goto('/apps')
let t = Date.now()
await vis(page.getByText('Tâches', { exact: true })).first().click(); await s.settle(600); s.log.msArrivee = Date.now() - t; await s.shot('mes', 'aujourdhui')
await page.mouse.click(700, 850); t = Date.now()
await page.keyboard.press('n'); await page.waitForTimeout(400); await page.keyboard.type(nom); await page.keyboard.press('Enter'); await s.settle(600); s.log.msAjout = Date.now() - t
await page.keyboard.press('Escape'); await page.waitForTimeout(500); await s.shot('mes', 'ajoutee')
const chk = vis(page.getByRole('checkbox', { name: new RegExp(nom) }))
s.log.nbChk = await chk.count()
if (s.log.nbChk) {
  t = Date.now(); await chk.first().click(); await page.waitForTimeout(700); await s.shot('mes', 'cochee')
  const an = vis(page.getByRole('button', { name: 'Annuler' }))
  s.log.annulerVu = await an.count()
  if (s.log.annulerVu) { await an.first().click(); await s.settle(600); s.log.msCocheAnnule = Date.now() - t; await s.shot('mes', 'annulee') }
}
t = Date.now(); await vis(page.getByText(nom, { exact: true })).first().click(); await s.settle(600); await s.shot('mes', 'fiche')
const rep = vis(page.getByRole('button', { name: /^Reporter à/ }))
s.log.reporterLibelle = (await rep.count()) ? await rep.first().innerText() : null
if (s.log.reporterLibelle) { await rep.first().click(); await s.settle(600); s.log.msReport = Date.now() - t; await s.shot('mes', 'reportee'); s.log.apresReport = (await s.text()).slice(-700) }
// nettoyage par la recherche
await s.goto('/taches/recherche'); await page.getByPlaceholder('Chercher dans mes tâches').fill(nom); await s.settle(1500)
const l = vis(page.locator('main').getByText(nom, { exact: true }))
if (await l.count()) {
  await l.first().click(); await s.settle(900)
  const xs = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => ({ x: b.getBoundingClientRect().x, y: b.getBoundingClientRect().y })).filter((b) => b.x > 1300 && b.y > 60 && b.y < 160))
  const c = xs.sort((a, b) => b.x - a.x)[0]
  await page.mouse.click(c.x + 12, c.y + 12); await page.waitForTimeout(600)
  await vis(page.getByText(/^Supprimer/)).last().click(); await page.waitForTimeout(700)
  const conf = vis(page.getByRole('button', { name: /^Supprimer «/ })).last()
  if (await conf.count()) await conf.click()
  await s.settle(1200)
}
await s.goto('/taches/recherche'); await page.getByPlaceholder('Chercher dans mes tâches').fill('essai-l5'); await s.settle(1500); await s.shot('mes', 'reste'); s.log.reste = (await s.text()).slice(-300)
fin(s, '43-directeur'); await s.browser.close()
