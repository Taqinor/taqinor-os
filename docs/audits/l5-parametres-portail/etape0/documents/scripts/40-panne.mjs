import { session, go, texte, ECRAN } from './outils.mjs'
const role = process.argv[2] || 'com'
const s = await session(role); const { page, log, shot } = s
const dire = async (k) => { console.log('---', k, (await texte(page, 2500, 'main')).replace(/\n/g,' / ').slice(-420), '| toasts:', (await page.locator('body').innerText()).split('\n').filter((l) => /erreur|connexion|impossible|échec/i.test(l)).join(' ~ ')) }
// 1 chargement lent : tout ged retarde de 6 s
await page.route('**/api/django/ged/**', async (r) => { await new Promise((ok) => setTimeout(ok, 6000)); r.continue().catch(()=>{}) })
await page.goto(ECRAN + '/ged'); await page.waitForTimeout(3000); await shot('panne-1-chargement'); await dire('chargement')
await page.unroute('**/api/django/ged/**'); await page.waitForTimeout(5000)
// 2 liste des documents en panne
await go(page, '/ged')
await page.route('**/api/django/ged/documents/**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"essai"}' }))
await page.getByText('essai-l5-etape0-com', { exact: true }).first().click(); await page.waitForTimeout(2500); await shot('panne-2-documents-500'); await dire('documents 500')
await page.unroute('**/api/django/ged/documents/**')
// 3 dossiers en panne
await page.route('**/api/django/ged/dossiers/**', (r) => r.abort())
await go(page, '/ged', 1500); await shot('panne-3-dossiers-coupes'); await dire('dossiers coupes')
await page.unroute('**/api/django/ged/dossiers/**')
// 4 armoires en panne puis Reessayer
await page.route('**/api/django/ged/cabinets/**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }))
await go(page, '/ged', 1500); await shot('panne-4-armoires-500'); await dire('armoires 500')
await page.unroute('**/api/django/ged/cabinets/**')
const rb = page.getByRole('button', { name: /réessayer/i })
console.log('boutons reessayer', await rb.count())
if (await rb.count()) { const reqs = []; page.on('request', (q) => q.url().includes('/api/django/ged/') && reqs.push(q.url().replace(ECRAN, ''))); await rb.first().click(); await page.waitForTimeout(3000); console.log('requetes apres Reessayer', reqs); await shot('panne-5-apres-reessayer'); await dire('apres reessayer') }
// 5 recherche en panne
await go(page, '/ged')
await page.route('**/api/django/ged/documents/recherche/**', (r) => r.fulfill({ status: 500, body: '{}' }))
await page.getByPlaceholder(/Nom, description/).fill('Zorglubex'); await page.getByRole('button', { name: /^rechercher$/i }).click(); await page.waitForTimeout(1500); await shot('panne-6-recherche-500'); await dire('recherche 500')
await s.done('40-panne-' + role)
