import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const role = process.argv[2], vue = process.argv[3] || 'tel'
const s = await session(role, vue)
const { page } = s
await s.goto('/apps'); await s.shot('alt', 'apps'); s.log.apps = (await s.text()).slice(0, 900)
const t0 = Date.now()
await s.goto('/activites'); await s.shot('alt', 'activites', true); s.log.activites = { url: page.url(), t: (await s.text()).slice(-1500) }
await s.goto('/calendrier'); await s.shot('alt', 'calendrier'); s.log.cal = (await s.text()).slice(-900)
s.log.liens = await page.evaluate(() => [...document.querySelectorAll('nav a[href], aside a[href]')].map((a) => a.getAttribute('href') + ' ' + a.innerText.trim()).filter((x) => /activ|calendr|tach|agenda/i.test(x)))
fin(s, '20-alt-' + role + '-' + vue)
await s.browser.close()
