// Confier une activité (« À faire ») du lead 2403 à rev_technicien, puis guetter sa cloche
import { session, shot, dump, liste, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = {}
const tech = await session('rev_technicien', false, 1500)
const avant = await liste(tech.page)
out.avant = { n: avant.length, ids: avant.map((x) => x.id), pastille: await tech.page.locator(BELL).first().getAttribute('aria-label') }
const s = await session('rev_directeur', false, 500)
const { page } = s
await page.goto(B + '/crm/leads?lead=2403'); await page.waitForTimeout(3500)
await page.locator('[id$="-trigger-activites"]').first().click(); await page.waitForTimeout(1000)
await page.getByRole('button', { name: /Planifier une activité/ }).first().click(); await page.waitForTimeout(1000)
const zone = page.locator('[role=tabpanel]:visible').filter({ hasText: 'Assigné à' }).last()
await zone.locator('select').first().selectOption({ label: '✔️ À faire' })
await zone.getByRole('button', { name: /Non assigné/ }).click(); await page.waitForTimeout(800)
await page.getByRole('option', { name: /rev_technicien/ }).or(page.getByRole('button', { name: /rev_technicien/ })).or(page.getByRole('menuitem', { name: /rev_technicien/ })).first().click(); await page.waitForTimeout(500)
const champsTexte = zone.locator('input:not([type=date]), textarea')
await champsTexte.last().fill('essai-notif-activite')
await shot(page, 'bur-dir-p21-activite-saisie')
const t0 = Date.now()
await zone.getByRole('button', { name: 'Créer' }).click(); await page.waitForTimeout(2500)
await shot(page, 'bur-dir-p21-activite-creee')
out.cree = await zone.innerText().catch(() => page.locator('[role=tabpanel]:visible').first().innerText())
let nouv = []
while (Date.now() - t0 < 60000) { nouv = (await liste(tech.page)).filter((x) => !out.avant.ids.includes(x.id)); if (nouv.length) break; await tech.page.waitForTimeout(3000) }
out.nouvelles = nouv.map((x) => [x.event_type, x.title, x.body, x.link]); out.s = (Date.now() - t0) / 1000
await tech.page.goto(B + '/apps'); await tech.page.waitForTimeout(3000)
await tech.page.locator(BELL).first().click(); await tech.page.waitForTimeout(1200)
out.cloche = (await panneau(tech.page))?.text
await shot(tech.page, 'bur-tech-p21-cloche')
dump('p21', out); console.log(JSON.stringify(out, null, 1))
await tech.close(); await s.close()
