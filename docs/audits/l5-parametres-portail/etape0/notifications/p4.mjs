import { session, shot, dump, get, champs } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const s = await session('rev_directeur', false, 500)
const { page } = s
const out = {}
for (const p of ['/notifications/working-hours/','/notifications/holidays/','/notifications/routing-rules/']) out[p] = (await get(page, p))
await page.goto(B + '/parametres'); await page.waitForTimeout(2500)
await page.getByRole('tab', { name: /Notifications/ }).first().click({ timeout: 4000 }).catch(async () => { await page.getByText('Notifications', { exact: true }).last().click().catch((e) => out.tabErr = e.message) })
await page.waitForTimeout(2500)
await shot(page, 'bur-dir-reglages-societe', true)
out.texte = (await page.locator('main').first().innerText().catch(() => '')).slice(0, 3000)
out.url = page.url()
out.log = s.log.net
dump('p4', out)
await s.close()
