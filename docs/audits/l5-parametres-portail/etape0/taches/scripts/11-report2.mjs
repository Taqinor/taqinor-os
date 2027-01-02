import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const cdp = await s.context.newCDPSession(page)
const g = gestes(page, cdp)
await s.goto('/taches/aujourdhui')
const row = page.getByText('essai-l5-etape0-retard', { exact: true })
await g.longPress(row); s.log.menu = await g.sheet(); await s.shot('report2', 'menu-appui-long')
await page.keyboard.press('Escape'); await page.waitForTimeout(600)
await row.tap(); await s.settle(900); await s.shot('report2', 'fiche-avant'); s.log.avant = (await g.sheet()).replace(/\n+/g,' | ')
const b = page.getByRole('button', { name: /^Reporter à/ })
s.log.bouton1 = await b.first().innerText()
await b.first().tap(); await s.settle(900); await s.shot('report2', 'fiche-apres-1'); s.log.apres1 = (await s.text()).slice(-700)
s.log.bouton2 = await b.first().innerText().catch(() => null)
const ann = page.getByRole('button', { name: 'Annuler' })
s.log.annulerVisible = await ann.count()
if (await ann.count()) { await ann.first().tap(); await s.settle(1200); await s.shot('report2', 'apres-annuler'); s.log.apresAnnuler = (await s.text()).slice(-600) }
fin(s, '11-report2')
await s.browser.close()
