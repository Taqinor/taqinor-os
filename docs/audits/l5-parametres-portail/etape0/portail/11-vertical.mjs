import { journal, calme, cap, ecrire, BASE } from './outils.mjs'
import { navigateurClient } from './client.mjs'
const j = journal(); const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const { browser, context, page } = await navigateurClient(j, true)
await page.goto(BASE + '/portail/client'); await calme(page, 1500)
log('hauteurs', await page.evaluate(() => ({ inner: innerHeight, doc: document.documentElement.scrollHeight, body: document.body.scrollHeight, root: document.querySelector('#root').scrollHeight, ovY: [getComputedStyle(document.documentElement).overflowY, getComputedStyle(document.body).overflowY, getComputedStyle(document.querySelector('#root')).overflowY], hBody: getComputedStyle(document.body).height, hRoot: getComputedStyle(document.querySelector('#root')).height })))
const cdp = await context.newCDPSession(page)
const glisser = async (x0, y0, dx, dy) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] })
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dx * i / 12, y: y0 + dy * i / 12 }] }); await page.waitForTimeout(16) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(900)
}
await glisser(200, 700, 0, -400)
log('doigtVertical', await page.evaluate(() => [scrollY, document.body.scrollTop, document.querySelector('#root').scrollTop]))
await cap(page, 'tel-client-glisser-4-vertical')
await page.evaluate(() => scrollTo(0, 0))
await glisser(360, 400, -320, 0)
log('doigtHorizontal', await page.evaluate(() => [scrollX, document.body.scrollLeft, Math.round(document.querySelector('main').getBoundingClientRect().x)]))
await glisser(360, 84, -320, 0)
log('doigtHorizontalMenu', await page.evaluate(() => [scrollX, document.querySelector('nav').scrollLeft, Math.round(document.querySelector('main').getBoundingClientRect().x)]))
await cap(page, 'tel-client-glisser-5-horizontal')
log('boutonsHorsEcran', await page.evaluate(() => [...document.querySelectorAll('header button, header a, nav a, main button, main a, main input')].map((e) => ({ t: (e.textContent.trim() || e.placeholder || '').slice(0, 30), x: Math.round(e.getBoundingClientRect().x) })).filter((o) => o.x >= 390)))
ecrire('11-vertical.json', j); await browser.close()
