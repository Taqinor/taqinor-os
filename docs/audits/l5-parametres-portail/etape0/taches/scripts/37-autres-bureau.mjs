import { session } from './lib.mjs'
import { fin } from './common.mjs'
for (const role of ['rev_responsable', 'rev_commercial', 'rev_technicien']) {
  const s = await session(role, 'desk'); const { page } = s
  const court = role.replace('rev_', '')
  await s.goto('/apps'); await s.settle(1200); await s.shot('burx', 'apps'); s.log.apps = (await s.text()).slice(0, 900)
  await s.goto('/taches'); await s.settle(1000); await s.shot('burx', 'taches'); s.log.taches = (await s.text()).slice(0, 300)
  const t0 = Date.now(); await s.goto('/activites'); await s.settle(1200); s.log.tAct = Date.now() - t0; await s.shot('burx', 'activites'); s.log.act = (await s.text()).slice(0, 1800)
  s.log.tables = await page.evaluate(() => [...document.querySelectorAll('table')].map((t) => ({ w: Math.round(t.getBoundingClientRect().width), pw: t.parentElement.clientWidth })))
  s.log.boutons = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^(Ouvrir|Reporter|Fait)$/.test(b.innerText.trim())).slice(0, 6).map((b) => ({ t: b.innerText, x: Math.round(b.getBoundingClientRect().right), vw: innerWidth })))
  await s.goto('/calendrier'); await s.settle(1200); await s.shot('burx', 'calendrier'); s.log.cal = (await s.text()).slice(0, 700)
  await s.goto('/apps'); await s.settle(600)
  fin(s, '37-' + court); await s.browser.close()
}
