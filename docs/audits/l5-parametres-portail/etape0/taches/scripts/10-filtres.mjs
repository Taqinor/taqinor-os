import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const g = gestes(page, await s.context.newCDPSession(page))
await s.goto('/taches/recherche')
await page.getByText('Faites cette semaine', { exact: true }).tap(); await s.settle(900)
await s.shot('filtres', 'faites-semaine', true); s.log.faites = (await s.text()).slice(0, 700)
await page.getByText('Faites cette semaine', { exact: true }).tap(); await s.settle(500)
await page.getByText('Plus de filtres', { exact: true }).tap(); await s.settle(900)
await s.shot('filtres', 'plus-de-filtres'); s.log.plus = await g.sheet(); s.log.plusTxt = (await s.text()).slice(0, 1200); s.log.plusBtns = await g.btns()
await page.goto('http://127.0.0.1:5261/taches/aujourdhui'); await s.settle(700)
await page.getByRole('button', { name: "Plus d'actions" }).tap(); await page.waitForTimeout(700)
await s.shot('filtres', 'menu-actions'); s.log.actions = await page.evaluate(() => [...document.querySelectorAll('[role=menu] *[role=menuitem], [role=dialog] button, [role=dialog] a, [role=menu] a')].map((e) => e.innerText.trim()))
s.log.actionsTxt = (await s.text()).slice(-600)
fin(s, '10-filtres')
await s.browser.close()
