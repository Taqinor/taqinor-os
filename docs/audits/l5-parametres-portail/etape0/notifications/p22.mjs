// Changer le statut d'un devis : le responsable ouvre « Accepter » sur DEV-DEMO-0002 (repérage de la boîte, sans confirmer)
import { session, shot, dump } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const s = await session('rev_responsable', false, 1000)
const { page } = s
await page.goto(B + '/ventes/devis?devis=2276'); await page.waitForTimeout(5000)
const row = page.locator('tr').filter({ hasText: 'DEV-DEMO-0002' }).first()
if (!(await row.count())) { await shot(page, 'bur-resp-p22-devis'); console.log((await page.evaluate(() => document.body.innerText)).slice(0, 600)); await s.close(); process.exit(0) }
await row.getByRole('button', { name: 'Accepter' }).click(); await page.waitForTimeout(1500)
await shot(page, 'bur-resp-p22-accepter')
console.log(await page.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((d) => d.innerText).join('\n')))
await s.close()
