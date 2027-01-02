import { session, ECRAN } from './outils.mjs'
const s = await session('dir', 'bur'); const { context } = s
const api = async (u) => { const j = await (await context.request.get(ECRAN + '/api/django/' + u)).json(); return j.results || j }
console.log('documents', (await api('ged/documents/')).length)
console.log('liens', (await api('ged/liens/')).length)
console.log('partages', (await api('ged/partages/')).map((p) => p.id + ' actif=' + p.actif))
console.log('depots', (await api('ged/depots-publics/')).map((d) => d.id + ' expire=' + d.expires_at + ' quota=' + d.quota + ' actif=' + d.actif))
console.log('dossiers', (await api('ged/dossiers/')).map((d) => d.id + ':' + d.nom))
console.log('chantier73', (await api('records/attachments/?model=installations.installation&id=73')).length, 'lead', (await api('records/attachments/?model=crm.lead&id=2402')).length)
await s.done('59-etat-final')
