import { session, go, texte, measure, settle } from './outils.mjs'
const R = ['ged','ged/numeriser','ged/checklist','ged/approbation','ged/retention','ged/tags','ged/corbeille','ged/coffres','ged/regles-dossier','ged/regles-acl','ged/routages','ged/planifications']
for (const [role, view] of [['dir','bur'],['resp','bur'],['com','bur'],['tech','bur'],['com','tel'],['tech','tel']]) {
  const s = await session(role, view); const { page, log, shot } = s
  log.m.landing = page.url()
  await shot('menu-00-arrivee')
  log.m.loadGed = await go(page, '/ged')
  await shot('menu-01-ged')
  log.m.ged = await measure(page)
  log.m.gedText = await texte(page)
  // menu
  if (view === 'tel') {
    const b = page.getByRole('button', { name: /menu|navigation|plus/i }).first()
    if (await b.count()) { await b.click().catch(()=>{}); await page.waitForTimeout(600); await shot('menu-02-tiroir') }
  }
  log.m.nav = await page.evaluate(() => [...document.querySelectorAll('aside a, nav a, [role=dialog] a')].map((a) => a.innerText.trim().replace(/\n/g,' ') + ' -> ' + a.getAttribute('href')))
  log.m.navText = await page.evaluate(() => [...document.querySelectorAll('aside, nav')].map(e => e.innerText).join('\n---\n').slice(0,2500))
  log.m.routes = {}
  if (view === 'bur') for (const r of R.slice(1)) {
    const ms = await go(page, '/' + r)
    const t = await texte(page, 700, 'main').catch(async () => await texte(page, 700))
    log.m.routes[r] = { ms, url: page.url().split('5261')[1], t }
    await shot('route-' + r.replace('ged/',''))
  }
  await s.done(`10-menus-${view}-${role}`)
  console.log(role, view, 'ok', log.m.landing, log.m.loadGed, log.net.length, log.console.length)
}
