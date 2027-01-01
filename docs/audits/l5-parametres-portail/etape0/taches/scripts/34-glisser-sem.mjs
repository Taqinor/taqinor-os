import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
await s.goto('/taches/agenda?vue=semaine'); await s.settle(1500)
const t = page.getByText('essai-l5-etape0-date').locator('visible=true').first()
s.log.n = await t.count()
const h = page.getByText('14:00', { exact: true }).locator('visible=true').first()
await h.scrollIntoViewIfNeeded(); await page.waitForTimeout(600)
const b = await t.boundingBox(); const hb = await h.boundingBox(); s.log.b = b; s.log.hb = hb
await s.shot('agw', 'avant')
await page.mouse.move(b.x + 20, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x - 30, b.y + 30, { steps: 6 }); await page.waitForTimeout(300); await page.mouse.move(740, hb.y + 14, { steps: 25 }); await page.waitForTimeout(400); await s.shot('agw', 'pendant'); await page.mouse.up(); await s.settle(1500)
await s.shot('agw', 'apres')
const ann = page.getByRole('button', { name: 'Annuler', exact: true }).locator('visible=true').last()
s.log.annuler = await ann.count()
if (await ann.count()) { await ann.click(); await s.settle(1200); await s.shot('agw', 'annule') }
fin(s, '34-agw'); await s.browser.close()
