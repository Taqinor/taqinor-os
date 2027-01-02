// Pourquoi la pastille reste à 1 : ce que comptent les deux sources, et après rechargement
import { session, shot, dump, get, BELL, panneau } from './lib.mjs'
const out = {}
const s = await session('rev_commercial', false, 5000)
const { page } = s
out.badge = await page.locator(BELL).first().getAttribute('aria-label')
out.uc = (await get(page, '/notifications/notifications/unread-count/')).body
const rep = (await get(page, '/reporting/notifications/')).body
out.reporting = rep
out.attention = (await get(page, '/notifications/attention-summary/')).body
await page.locator(BELL).first().click(); await page.waitForTimeout(1500)
await shot(page, 'bur-com-p12-apres-rechargement')
out.text = (await panneau(page))?.text
dump('p12', out); console.log(JSON.stringify(out, null, 1).slice(0, 3500))
await s.close()
