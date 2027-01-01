import { session, shot, dump, BELL, panneau, onglet } from './lib.mjs'
const roles = [['rev_directeur',0,'dir'],['rev_responsable',0,'resp'],['rev_commercial',0,'com'],['rev_technicien',0,'tech'],['rev_commercial',1,'com'],['rev_technicien',1,'tech']]
const out = {}
for (const [role, phone, k] of roles) {
  const vue = phone ? 'tel' : 'bur'
  const s = await session(role, !!phone, 300)
  const { page } = s
  const bodies = {}
  page.on('response', async (r) => {
    const u = r.url()
    if (/\/api\/django\/(notifications\/|reporting\/notifications|adminops\/annonces)/.test(u)) {
      try { bodies[u.replace(/.*\/api\/django/, '')] = await r.json() } catch {}
    }
  })
  await page.reload(); await page.waitForTimeout(3500)
  await shot(page, `${vue}-${k}-arrivee-1`)
  const bell = page.locator(BELL).first()
  const r = { url: page.url(), bellVisible: await bell.isVisible().catch(() => false), tabs: {} }
  if (r.bellVisible) {
    r.badge = await bell.getAttribute('aria-label')
    r.bellBox = await bell.boundingBox()
    await bell.click(); await page.waitForTimeout(1200)
    await panneau(page)
    let i = 0
    for (const t of ['Activités', 'Échéances', 'Financier', 'Annonces']) {
      i++
      await onglet(page, t)
      await shot(page, `${vue}-${k}-cloche-${i}`)
      r.tabs[t] = await panneau(page)
    }
  }
  r.bodies = bodies
  r.log = { console: s.log.console, net: s.log.net }
  out[`${vue}-${k}`] = r
  dump('arrivee', out)
  await s.close()
  console.log('fini', vue, k, r.badge)
}
