import { session, shot, dump, get, champs } from './lib.mjs'
const s = await session('rev_directeur', false, 500)
const { page } = s
const out = {}
for (const [k, path] of [['leads','/crm/leads'],['sav','/sav'],['taches','/taches'],['chantiers','/chantiers'],['devis','/ventes/devis']]) {
  await page.goto('http://127.0.0.1:5261' + path); await page.waitForTimeout(3000)
  await shot(page, `bur-dir-explore-${k}`)
  out[k] = (await champs(page)).slice(0, 45)
}
out.api = {}
for (const p of ['/crm/leads/?page_size=5','/sav/tickets/?page_size=5','/installations/chantiers/?page_size=5','/ventes/devis/?page_size=8','/users/?page_size=30']) {
  const r = await get(page, p)
  const a = r.body?.results || r.body
  out.api[p] = { status: r.status, sample: Array.isArray(a) ? a.slice(0,8).map((x) => [x.id, x.reference || x.nom || x.username || x.titre, x.statut || x.status || x.stage, x.responsable || x.owner || x.technicien_responsable || '']) : a }
}
dump('explore', out)
await s.close()
