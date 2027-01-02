import { session, shot, dump, get, BELL, panneau } from './lib.mjs'
const s = await session('rev_commercial')
const { page } = s
await page.locator(BELL).first().click(); await page.waitForTimeout(1200)
await panneau(page)
const h = await page.evaluate(() => [...document.querySelector('[data-probe=panel]').querySelectorAll('button,a,[role=button]')].map((e) => [e.tagName, e.getAttribute('role'), e.getAttribute('aria-label'), e.getAttribute('title'), String(e.className).slice(0, 40), e.innerText.slice(0, 50).replace(/\n/g, ' / ')]))
console.log(h.map((x) => JSON.stringify(x)).join('\n'))
await s.close()
