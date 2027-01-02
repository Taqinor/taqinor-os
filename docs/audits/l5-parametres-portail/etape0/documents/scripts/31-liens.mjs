import { session, go, texte, measure } from './outils.mjs'
const s = await session('dir'); const { page, log, shot } = s
await go(page, '/ged/tags')
await shot('lien-1-tags')
console.log((await texte(page, 1500, 'main')).replace(/\n/g,' / '))
await page.getByRole('tab', { name: /liens/i }).first().click(); await page.waitForTimeout(1200)
await shot('lien-2-onglet')
console.log((await texte(page, 1500, 'main')).replace(/\n/g,' / '))
await page.getByRole('button', { name: /nouveau lien|lier|ajouter/i }).first().click(); await page.waitForTimeout(1200)
await shot('lien-3-dialogue')
console.log((await texte(page, 1500, '[role=dialog]')).replace(/\n/g,' / '))
console.log(await page.locator('[role=dialog] input, [role=dialog] select').evaluateAll((a) => a.map((i) => ({ tag: i.tagName, type: i.type, name: i.name, ph: i.placeholder, opts: i.tagName === 'SELECT' ? [...i.options].map((o) => o.text).join(';') : undefined }))))
console.log(log.net, log.console)
await s.done('31-liens')
