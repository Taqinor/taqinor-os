import { session, go, texte, ECRAN } from './outils.mjs'
for (const role of ['com','dir']) {
const s = await session(role); const { page, log, shot, context } = s
await go(page, '/ged')
const box = page.getByPlaceholder(/Nom, description/)
await box.fill('essai-l5-etape0-pjlead.png'); await page.getByRole('button', { name: /^rechercher$/i }).click(); await page.waitForTimeout(2000)
await shot('pj-1-recherche-biblio')
const t = await texte(page, 2500, 'main'); console.log(role, t.replace(/\n/g,' / ').slice(0,700))
const r = await context.request.get(ECRAN + '/api/django/ged/documents/?page_size=100'); const j = await r.json(); console.log((j.results||j).map(d=>d.nom))
const l = await context.request.get(ECRAN + '/api/django/ged/liens/'); console.log('liens', (await l.text()).slice(0,300))
await s.done('28-pj-biblio-' + role)
}
