import { session, go, ECRAN } from './outils.mjs'
const role = process.argv[2]
const s = await session(role, 'bur'); const { page, log, shot, context } = s
await go(page, '/chantiers?id=73', 2500)
await page.getByRole('button', { name: /^photos/i }).first().click(); await page.waitForTimeout(2000)
const img = page.locator('img[alt*="essai-l5"]').last(); await img.scrollIntoViewIfNeeded(); await img.hover(); await page.waitForTimeout(800)
await shot('chantier-12-survol')
console.log(role, JSON.stringify(await img.evaluate((i) => { let e = i; for (let k = 0; k < 3; k++) e = e.parentElement; return [...e.querySelectorAll('button,a,select')].map((b) => b.tagName + ':' + (b.getAttribute('aria-label') || b.title || b.innerText || '').trim().slice(0, 40)) })))
await s.done('50-chantier-supprimer-' + role)
