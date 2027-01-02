import { session, shot, dump, get, champs } from './lib.mjs'
const s = await session('rev_directeur', false, 500)
const { page } = s
const B = 'http://127.0.0.1:5261'
const out = {}
const dlg = () => page.evaluate(() => { const d = [...document.querySelectorAll('[role=dialog],form')].filter((e) => e.offsetParent || getComputedStyle(e).position === 'fixed'); return d.map((x) => x.innerText.slice(0, 900)) })
await page.goto(B + '/crm/leads'); await page.waitForTimeout(2500)
await page.getByRole('button', { name: '+ Nouveau lead' }).click(); await page.waitForTimeout(1500)
await shot(page, 'bur-dir-explore-lead-form'); out.lead = { f: await champs(page), d: await dlg() }
await page.goto(B + '/sav'); await page.waitForTimeout(2500)
await page.getByRole('button', { name: 'Nouveau ticket' }).click(); await page.waitForTimeout(1500)
await shot(page, 'bur-dir-explore-sav-form'); out.sav = { f: (await champs(page)).slice(-25), d: await dlg() }
await page.goto(B + '/taches'); await page.waitForTimeout(2500)
await page.getByRole('button', { name: /Ajouter une tâche/ }).first().click(); await page.waitForTimeout(1500)
await shot(page, 'bur-dir-explore-tache-form'); out.tache = { f: (await champs(page)).slice(0, 40), d: await dlg() }
const d = await get(page, '/ventes/devis/?page_size=100')
out.devis = (d.body.results || d.body).filter((x) => x.statut !== 'accepte').map((x) => [x.id, x.reference, x.statut, x.client_nom, x.created_by, x.created_by_username]).slice(0, 15)
const t = await get(page, '/sav/tickets/?page_size=20'); out.tickets = (t.body.results || t.body).map((x) => [x.id, x.reference, x.statut, x.client_nom, x.technicien_responsable])
dump('explore2', out)
await s.close()
