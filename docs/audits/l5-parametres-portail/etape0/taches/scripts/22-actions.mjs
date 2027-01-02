import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const role = process.argv[2], vue = process.argv[3] || 'tel'
const s = await session(role, vue)
const { page } = s
const tap = async (l) => (vue === 'tel' ? l.tap() : l.click())
const nom = 'essai-l5-etape0-afaire-' + role.replace('rev_', '')
await s.goto('/activites')
const ligne = () => page.locator('tr', { hasText: nom }).filter({ has: page.locator('button') }).first()
s.log.lignes = await page.locator('tr', { hasText: nom }).count()
if (await ligne().count()) {
  await ligne().scrollIntoViewIfNeeded(); await page.waitForTimeout(400)
  await s.shot('act', 'ligne')
  s.log.boutons = await ligne().locator('button').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return { n: b.innerText || b.getAttribute('aria-label'), x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height) } }))
  const rep = ligne().getByRole('button', { name: /Reporter/ }).first()
  let t = Date.now()
  await tap(rep); await page.waitForTimeout(900); await s.shot('act', 'reporter-ouvert'); s.log.reporter = (await s.text()).slice(-900)
  const demain = page.getByRole('button', { name: /Demain|\+ ?1|1 jour/i }).first()
  s.log.demain = await demain.count()
  if (await demain.count()) { await tap(demain); await s.settle(1000); await s.shot('act', 'reporte'); s.log.apresReport = (await s.text()).slice(-900) }
  else { await page.keyboard.press('Escape') }
  s.log.msReport = Date.now() - t
  await s.goto('/activites')
  if (await ligne().count()) {
    await ligne().scrollIntoViewIfNeeded()
    t = Date.now()
    await tap(ligne().getByRole('button', { name: /Fait/ }).first()); await page.waitForTimeout(900); await s.shot('act', 'fait'); s.log.fait = (await s.text()).slice(-900)
    s.log.annuler = await page.getByRole('button', { name: /Annuler/ }).locator('visible=true').count()
    await s.settle(1000); await s.shot('act', 'apres-fait'); s.log.apresFait = (await s.text()).slice(-900); s.log.msFait = Date.now() - t
  }
}
fin(s, '22-actions-' + role + '-' + vue)
await s.browser.close()
