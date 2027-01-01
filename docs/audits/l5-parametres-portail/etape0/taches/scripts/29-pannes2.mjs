import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'tel'); const { page } = s
const api = '**/api/django/taches/**'
const dump = async (k) => { s.log[k] = (await s.text()).slice(0, 700) }
const html500 = (r) => r.fulfill({ status: 500, contentType: 'text/html', body: '<h1>Server Error (500)</h1>' })
await s.goto('/taches/aujourdhui')
await page.route(api, html500)
for (const p of ['a-trier', 'projets']) { await s.goto('/taches/' + p); await page.waitForTimeout(3000); await s.shot('panne2', p); await dump(p) }
await s.goto('/taches/recherche'); await page.getByPlaceholder('Chercher dans mes tâches').fill('essai'); await page.waitForTimeout(3500); await s.shot('panne2', 'recherche'); await dump('recherche')
await page.unrouteAll({ behavior: 'ignoreErrors' })
// file hors ligne : ajout coupé, puis retour du réseau
await s.goto('/taches/aujourdhui')
await page.route(api, (r) => (r.request().method() === 'GET' ? r.continue().catch(() => {}) : r.abort()))
await page.getByRole('button', { name: /Ajouter une tâche|Nouvelle tâche|Ajouter/ }).locator('visible=true').last().tap(); await page.waitForTimeout(900)
await page.keyboard.type('essai-l5-etape0-horsligne'); await page.getByRole('button', { name: 'Ajouter', exact: true }).locator('visible=true').first().tap(); await page.waitForTimeout(1500)
await page.unrouteAll({ behavior: 'ignoreErrors' })
await page.keyboard.press('Escape')
await page.evaluate(() => window.dispatchEvent(new Event('online')))
await page.waitForTimeout(12000); await s.shot('panne2', 'retour-reseau'); await dump('retour')
await s.goto('/taches/aujourdhui'); await page.waitForTimeout(2000); await s.shot('panne2', 'recharge'); await dump('recharge')
fin(s, '29-pannes2'); await s.browser.close()
