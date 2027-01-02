import { session, shot, dump, get } from './lib.mjs'
const out = {}
const s = await session('rev_directeur')
const r = await get(s.page, '/crm/leads/?search=essai-notif')
out.leads = (r.body?.results || r.body || []).map((l) => [l.id, l.nom, l.owner || l.responsable, l.responsable_nom || l.owner_nom])
dump('p8', out); console.log(JSON.stringify(out))
await s.close()
