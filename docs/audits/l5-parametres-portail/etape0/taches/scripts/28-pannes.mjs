import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'tel'); const { page } = s
const api = '**/api/django/taches/**'
const dump = async (k) => { s.log[k] = (await s.text()).slice(0, 700) }
// 1. chargement lent
await page.route(api, async (r) => { await new Promise((res) => setTimeout(res, 6000)); await r.continue().catch(() => {}) })
await page.goto('http://127.0.0.1:5261/taches/aujourdhui'); await page.waitForTimeout(2500); await s.shot('panne', 'chargement'); await dump('chargement')
await page.waitForTimeout(8000); await s.shot('panne', 'charge-fini'); await page.unrouteAll({ behavior: 'ignoreErrors' }); await s.settle(1500)
// 2. API en 500
await page.route(api, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"erreur"}' }))
for (const p of ['aujourdhui', 'inbox', 'agenda', 'projets', 'recherche']) { await s.goto('/taches/' + p); await page.waitForTimeout(3500); await s.shot('panne', '500-' + p); await dump('500-' + p) }
await page.unroute(api)
// 3. enregistrement d'une tâche en échec (reseau coupé sur les ecritures)
await s.goto('/taches/aujourdhui')
await page.route(api, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()))
await page.getByRole('button', { name: /Ajouter une tâche|Nouvelle tâche|Ajouter/ }).locator('visible=true').last().tap(); await page.waitForTimeout(900)
await page.keyboard.type('essai-l5-etape0-panne'); await page.getByRole('button', { name: 'Ajouter', exact: true }).locator('visible=true').first().tap(); await page.waitForTimeout(2500); await s.shot('panne', 'ajout-echec'); await dump('ajout-echec')
s.log.champ = await page.evaluate(() => [...document.querySelectorAll('textarea,input')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.value))
await page.keyboard.press('Escape'); await page.waitForTimeout(900)
// 4. cocher en échec
const rond = page.getByRole('button', { name: /^Terminer|^Cocher|Marquer|Fait/ }).locator('visible=true')
const cases = page.getByRole('checkbox').locator('visible=true')
s.log.nRond = await rond.count(); s.log.nCases = await cases.count()
const c = (await cases.count()) ? cases.first() : rond.first()
if (await c.count()) { s.log.nomCase = await c.getAttribute('aria-label'); await c.tap(); await page.waitForTimeout(700); await s.shot('panne', 'cocher-700ms'); await page.waitForTimeout(4000); await s.shot('panne', 'cocher-apres'); await dump('cocher-apres') }
fin(s, '28-pannes'); await s.browser.close()
