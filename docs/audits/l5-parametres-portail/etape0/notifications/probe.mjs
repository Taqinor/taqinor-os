import { session, shot, dump } from './lib.mjs'
const s = await session('rev_commercial')
const { page } = s
await shot(page, 'bureau-commercial-arrivee-1')
const btns = await page.$$eval('button,[role=button]', (els) => els.map((e) => ({ a: e.getAttribute('aria-label'), t: e.innerText.slice(0, 40), c: String(e.className).slice(0, 60) })).filter((x) => /notif|cloche|bell/i.test((x.a || '') + x.t + x.c)))
const bell = page.locator('[aria-label*="otification" i]').first()
await bell.click()
await page.waitForTimeout(2000)
await shot(page, 'bureau-commercial-cloche-1')
const panel = await page.evaluate(() => {
  const el = [...document.querySelectorAll('[role=dialog],[class*=notif i],[class*=bell i],[data-radix-popper-content-wrapper]')]
  return el.slice(0, 12).map((e) => ({ tag: e.tagName, role: e.getAttribute('role'), c: String(e.className).slice(0, 80), n: e.children.length, html: e.outerHTML.slice(0, 300) }))
})
dump('probe', { url: page.url(), btns, panel, log: s.log, ls: await page.evaluate(() => Object.keys(localStorage)) })
await s.browser.close()
