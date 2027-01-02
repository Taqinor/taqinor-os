import { session } from './lib.mjs'
const ROUTES = ['/taches','/taches/aujourdhui','/taches/a-trier','/taches/projets','/taches/projets/1','/taches/projets/archive','/taches/projets/modeles','/taches/agenda','/taches/revue','/taches/rythme','/taches/recherche','/taches/supprimees','/taches/reglages']
const out = {}
for (const role of ['rev_commercial','rev_technicien','rev_responsable','rev_directeur']) {
  const s = await session(role, 'tel')
  await s.settle(1500)
  const r = { landing: s.page.url(), landingText: (await s.text()).slice(0, 900), routes: {} }
  await s.shot('recon', 'arrivee')
  for (const p of ROUTES) {
    const ms = await s.goto(p)
    r.routes[p] = { ms, url: s.page.url().replace('http://127.0.0.1:5261', ''), text: (await s.text()).slice(0, 500) }
    await s.shot('recon', p)
  }
  r.net = s.log.net; r.console = s.log.console.slice(0, 20)
  out[role] = r
  s.log.out = r
  s.save('01-recon-' + role)
  await s.browser.close()
}
for (const [k, r] of Object.entries(out)) {
  console.log('=== ', k, r.landing); console.log(r.landingText.slice(0, 600))
  for (const [p, v] of Object.entries(r.routes)) console.log(p, '->', v.url, v.ms, 'ms ::', v.text.slice(0, 200))
  console.log('NET', [...new Set(r.net)].slice(0, 20))
  console.log('CONSOLE', [...new Set(r.console)].slice(0, 8))
}
