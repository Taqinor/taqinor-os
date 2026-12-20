import { pw, login, BASE, CAL } from './lib.mjs'
const api = await pw.request.newContext({ baseURL: BASE }); await login(api)
for (const id of process.argv.slice(2)) {
  const r = await api.get(`${BASE}${CAL}/calepinages/${id}/layout/`); const d = await r.json()
  const s = JSON.stringify(d); const hits = [...s.matchAll(/"([^"]*(?:[Tt]oiture|roofType|roof_type|couverture|[Mm]ateriau|surface_type|typeToit)[^"]*)":("[^"]*"|[^,}]*)/g)].map((m) => m[1] + '=' + m[2])
  console.log(id, r.status(), [...new Set(hits)].slice(0, 15).join(' | '))
}
const p = await api.get(`${BASE}${CAL}/parametres/`); const ps = JSON.stringify(await p.json()); console.log('parametres', [...ps.matchAll(/"([^"]*(?:toiture|roof|couverture)[^"]*)":("[^"]*"|[^,}]*)/gi)].map((m) => m[1] + '=' + m[2]).slice(0, 10).join(' | '))
