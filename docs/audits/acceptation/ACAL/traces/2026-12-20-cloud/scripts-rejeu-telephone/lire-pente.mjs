import { pw, login, BASE, CAL } from './lib.mjs'
const api = await pw.request.newContext({ baseURL: BASE }); await login(api)
for (const id of process.argv.slice(2)) {
  const l = await (await api.get(`${CAL}/calepinages/${id}/layout/`)).json()
  const s = JSON.stringify(l.roof_layout || l)
  const m = [...s.matchAll(/"(pente[A-Za-z_]*|tilt[A-Za-z_]*|pitch[A-Za-z_]*|inclinaison[A-Za-z_]*)":\s*([^,}\]]+)/g)].map((x) => x[1] + '=' + x[2]).slice(0, 8)
  console.log(id, m.join(' '))
}
