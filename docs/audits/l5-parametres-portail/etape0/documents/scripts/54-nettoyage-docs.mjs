import { session, go, ECRAN } from './outils.mjs'
const s = await session('dir', 'bur'); const { page, log, shot, context } = s
await go(page, '/ged', 2000)
await page.getByRole('button', { name: 'essai-l5-etape0-com', exact: true }).click(); await page.waitForTimeout(2000)
await shot('nettoyage-1-liste')
console.log(await page.locator('button:visible').evaluateAll((a) => a.map((b) => { const r = b.getBoundingClientRect(); return (b.getAttribute('aria-label') || b.title || b.innerText || '').trim().replace(/\n/g, ' ').slice(0, 30) + '@' + Math.round(r.x) + ',' + Math.round(r.y) }).join(' | ')))
await s.done('54-nettoyage-docs')
