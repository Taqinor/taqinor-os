import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
await s.goto('/taches/agenda'); await s.settle(1500)
const t = () => page.getByText(/essai-l5-etape0-hier hier/).locator('visible=true').first()
const b = await t().boundingBox(); const h = await page.getByText('15:00', { exact: true }).locator('visible=true').first().boundingBox()
s.log.b = b; s.log.h = h
await page.mouse.move(b.x + 40, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(400); await page.mouse.move(b.x + 40, b.y - 10, { steps: 5 }); await page.mouse.move(b.x + 40, h.y + 12, { steps: 25 }); await page.waitForTimeout(400); await s.shot('agy', 'jour-pendant'); await page.mouse.up(); await s.settle(1500); await s.shot('agy', 'jour-apres')
s.log.apres = await t().boundingBox()
await page.getByText('Semaine', { exact: true }).locator('visible=true').first().click(); await s.settle(1500)
await t().click(); await s.settle(1200); await s.shot('agy', 'sem-clic'); s.log.panneau = (await s.text()).slice(-700)
await page.keyboard.press('Escape'); await page.waitForTimeout(500)
await page.keyboard.press('?'); await page.waitForTimeout(800); await s.shot('agy', 'touches'); s.log.touches = (await s.text()).slice(-900)
fin(s, '36-agy'); await s.browser.close()
