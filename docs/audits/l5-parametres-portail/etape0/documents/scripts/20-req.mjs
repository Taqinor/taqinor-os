import { session, go, ECRAN } from './outils.mjs'
const s = await session('dir'); const { page, context } = s
page.on('response', async (r) => { if (r.url().includes('/documents/') && r.url().includes('/ged/')) console.log(r.status(), r.url().split('5261')[1], (await r.text()).slice(0, 300)) })
await go(page, '/ged')
await page.getByPlaceholder(/Nom, description/).fill('essai-l5-etape0-dir')
await page.getByRole('button', { name: /^rechercher$/i }).click(); await page.waitForTimeout(2500)
for (const u of ['documents/?page_size=50', 'documents/recherche/?q=essai', 'documents/recherche/?q=essai-l5-etape0-dir.pdf', 'documents/recherche/?q=Zorglubex']) { const r = await context.request.get(ECRAN + '/api/django/ged/' + u); console.log('DIRECT', u, r.status(), (await r.text()).slice(0, 500)) }
await s.done('20-req-dir')
