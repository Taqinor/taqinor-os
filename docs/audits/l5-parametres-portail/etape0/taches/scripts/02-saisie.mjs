import { session } from './lib.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
// données d'avant (pour ne rien effacer qui n'est pas à nous)
await s.settle(1500)
let t0 = Date.now()
await page.getByText('Tâches', { exact: true }).first().tap(); await page.waitForURL(/taches\/aujourdhui/); await s.settle(600)
s.log.tuileVersAujourdhui = Date.now() - t0
await s.shot('saisie', 'aujourdhui-vide')
s.log.domVide = await s.dom()
t0 = Date.now()
await page.locator('.fab, [class*=fab]').first().tap(); await page.waitForTimeout(700)
s.log.fabOuvre = Date.now() - t0
await s.shot('saisie', 'feuille-vide')
s.log.focus = await page.evaluate(() => document.activeElement?.tagName + ' ' + (document.activeElement?.placeholder || document.activeElement?.getAttribute('aria-label') || ''))
s.log.feuille = await page.evaluate(() => (document.querySelector('[role=dialog]') || document.body).innerText)
await page.keyboard.type('essai-l5-etape0-titre', { delay: 10 })
await s.shot('saisie', 'feuille-titre')
s.log.feuille2 = await page.evaluate(() => (document.querySelector('[role=dialog]') || document.body).innerText)
s.log.boutons = await page.evaluate(() => [...(document.querySelector('[role=dialog]') || document.body).querySelectorAll('button')].map((b) => (b.getAttribute('aria-label') || b.innerText).trim()))
t0 = Date.now()
await page.getByRole('button', { name: /^Ajouter$/ }).first().tap(); await s.settle(600)
s.log.ajout = Date.now() - t0
await s.shot('saisie', 'apres-ajout')
s.log.apres = await s.text()
s.save('02-saisie')
console.log(JSON.stringify({ t: s.log.tuileVersAujourdhui, fab: s.log.fabOuvre, ajout: s.log.ajout, focus: s.log.focus, feuille: s.log.feuille, feuille2: s.log.feuille2, boutons: s.log.boutons, apres: s.log.apres, api: s.log.api, net: s.log.net, console: s.log.console, sizes: s.log.domVide.sizes, petites: s.log.domVide.petites }, null, 1))
await s.browser.close()
