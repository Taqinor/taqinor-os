import { session, go, texte, ECRAN } from './outils.mjs'
const s = await session('com'); const { page, log, shot, context } = s
const got = await context.request.get(ECRAN + '/api/django/crm/leads/?page_size=5'); const j = await got.json()
const leads = (j.results || j).slice(0, 5).map((l) => ({ id: l.id, nom: l.nom, prenom: l.prenom, societe: l.societe }))
console.log(got.status(), JSON.stringify(leads))
const c = await context.request.get(ECRAN + '/api/django/crm/clients/?page_size=5'); const cj = await c.json()
console.log(c.status(), JSON.stringify((cj.results || cj).slice(0, 4).map((l) => ({ id: l.id, nom: l.nom }))))
const ms = await go(page, '/crm/leads', 2000); await shot('lead-0-liste'); console.log(ms, page.url(), (await texte(page, 1500, 'main')).replace(/\n/g, ' / '))
await s.done('22-lead-explore')
