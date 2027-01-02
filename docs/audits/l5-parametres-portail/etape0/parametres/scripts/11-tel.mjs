// Téléphone 390x844 : accès, Paramètres, onglets, recherche, utilisateurs, notifications.
import { session, mesurer } from './lib.mjs'
const role = process.argv[2]
const s = await session(role, 'tel'); const p = s.page; const R = s.log.mesures
const attendre = async (ms = 900) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const etape = async (nom, f) => { try { await f() } catch (e) { s.log.notes.push({ echec: nom, e: e.message.slice(0, 300) }) } }
const etat = () => p.evaluate(() => ({ url: location.pathname + location.search, largeurDoc: document.documentElement.scrollWidth, texte: (document.querySelector('main') || document.body).innerText.replace(/\n+/g, ' | ').slice(0, 300) }))
const debordants = () => p.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 2 && (e.innerText || '').trim() && !e.children.length }).map((e) => e.innerText.trim().slice(0, 40)).slice(0, 15))

await etape('menu', async () => {
  await s.aller('/apps', 1000); await s.cap('menu')
  await p.locator('header').getByText(/^R$/).last().click().catch(async () => p.locator('header button').last().click()); await p.waitForTimeout(800); await s.cap('menu')
  R.menu = await p.locator('[role=menu] [role=menuitem]').allInnerTexts(); await p.keyboard.press('Escape')
})
await etape('param', async () => {
  R.param = { ms: await s.aller('/parametres', 1500), ...(await etat()) }; await s.cap('param')
  if (R.param.url !== '/parametres') return
  R.param.mesure = await mesurer(p)
  R.param.positions = await p.evaluate(() => { const y = (e) => e ? Math.round(e.getBoundingClientRect().top) : null; return { premierTitreSection: y(document.querySelector('main h3, main input[placeholder^="Ex"]')), recherche: y(document.querySelector('input[placeholder^="Rechercher un réglage"]')), instructions: y(document.querySelector('textarea[placeholder^="Ex : Acompte"]')) } })
  R.tap = {}
  for (const n of ['Leads', 'Référentiels', 'Sécurité du compte']) {
    await s.aller('/parametres', 1200)
    const b = p.getByRole('button', { name: n, exact: true }).first()
    await b.scrollIntoViewIfNeeded(); await b.click(); await attendre(); await s.cap('tap')
    const t = p.getByText(/bouton « Enregistrer » en bas|ses propres boutons d.enregistrement/).first()
    R.tap[n] = { consigneY: await t.evaluate((e) => Math.round(e.getBoundingClientRect().top)).catch(() => null), deb: await debordants(), ...(await etat()) }
  }
  await s.aller('/parametres?onglet=referentiels', 1800); const c = p.getByText('Cadences de relance').first(); await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await s.cap('cadence')
  R.cadence = { deb: await debordants(), champs: await p.locator('main input:visible').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 2).map((e) => [e.value, e.clientWidth]).slice(0, 12)) }
  await s.aller('/parametres', 1200); const rech = p.getByPlaceholder(/Rechercher un réglage/); await rech.fill('TVA'); await p.waitForTimeout(700); await s.cap('cherche')
})
await etape('users', async () => {
  await s.aller('/admin/users', 2000); R.users = await etat(); await s.cap('users')
  const b = p.getByRole('button', { name: /Nouvel utilisateur/ }); if (await b.count()) { await b.click(); await p.waitForTimeout(800); await s.cap('nouvel'); R.users.deb = await debordants() }
})
await etape('notif', async () => {
  await s.aller('/parametres/notifications', 2000); await s.cap('notif'); R.notif = await etat(); R.notif.deb = await debordants()
  R.notif.entetes = await p.evaluate(() => [...document.querySelectorAll('main th, main [role=columnheader]')].map((e) => [e.innerText.replace(/\n/g, ' '), Math.round(e.getBoundingClientRect().left), Math.round(e.getBoundingClientRect().right)]))
})
await s.fin('11-tel-' + role); console.log('ok', role)
