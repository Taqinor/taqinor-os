import { journal, calme, cap, texte, ecrire, BASE } from './outils.mjs'
import { navigateurClient } from './client.mjs'
const j = journal(); const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
{
  const { browser, context, page } = await navigateurClient(j, true)
  await page.goto(BASE + '/portail/client'); await calme(page, 1500)
  const cdp = await context.newCDPSession(page)
  await cdp.send('Input.synthesizeScrollGesture', { x: 200, y: 700, xDistance: 0, yDistance: -400, gestureSourceType: 'touch' }); await page.waitForTimeout(900)
  log('temoinVertical', await page.evaluate(() => scrollY))
  await cap(page, 'tel-client-glisser-3-vertical')
  await browser.close()
}
{
  const { browser, page } = await navigateurClient(j, false)
  await page.goto(BASE + '/portail/client'); await calme(page, 1500)
  log('bureau', await page.evaluate(() => ['header','main'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { s, x: Math.round(r.x), w: Math.round(r.width) } })))
  await cap(page, 'bureau-client-accueil-1')
  await browser.close()
}
ecrire('10-controle.json', j)
