import { session, go, texte, ECRAN, chromium, vp, ROOT } from './outils.mjs'
import { writeFileSync } from 'node:fs'
const out = { steps: [] }
const s = await session('dir'); const { page, log } = s
await go(page, '/ged/retention')
await page.getByRole('tab', { name: /partage/i }).first().click(); await page.waitForTimeout(800)
await page.locator('main tbody tr').first().hover()
await page.locator('main tbody tr').first().getByRole('button', { name: /plus d'actions/i }).click(); await page.waitForTimeout(600)
await s.shot('partage-5-menu-ligne')
console.log('menu', await page.getByRole('menuitem').allInnerTexts())
const r = await s.context.request.get(ECRAN + '/api/django/ged/partages/'); const url = (await r.json()).results[0].public_url
await s.done('36-menu')
for (const view of ['bur', 'tel']) {
  const b = await chromium.launch({ executablePath: undefined, channel: 'msedge' })
  const c = await b.newContext({ viewport: vp(view), locale: 'fr-FR', acceptDownloads: true, ...(view === 'tel' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) })
  const p = await c.newPage(); const cons = []; const net = []
  p.on('console', (m) => m.type() === 'error' && cons.push(m.text().slice(0, 200)))
  p.on('response', (x) => x.url().includes('/api/') && net.push(x.status() + ' ' + x.url().replace(ECRAN, '') + ' ' + (x.headers()['x-frame-options'] || '')))
  const t = Date.now(); await p.goto(ECRAN + url); await p.waitForLoadState('networkidle').catch(()=>{}); const ms = Date.now() - t; await p.waitForTimeout(1500)
  await p.screenshot({ path: `${ROOT}/captures/${view}-public-partage-valide-1.png`, fullPage: false })
  console.log(view, ms, p.url().replace(ECRAN, ''), (await p.locator('body').innerText()).replace(/\n/g, ' / ').slice(0, 700))
  console.log('ctrls', await p.locator('a,button').evaluateAll((a) => a.map((e) => e.innerText + '|' + (e.getAttribute('href') || '').slice(0, 80))))
  const dl = p.getByRole('link', { name: /télécharger/i }).or(p.getByRole('button', { name: /télécharger/i })).first()
  if (await dl.count()) { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }).catch(() => null), dl.click()]); await p.waitForTimeout(1500); console.log('download', d ? d.suggestedFilename() : 'aucun', 'url apres', p.url().replace(ECRAN, ''), c.pages().length); await p.screenshot({ path: `${ROOT}/captures/${view}-public-partage-valide-2-apres-telechargement.png` }) }
  console.log(net, cons)
  await b.close()
}
