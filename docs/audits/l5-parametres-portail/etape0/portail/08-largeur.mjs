import { journal, calme, cap, mesure, texte, ecrire, BASE } from './outils.mjs'
import { navigateurClient } from './client.mjs'
const j = journal(); const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const larg = (page) => page.evaluate(() => {
  const w = (s) => { const e = document.querySelector(s); return e ? { w: Math.round(e.getBoundingClientRect().width), x: Math.round(e.getBoundingClientRect().x), sw: e.scrollWidth, cw: e.clientWidth, ov: getComputedStyle(e).overflowX, cls: e.className.toString().slice(0, 120) } : null }
  return { innerWidth, vv: Math.round(visualViewport.width), echelle: visualViewport.scale, docSW: document.documentElement.scrollWidth, docCW: document.documentElement.clientWidth, header: w('header'), nav: w('nav'), main: w('main'), racine: w('#root > *'), meta: document.querySelector('meta[name=viewport]')?.content }
})
const { browser, context, page } = await navigateurClient(j, true)
const reqs = []; page.on('response', (r) => { if (r.url().includes('/api/')) reqs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(BASE, '')) })
await page.goto(BASE + '/portail/client'); await calme(page, 1500)
log('url', page.url().replace(BASE, ''))
log('largeurs', await larg(page))
await cap(page, 'tel-client-largeur-1')
log('api', reqs)
await context.storageState({ path: (await import('./client.mjs')).ETAT })
ecrire('08-largeur.json', j)
await browser.close()
