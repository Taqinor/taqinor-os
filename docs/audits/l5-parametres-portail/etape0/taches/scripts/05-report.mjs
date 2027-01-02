import { session } from './lib.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const cdp = await s.context.newCDPSession(page)
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b } }
const longPress = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await page.waitForTimeout(800); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
const swipe = async (x, y, dx) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 10, y }] }); await page.waitForTimeout(16) } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
const sheet = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=menu]')].map((d) => d.innerText).join('\n---\n'))
await s.goto('/taches/aujourdhui')
const row = page.getByText('essai-l5-etape0-echeance', { exact: true })
let c = await center(row)
await longPress(c.x, c.y); await page.waitForTimeout(700)
s.log.menu = await sheet(); await s.shot('report', 'menu')
await page.getByText('Choisir un jour').first().tap(); await page.waitForTimeout(800)
await s.shot('report', 'choisir-un-jour'); s.log.choisir = await sheet()
s.log.choisirBtns = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] input')].map((b) => (b.getAttribute('aria-label') || b.innerText || b.type).trim()))
const nxt = page.getByText(/semaine prochaine|lundi prochain|Semaine prochaine/i)
if (await nxt.count()) { await nxt.first().tap(); await s.settle(700); await s.shot('report', 'semaine-prochaine'); s.log.apresSemaine = (await s.text()).slice(0, 900) }
s.save('05-report')
const { console: co, net, api, steps, ...r } = s.log
console.log(JSON.stringify(r, null, 1)); console.log(api, net, co)
await s.browser.close()
