import { session, go, settle } from './outils.mjs'
for (const role of ['dir','com','tech']) {
  const s = await session(role); const { page, log } = s
  const got = {}
  page.on('response', async (r) => { if (r.url().includes('/api/django/ged/')) { try { got[r.url().split('5261')[1]] = (await r.text()).slice(0, 900) } catch {} } })
  let auth = null
  page.on('request', (r) => { const h = r.headers()['authorization']; if (h && r.url().includes('/api/')) auth = h })
  await go(page, '/ged', 1500)
  const extra = {}
  for (const u of ['cabinets/','dossiers/','documents/','liens/','partages/','depots-publics/','quotas-stockage/']) {
    const res = await page.context().request.get('http://127.0.0.1:5261/api/django/ged/' + u, auth ? { headers: { authorization: auth } } : {})
    extra[u] = res.status() + ' ' + (await res.text()).slice(0, 900)
  }
  log.m.got = got; log.m.extra = extra; log.m.bearer = !!auth
  console.log('=====', role, Object.keys(got), !!auth)
  for (const [k, v] of Object.entries(extra)) console.log(k, v.slice(0, 600))
  await s.done('11-donnees-' + role)
}
