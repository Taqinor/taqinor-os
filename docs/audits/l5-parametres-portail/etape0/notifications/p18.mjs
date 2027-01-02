// Tâche pour quelqu'un : créer une tâche, ouvrir sa fiche, chercher comment la confier
import { session, shot, dump, champs } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const s = await session('rev_directeur', false, 500)
const { page } = s
const out = {}
await page.goto(B + '/taches'); await page.waitForTimeout(3000)
await page.getByText('Ajouter une tâche').first().click(); await page.waitForTimeout(800)
await page.keyboard.type('essai-notif-tache'); await page.keyboard.press('Enter'); await page.waitForTimeout(2000)
await page.keyboard.press('Escape'); await page.waitForTimeout(500)
await page.getByText('essai-notif-tache').first().click(); await page.waitForTimeout(2000)
await shot(page, 'bur-dir-p18-tache-fiche')
out.champs = (await champs(page)).filter((x) => !/Clair|Système|Sombre|Réduire|Déconnexion|Accueil|Notifications|Langue|Toutes les apps|Copilote/.test(x))
out.dlg = await page.evaluate(() => [...document.querySelectorAll('[role=dialog],aside')].map((d) => d.innerText.slice(0, 900)))
out.url = page.url()
dump('p18', out); console.log(JSON.stringify(out, null, 1).slice(0, 2500))
await s.close()
