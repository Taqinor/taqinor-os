import { session, go, ECRAN } from './outils.mjs'
for (const role of ['dir','resp','com','tech']) {
const s = await session(role); const { context } = s
for (const u of ['crm/leads/?page_size=4', 'crm/clients/?page_size=4', 'installations/chantiers/?page_size=4', 'installations/?page_size=4']) {
  const r = await context.request.get(ECRAN + '/api/django/' + u); let t = await r.text(); try { const j = JSON.parse(t); const a = j.results || j; t = j.count + ' ' + JSON.stringify(a.slice(0, 4).map((l) => ({ id: l.id, nom: l.nom || l.reference || l.client_nom, owner: l.owner_nom || l.responsable_nom }))) } catch { t = t.slice(0, 100) }
  console.log(role, u, r.status(), t.slice(0, 400)) }
await s.done('23-crm-' + role)
}
