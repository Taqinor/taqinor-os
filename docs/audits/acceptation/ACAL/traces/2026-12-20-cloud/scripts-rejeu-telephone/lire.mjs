import { pw, login, BASE } from './lib.mjs'
const api = await pw.request.newContext({ baseURL: BASE }); await login(api)
for (const u of process.argv.slice(2)) { const r = await api.get(`${BASE}${u}`); console.log(u, r.status(), (await r.text()).slice(0, Number(process.env.N || 1500))) }
await api.dispose()
