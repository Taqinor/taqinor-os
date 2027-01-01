import { session, go, texte, ECRAN } from './outils.mjs'
const s = await session('dir', 'bur'); const { page, log, shot, context } = s
const api = async (u) => { const j = await (await context.request.get(ECRAN + '/api/django/' + u)).json(); return j.results || j }
console.log('docs', (await api('ged/documents/')).map((d) => d.id + ':' + d.nom).join(' | '))
console.log('liens', (await api('ged/liens/')).length, 'partages', (await api('ged/partages/')).map((p) => p.id + ':' + p.actif), 'depots', (await api('ged/depots-publics/')).map((d) => d.id))
console.log('att lead', (await api('records/attachments/?model=crm.lead&id=2402')).map((a) => a.id + ':' + a.filename))
await go(page, '/ged', 2000)
await page.getByText('essai-l5-etape0-com').first().click(); await page.waitForTimeout(2000)
console.log(await page.locator('table tbody tr').first().locator('button').evaluateAll((a) => a.map((b) => b.getAttribute('aria-label') || b.title || b.innerText)))
await s.done('53-nettoyage-explore')
