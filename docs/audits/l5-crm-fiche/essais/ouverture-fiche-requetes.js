// Requêtes à l'ouverture de la fiche en pleine page, API simulée, chaque réponse retardée de DELAI ms :
// les requêtes d'une même vague partent ensemble ; une vague de plus = une attente en série de plus.
const { chromium } = require('/opt/node22/lib/node_modules/playwright')
const BASE = 'http://localhost:5199'
const DELAI = 300
const jour = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10)
const LEAD = { id: 1, nom: 'Alpha', prenom: 'Exemple', societe: '', ville: 'Casablanca', telephone: '+212600000011', owner: 5, owner_nom: 'moi',
  stage: 'CONTACTED', devis: [], tags: '', perdu: false, is_archived: false, priorite: 'normale', canal: 'site_web', lock_version: 3,
  type_installation: 'residentiel', facture_hiver: 900, date_creation: `${jour(-20)}T10:00:00Z`, date_modification: `${jour(-1)}T10:00:00Z`,
  relance_date: jour(2), devis_auto: { ok: false, manques: [], message: '' } }
;(async () => {
  const b = await chromium.launch()
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } })
  const vues = []
  let t0 = null
  await page.route(/\/api\/(django|fastapi|ia)\//, async (route) => {
    const url = new URL(route.request().url())
    const p = url.pathname.replace(/^\/api\/django/, '')
    if (t0 === null) t0 = Date.now()
    vues.push({ t: Date.now() - t0, m: route.request().method(), p, q: url.search })
    await new Promise((r) => setTimeout(r, DELAI))
    const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
    if (p === '/auth/me/') return json({ id: 5, username: 'moi', menu_tier: 'responsable', permissions: ['crm_voir', 'crm_creer', 'crm_modifier', 'crm_export', 'crm_supprimer'], modules_desactives: [], is_staff: false })
    if (p === '/crm/leads/1/') return json(LEAD)
    if (p === '/crm/leads/') return json({ count: 1, next: null, previous: null, results: [LEAD] })
    return json(/(s|historique|journal)\/$/.test(p) && !/compteurs|stats|settings|parametres|progress|me\//.test(p) ? [] : {})
  })
  await page.addInitScript(() => { localStorage.setItem('access_token', 'x'); localStorage.setItem('token', 'x') })
  await page.goto(`${BASE}/crm/leads/1`)
  await page.waitForTimeout(9000)
  const titre = await page.title()
  const crm = vues.filter((v) => /^\/(crm|ventes|records|calepinage|customfields|visites)/.test(v.p))
  const cle = (v) => `${v.m} ${v.p}${v.q}`
  const compte = {}
  crm.forEach((v) => { compte[cle(v)] = (compte[cle(v)] || 0) + 1 })
  const tLead = vues.find((v) => v.p === '/crm/leads/1/')?.t ?? 0
  console.log('titre:', titre, '| total:', vues.length, '| métier:', crm.length, '| doublées:', Object.values(compte).filter((n) => n > 1).length)
  crm.forEach((v) => console.log(String(v.t - tLead).padStart(6), 'vague', Math.max(0, Math.round((v.t - tLead) / DELAI)), cle(v).slice(0, 110), compte[cle(v)] > 1 ? `  ×${compte[cle(v)]}` : ''))
  console.log('AUTRES:', vues.filter((v) => !crm.includes(v)).map((v) => `${v.t - tLead}:${v.p}`).join(' | ').slice(0, 1500))
  await page.screenshot({ path: __dirname + '/ouverture.png' })
  await b.close()
})()
