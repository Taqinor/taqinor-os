import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
const drag = async (b, x, y) => { await page.mouse.move(b.x + Math.min(20, b.width / 2), b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 50, b.y + b.height / 2 + 12, { steps: 6 }); await page.waitForTimeout(250); await page.mouse.move(x, y, { steps: 20 }); await page.waitForTimeout(250); await page.mouse.up(); await s.settle(1500) }
await s.goto('/taches/agenda'); await s.settle(1000)
const it = page.getByText('essai-l5-etape0-hier hier').locator('visible=true').first()
const h = page.getByText('19:00', { exact: true }).locator('visible=true').first()
s.log.a = [await it.count(), await h.count()]
const b = await it.boundingBox(); const hb = await h.boundingBox()
const t0 = Date.now(); await drag(b, 600, hb.y + 12); s.log.tDrag = Date.now() - t0
await s.shot('agd', 'jour-apres-glisse'); s.log.jour = (await s.text()).slice(0, 900)
// semaine : déplacer un bloc d'un jour à l'autre
await page.getByText('Semaine', { exact: true }).locator('visible=true').first().click(); await s.settle(1500)
const tuile = page.getByText(/essai-l5-etape0-/).locator('visible=true')
s.log.nTuiles = await tuile.count()
s.log.tuiles = await tuile.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), title: e.closest('[title]')?.title, label: e.closest('[aria-label]')?.getAttribute('aria-label') } }))
await s.shot('agd', 'semaine-avant')
if (s.log.nTuiles) { const bb = await tuile.first().boundingBox(); await tuile.first().hover(); await page.waitForTimeout(800); await s.shot('agd', 'semaine-survol'); await drag(bb, 740, bb.y + 220); await s.shot('agd', 'semaine-apres-glisse'); s.log.sem = (await s.text()).slice(0, 900) }
fin(s, '33-agd'); await s.browser.close()
