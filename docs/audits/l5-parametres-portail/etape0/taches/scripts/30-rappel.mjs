import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel'); const { page } = s
await s.goto('/taches/aujourdhui')
await page.getByText('essai-l5-etape0-horsligne', { exact: true }).locator('visible=true').first().tap(); await s.settle(900)
await page.getByRole('button', { name: /^Plus/ }).locator('visible=true').last().tap(); await page.waitForTimeout(700); await s.shot('rappel', 'plus')
const dlg = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].map((d) => d.innerText).join('\n--\n'))
s.log.plus = await dlg()
const r = page.getByText(/^Rappel/).locator('visible=true').first()
s.log.nR = await r.count()
const b = page.getByRole('button', { name: 'Poser le rappel' }).locator('visible=true').first()
await b.scrollIntoViewIfNeeded(); await b.tap(); await page.waitForTimeout(700); await s.shot('rappel', 'pose-700ms'); s.log.a = await dlg(); s.log.toasts = await page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert],[data-sonner-toast],[class*=toast]')].map((e) => e.innerText).filter(Boolean)); await s.settle(1500); await s.shot('rappel', 'pose-apres'); s.log.b = await dlg()
fin(s, '30-rappel'); await s.browser.close()
