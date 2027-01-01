import { session, chromium, ECRAN, ROOT, vp } from './outils.mjs'
import { writeFileSync } from 'node:fs'
const s = await session('dir', 'bur')
const j = await (await s.context.request.get(ECRAN + '/api/django/ged/depots-publics/')).json()
const tok = (j.results || j)[0].token; await s.done('52-public-pannes-lecture')
const out = []
const b = await chromium.launch()
for (const view of ['bur', 'tel']) for (const mode of ['ok', 'coupe', '500']) for (const [page_, path] of [['depot-valide', '/ged/depot/' + tok], ['partage-invente', '/ged/partage/essai-l5-etape0-jeton-invente'], ['signature-invente', '/ged/signature/essai-l5-etape0-jeton-invente']]) {
  if (view === 'tel' && mode === 'ok' && page_ === 'depot-valide') continue
  const c = await b.newContext({ viewport: vp(view), locale: 'fr-FR', ...(view === 'tel' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) })
  const p = await c.newPage()
  if (mode !== 'ok') await p.route('**/api/django/ged/**', (r) => mode === 'coupe' ? r.abort() : r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"x"}' }))
  await p.goto(ECRAN + path); await p.waitForTimeout(2500)
  const f = `${view}-public-${page_}-${mode}.png`; await p.screenshot({ path: `${ROOT}/captures/${f}` })
  out.push({ f, url: p.url().replace(ECRAN, '').replace(tok, '<jeton>'), t: (await p.locator('body').innerText()).replace(/\n+/g, ' / ').slice(0, 300), boutons: await p.locator('button:visible').allInnerTexts() })
  await c.close()
}
await b.close()
writeFileSync(`${ROOT}/json/52-public-pannes.json`, JSON.stringify(out, null, 1))
for (const o of out) console.log(o.f, '|', o.t, '|', JSON.stringify(o.boutons))
