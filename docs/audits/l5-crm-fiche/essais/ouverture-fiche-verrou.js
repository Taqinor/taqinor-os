// Quelle réponse retarde le départ de GET crm/leads/1 ? Une route lente (2 s) à la fois, les autres à 100 ms.
const { chromium } = require('/opt/node22/lib/node_modules/playwright')
const BASE = 'http://localhost:5198'
const LEAD = { id: 1, nom: 'Alpha', prenom: 'Exemple', telephone: '+212600000011', owner: 5, stage: 'CONTACTED', devis: [], tags: '', lock_version: 3 }
async function essai(b, lente) {
  const page = await b.newPage()
  let t0 = null; const vues = []
  await page.route(/\/api\/(django|fastapi|ia)\//, async (route) => {
    const url = new URL(route.request().url()); const p = url.pathname.replace(/^\/api\/django/, '')
    if (t0 === null) t0 = Date.now()
    const n = vues.filter((v) => v.p === p).length
    vues.push({ t: Date.now() - t0, p })
    await new Promise((r) => setTimeout(r, lente && p === lente.p && n === (lente.n ?? 0) ? 2000 : 100))
    const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
    if (p === '/auth/me/') return json({ id: 5, username: 'moi', menu_tier: 'responsable', permissions: ['crm_voir', 'crm_creer', 'crm_modifier'], modules_desactives: [], is_staff: false })
    if (p === '/crm/leads/1/') return json(LEAD)
    return json(/(s|historique|journal)\/$/.test(p) && !/compteurs|stats|settings|parametres|progress|me\//.test(p) ? [] : {})
  })
  await page.addInitScript(() => { localStorage.setItem('access_token', 'x'); localStorage.setItem('token', 'x') })
  await page.goto(`${BASE}/crm/leads/1`)
  await page.waitForTimeout(5500)
  const lead = vues.find((v) => v.p === '/crm/leads/1/')
  await page.close()
  return { lead: lead?.t ?? null, vues }
}
;(async () => {
  const b = await chromium.launch()
  const base = await essai(b, null)
  console.log('sans lenteur : lead à', base.lead, 'ms ;', base.vues.length, 'requêtes')
  const avant = [...new Set(base.vues.filter((v) => v.t < base.lead).map((v) => v.p))]
  for (const p of avant) for (const n of (p === '/auth/me/' ? [0, 1] : [0])) {
    const r = await essai(b, { p, n })
    console.log(String(r.lead).padStart(6), r.lead - base.lead > 1000 ? 'RETARDE' : '       ', p, n ? '(2e)' : '')
  }
  await b.close()
})()
