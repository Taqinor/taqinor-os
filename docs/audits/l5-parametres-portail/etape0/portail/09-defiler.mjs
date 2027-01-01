import { journal, calme, cap, texte, ecrire, BASE } from './outils.mjs'
import { navigateurClient } from './client.mjs'
const j = journal(); const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const { browser, context, page } = await navigateurClient(j, true)
await page.goto(BASE + '/portail/client'); await calme(page, 1500)
log('styles', await page.evaluate(() => ['html','body','#root','#root > *','header','main'].map((s) => { const e = document.querySelector(s); const c = getComputedStyle(e); return { s, w: Math.round(e.getBoundingClientRect().width), sw: e.scrollWidth, ovx: c.overflowX, display: c.display } })))
log('chaine', await page.evaluate(() => { let e = document.querySelector('main'); const r = []; while (e) { const c = getComputedStyle(e); r.push(e.tagName + '.' + String(e.className).slice(0, 60) + ' w=' + Math.round(e.getBoundingClientRect().width) + ' ' + c.display + ' ovx=' + c.overflowX + ' ovy=' + c.overflowY); e = e.parentElement } return r }))
const cdp = await context.newCDPSession(page)
await cdp.send('Input.synthesizeScrollGesture', { x: 300, y: 600, xDistance: -600, yDistance: 0, gestureSourceType: 'touch' }); await page.waitForTimeout(900)
log('apresGlisser', await page.evaluate(() => ({ scrollX, bodySL: document.body.scrollLeft, docSL: document.documentElement.scrollLeft, mainX: Math.round(document.querySelector('main').getBoundingClientRect().x), vvx: visualViewport.offsetLeft })))
await cap(page, 'tel-client-glisser-1')
// le menu d'onglets, lui, se fait-il glisser au doigt ?
await page.reload(); await calme(page, 1200)
await cdp.send('Input.synthesizeScrollGesture', { x: 350, y: 84, xDistance: -900, yDistance: 0, gestureSourceType: 'touch' }); await page.waitForTimeout(900)
log('apresGlisserMenu', await page.evaluate(() => ({ scrollX, navSL: document.querySelector('nav').scrollLeft, docSL: document.documentElement.scrollLeft, bodySL: document.body.scrollLeft, mainX: Math.round(document.querySelector('main').getBoundingClientRect().x) })))
await cap(page, 'tel-client-glisser-2')
ecrire('09-defiler.json', j); await browser.close()
