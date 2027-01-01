// Confier un travail : « Plus » de la tâche, écran Projets, activité sur le lead
import { session, shot, dump, champs } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const s = await session('rev_directeur', false, 500)
const { page } = s
const out = {}
const f = async () => (await champs(page)).filter((x) => !/Clair|Système|Sombre|Réduire|Déconnexion|Accueil|Notifications|Langue|Toutes les apps|Copilote|Marquer «|Actions pour/.test(x))
const t = () => page.evaluate(() => (document.querySelector('main') || document.body).innerText.slice(0, 900).replace(/\n+/g, ' | '))
await page.goto(B + '/taches'); await page.waitForTimeout(3000)
await page.getByText('essai-notif-tache').first().click(); await page.waitForTimeout(1200)
await page.getByRole('button', { name: /^Plus/ }).filter({ hasText: 'Répéter' }).first().click().catch(() => {}); await page.waitForTimeout(1000)
await shot(page, 'bur-dir-p19-tache-plus'); out.plus = await f()
await page.goto(B + '/taches/projets'); await page.waitForTimeout(3000)
await shot(page, 'bur-dir-p19-projets'); out.projets = { url: page.url(), t: await t() }
await page.goto(B + '/crm/leads?lead=2403'); await page.waitForTimeout(3500)
await page.getByRole('button', { name: /Activité|Planifier/ }).first().click({ timeout: 3000 }).catch((e) => { out.errAct = e.message.slice(0, 100) }); await page.waitForTimeout(1500)
await shot(page, 'bur-dir-p19-activite'); out.act = (await f()).filter((x) => /activit|assign|responsable|planifi|échéance|type|résumé/i.test(x))
out.boutons = (await f()).filter((x) => /^button/.test(x)).map((x) => x.split('|')[3]).filter((x) => /activit|planif|tâche|relance/i.test(x))
dump('p19', out); console.log(JSON.stringify(out, null, 1).slice(0, 2800))
await s.close()
