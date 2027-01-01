// Repérage : menu d'un devis de démo vu par le commercial (pour dupliquer plutôt que toucher la démo)
import { session, shot, get } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const s = await session('rev_directeur', false, 2000)
const { page } = s
await page.goto(B + '/ventes/devis?devis=2276'); await page.waitForTimeout(5000)
await shot(page, 'bur-dir-devis-menu')
const texte = await page.evaluate(() => (document.querySelector('main') || document.body).innerText.slice(0, 1200))
const row = page.locator('tr').filter({ hasText: 'DEV-DEMO-0002' })
let boutons = [], menu = []
if (await row.count()) {
  boutons = await row.first().locator('button').evaluateAll((b) => b.map((e) => e.getAttribute('aria-label') || e.innerText))
  await row.first().locator('button').last().click(); await page.waitForTimeout(800)
  menu = await page.locator('[role=menuitem]').allInnerTexts()
  await shot(page, 'bur-dir-devis-menu')
}
const d = await get(page, '/ventes/devis/2276/')
console.log(JSON.stringify({ texte: texte.replace(/\n+/g, ' | '), boutons, menu, statut: d.body?.statut, par: d.body?.created_by }))
await s.close()
