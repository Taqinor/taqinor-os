import { session, go, texte, ECRAN } from './outils.mjs'
const s = await session('dir'); const { page, log, shot, context } = s
await go(page, '/ged')
await page.getByText('essai-l5-etape0-com', { exact: true }).first().click(); await page.waitForTimeout(1200)
await page.getByRole('button', { name: /lien de dépôt/i }).first().click(); await page.waitForTimeout(900)
await shot('depotlien-1-apres-clic'); console.log((await page.locator('body').innerText()).replace(/\n/g,' / ').slice(-700)); const api = await context.request.get(ECRAN + '/api/django/ged/depots-publics/'); console.log(api.status(), (await api.text()).slice(0,600))

console.log(log.net, log.api)
await s.done('38-depotlien')
