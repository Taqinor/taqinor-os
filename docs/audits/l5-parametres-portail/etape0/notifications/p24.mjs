// Téléphone : appui long sur une ligne (aperçu) puis tap ; coût d'ouverture
import { session, shot, dump, BELL, panneau } from './lib.mjs'
const out = {}
const s = await session('rev_commercial', true, 1500)
const { page, context } = s
await page.locator(BELL).first().tap(); await page.waitForTimeout(1200); await panneau(page)
const ligne = page.locator('[data-probe=panel] button.nb-item').first()
out.ligne = await ligne.innerText()
const b = await ligne.boundingBox()
const cdp = await context.newCDPSession(page)
const p = { x: b.x + 80, y: b.y + 14 }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await page.waitForTimeout(900)
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(1500)
await shot(page, 'tel-com-p24-appui-long'); out.url = page.url()
out.texte = (await page.evaluate(() => document.body.innerText)).slice(-500)
dump('p24', out); console.log(JSON.stringify(out, null, 1))
await s.close()
