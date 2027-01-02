import { session } from './lib.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const cdp = await s.context.newCDPSession(page)
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b } }
const longPress = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await page.waitForTimeout(800); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
const swipe = async (x, y, dx) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 10, y }] }); await page.waitForTimeout(16) } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
const sheet = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=menu]')].map((d) => d.innerText).join('\n---\n'))
await s.goto('/taches/aujourdhui')
await s.shot('geste', 'aujourdhui-3')
const row = page.getByText('essai-l5-etape0-titre', { exact: true })
const chk = page.getByRole('checkbox', { name: /essai-l5-etape0-titre/ })
s.log.nbCheckbox = await chk.count()
const round = s.log.nbCheckbox ? chk.first() : page.getByRole('button', { name: /(Cocher|Terminer|Fait).*essai-l5-etape0-titre/ }).first()
s.log.rond = await round.boundingBox()
let t = Date.now()
await round.tap(); await page.waitForTimeout(900)
await s.shot('geste', 'coche')
s.log.apresCoche = (await s.text()).slice(0, 700)
await page.getByRole('button', { name: 'Annuler' }).first().tap(); await s.settle(700)
s.log.annulerMs = Date.now() - t
await s.shot('geste', 'annule')
s.log.apresAnnuler = (await s.text()).slice(0, 700)
// appui long
let c = await center(row)
await longPress(c.x, c.y); await page.waitForTimeout(700)
await s.shot('geste', 'appui-long'); s.log.menuLong = await sheet()
await page.keyboard.press('Escape'); await page.waitForTimeout(600)
// balayage gauche
c = await center(row)
await swipe(c.x + 60, c.y, -170); await page.waitForTimeout(900)
await s.shot('geste', 'balayage-gauche'); s.log.balayage = await sheet(); s.log.apresBalayage = (await s.text()).slice(0, 900)
s.save('04-geste')
const { console: co, net, api, steps, ...r } = s.log
console.log(JSON.stringify(r, null, 1)); console.log(api, net, co)
await s.browser.close()
