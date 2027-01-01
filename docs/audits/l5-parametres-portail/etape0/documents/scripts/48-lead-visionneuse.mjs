import { session, go } from './outils.mjs'
const view = process.argv[2], role = 'com'
const s = await session(role, view); const { page, log, shot } = s
await go(page, '/crm/leads?lead=2402', 3000)
const tab = page.getByRole('tab', { name: /pièces/i }).first()
if (await tab.count()) await tab.click(); else await page.getByRole('button', { name: /^pièces/i }).first().click()
await page.waitForTimeout(2000)
const opener = page.getByText(/^essai-l5-etape0-image|^essai-l5-etap/).last()
const img = page.locator('[role=dialog] img').last()
console.log('img', await img.count(), 'txt', await opener.count())
const target = await img.count() ? img : opener
await target.scrollIntoViewIfNeeded(); await shot('lead-8-avant-clic')
const t = Date.now(); const [pop] = await Promise.all([page.context().waitForEvent('page', { timeout: 4000 }).catch(() => null), target.click()])
await page.waitForTimeout(3000)
console.log('popup', pop ? pop.url().slice(0, 100) : null, await page.evaluate(() => [...document.querySelectorAll('body img')].map((i) => { const r = i.getBoundingClientRect(); return Math.round(r.y) + ':' + Math.round(r.width) }).join(' ')))
await shot('lead-9-visionneuse')
console.log(await page.evaluate(() => JSON.stringify([...document.querySelectorAll('[role=dialog]')].map((d) => { const r = d.getBoundingClientRect(); return { t: d.innerText.slice(0, 50).replace(/\n/g, ' '), y: Math.round(r.y), h: Math.round(r.height) } }))))
console.log(log.net)
await s.done('48-lead-visionneuse-' + view)
