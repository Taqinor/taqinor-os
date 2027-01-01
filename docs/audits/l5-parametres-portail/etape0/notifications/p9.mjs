// États vide / chargement / panne (routes Playwright) et interrupteur push
import { session, shot, dump, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = {}
const LISTE = /\/api\/django\/(notifications\/notifications\/(\?.*)?$|reporting\/notifications\/|notifications\/notifications\/unread-count\/|notifications\/attention-summary\/)/
const vide = (route) => {
  const u = route.request().url()
  const body = /unread-count/.test(u) ? { unread: 0, actions: 0, infos: 0 } : /reporting\/notifications/.test(u) ? null : null
  if (body) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  return route.continue()
}
for (const [nom, phone] of [['bur-com', false], ['tel-com', true]]) {
  const o = {}
  for (const mode of ['chargement', 'panne500', 'coupure', 'vide']) {
    const s = await session('rev_commercial', phone, 300)
    const { page } = s
    await page.route(LISTE, async (route) => {
      const u = route.request().url()
      if (mode === 'chargement') { await new Promise((r) => setTimeout(r, 9000)); return route.continue().catch(() => {}) }
      if (mode === 'panne500') return route.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"essai"}' })
      if (mode === 'coupure') return route.abort('failed')
      const r = await route.fetch(); let b = null; try { b = await r.json() } catch {}
      let v = b
      if (/unread-count/.test(u)) v = { unread: 0, actions: 0, infos: 0 }
      else if (Array.isArray(b)) v = []
      else if (b && Array.isArray(b.results)) v = { ...b, count: 0, results: [] }
      else if (b && typeof b === 'object') { v = {}; for (const [k, x] of Object.entries(b)) v[k] = Array.isArray(x) ? [] : typeof x === 'number' ? 0 : x }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(v) })
    })
    await page.goto(B + '/apps'); await page.waitForTimeout(mode === 'chargement' ? 2000 : 3500)
    const m = { pastille: await page.locator(BELL).first().getAttribute('aria-label').catch(() => null) }
    await page.locator(BELL).first().click(); await page.waitForTimeout(mode === 'chargement' ? 700 : 2000)
    await shot(page, `${nom}-etat-${mode}-cloche`)
    m.panneau = (await panneau(page))?.text
    m.skel = await page.evaluate(() => document.querySelectorAll('[class*=skeleton i],[class*=spinner i],[class*=loading i],[aria-busy=true],.animate-spin,.animate-pulse').length)
    o[mode] = m
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await s.close()
  }
  out[nom] = o
}
// préférences en panne / chargement
for (const mode of ['prefs500', 'prefsLent']) {
  const s = await session('rev_commercial', false, 300)
  const { page } = s
  await page.route(/notifications\/preferences\//, async (route) => {
    if (mode === 'prefs500') return route.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"essai"}' })
    await new Promise((r) => setTimeout(r, 8000)); return route.continue().catch(() => {})
  })
  await page.goto(B + '/parametres/notifications'); await page.waitForTimeout(3500)
  await shot(page, `bur-com-etat-${mode}`)
  out[mode] = (await page.locator('main').innerText().catch(() => '')).slice(0, 600)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await s.close()
}
// interrupteur push
const s = await session('rev_commercial', false, 300)
await s.page.goto(B + '/parametres/notifications'); await s.page.waitForTimeout(3500)
await s.page.getByText('Activer les notifications push sur cet appareil').scrollIntoViewIfNeeded()
const sw = s.page.getByRole('switch').last()
out.pushAria = await sw.getAttribute('aria-label')
await sw.click(); await s.page.waitForTimeout(3000)
await shot(s.page, 'bur-com-p9-push-clic')
out.pushApres = (await s.page.locator('body').innerText()).split('Activer les notifications push')[1]?.slice(0, 500)
out.pushEtat = await sw.getAttribute('aria-checked').catch(() => null)
out.log = s.log
await s.close()
dump('p9', out)
console.log(JSON.stringify(out, null, 1))
