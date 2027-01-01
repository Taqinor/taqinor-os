import { session, go, texte, ECRAN, chromium, vp, ROOT } from './outils.mjs'
const s = await session('dir'); const { page, log, shot, context } = s
await go(page, '/ged/retention')
await page.getByRole('tab', { name: /partage/i }).first().click(); await page.waitForTimeout(800)
const url = (await (await context.request.get(ECRAN + '/api/django/ged/partages/')).json()).results[0].public_url
const row = page.locator('main tbody tr').first(); await row.hover()
await row.getByRole('button', { name: /^révoquer$/i }).click(); await page.waitForTimeout(900)
await shot('partage-6-revocation-confirmation')
console.log('apres clic', (await page.locator('body').innerText()).includes('Révoquer ce'), await page.getByRole('dialog').count() + await page.getByRole('alertdialog').count())
const dlg = page.getByRole('alertdialog').or(page.getByRole('dialog'))
if (await dlg.count()) { console.log((await dlg.first().innerText()).replace(/\n/g, ' / ')); await dlg.first().getByRole('button', { name: /révoquer|confirmer/i }).click(); await page.waitForTimeout(1500) }
await shot('partage-7-revoque')
console.log((await texte(page, 900, 'main')).replace(/\n/g,' / '))
const row2 = page.locator('main tbody tr').first(); await row2.hover(); console.log('boutons ligne', await row2.getByRole('button').evaluateAll((a) => a.map((b) => b.getAttribute('aria-label') || b.innerText)))
console.log(log.net)
await s.done('37-revoquer')
const b = await chromium.launch(); const c = await b.newContext({ viewport: vp('tel'), isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const p = await c.newPage()
await p.goto(ECRAN + url); await p.waitForTimeout(3000); await p.screenshot({ path: `${ROOT}/captures/tel-public-partage-revoque-1.png` }); console.log((await p.locator('body').innerText()).replace(/\n/g,' / ').slice(0,400)); await b.close()
