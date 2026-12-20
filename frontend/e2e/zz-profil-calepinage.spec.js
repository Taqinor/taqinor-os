// TEMPORAIRE (lot 52) — profil CPU de l'atelier Calepinage à N modules (chargement jusqu'à « Enregistrer » actif,
// puis glissé). Imprime le top des fonctions dans le log. Retiré après usage.
import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { API_DJANGO, assurerSessionPage, lireJson, uniq, telephoneMobileUnique, sondeCarte } from './helpers'

const here = dirname(fileURLToPath(import.meta.url))
const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 120_000 }
const SCHEMA = join(here, '../../backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json')
const ORIGINE = [-7.6, 33.5]
const DEG2M = (Math.PI / 180) * 6378137
const versLngLat = (cx, cy) => [ORIGINE[0] + cx / (DEG2M * Math.cos((ORIGINE[1] * Math.PI) / 180)), ORIGINE[1] + cy / DEG2M]
const grille = (nb) => {
  const cols = nb === 500 ? 25 : Math.ceil(Math.sqrt(nb))
  const rows = Math.ceil(nb / cols)
  const [dx, dy] = [cols * 1.25 + 2.75, rows * 1.25 + 3]
  return { cols, rows, O: versLngLat(-dx, -dy), N: versLngLat(dx, dy),
    centre: (i) => [((i % cols) - (cols - 1) / 2) * 2.5, (Math.floor(i / cols) - (rows - 1) / 2) * 2.5] }
}
function documentN(nb) {
  const g = grille(nb)
  const doc = JSON.parse(readFileSync(SCHEMA, 'utf8')).exemple
  const zone = doc.zones[0]
  zone.vertices = [g.O, [g.N[0], g.O[1]], g.N, [g.O[0], g.N[1]]]
  zone.obstacles = []
  delete zone.geometry.solarAccess
  const rangee = (r) => (r < 26 ? String.fromCharCode(65 + r) : `R${r + 1}`)
  zone.geometry = { ...zone.geometry, mode: 'free', origin: ORIGINE, count: nb, panels: Array.from({ length: nb }, (_, i) => ({
    cx: g.centre(i)[0], cy: g.centre(i)[1], n: i + 1, rangee: rangee(Math.floor(i / g.cols)),
  })) }
  zone.neededPanels = nb
  return doc
}
async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal440', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}
async function calepinageN(request, nb) {
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, {
    ...T, data: { nom: uniq('L52 Profil'), ville: 'Casablanca', telephone: telephoneMobileUnique(),
      type_installation: 'residentiel', facture_hiver: '800' },
  }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { ...T, data: { lead: lead.id, titre: uniq('L52') } }), 'calepinage')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`, T), 'design-context')
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`, T), 'layout')
  await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, {
    ...T, headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: documentN(nb) },
  }), 'écriture du layout')
  return cal
}

const TOP = Number(process.env.PROFIL_TOP || 40)
function resumer(titre, profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]))
  const parent = new Map()
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id)
  const cle = (n) => {
    const f = n.callFrame
    const url = (f.url || '').split('/').pop().split('?')[0]
    return `${f.functionName || '(anonyme)'} ${url}:${f.lineNumber + 1}`
  }
  const propre = new Map(); const total = new Map(); const fichier = new Map()
  let tout = 0
  profile.samples.forEach((id, i) => {
    const dt = (profile.timeDeltas[i] || 0) / 1000
    tout += dt
    const n = byId.get(id)
    const k = cle(n)
    propre.set(k, (propre.get(k) || 0) + dt)
    const f = (n.callFrame.url || n.callFrame.functionName).split('/').pop().split('?')[0]
    fichier.set(f, (fichier.get(f) || 0) + dt)
    const vus = new Set()
    for (let cur = id; cur !== undefined; cur = parent.get(cur)) {
      const kk = cle(byId.get(cur))
      if (vus.has(kk)) continue
      vus.add(kk)
      total.set(kk, (total.get(kk) || 0) + dt)
    }
  })
  const fmt = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, v]) => `  ${v.toFixed(0).padStart(7)} ms  ${k}`).join('\n')
  console.log(`\n===== PROFIL ${titre} : ${tout.toFixed(0)} ms échantillonnés =====`)
  console.log(`--- temps PROPRE (top ${TOP})\n${fmt(propre)}`)
  console.log(`--- temps TOTAL inclusif (top ${TOP})\n${fmt(total)}`)
  console.log(`--- par fichier (propre)\n${fmt(fichier)}`)
}
async function metriques(cdp, titre) {
  const { metrics } = await cdp.send('Performance.getMetrics')
  const garder = ['Nodes', 'JSEventListeners', 'LayoutCount', 'RecalcStyleCount', 'LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration', 'TaskDuration', 'JSHeapUsedSize']
  console.log(`--- métriques ${titre} : ${metrics.filter((m) => garder.includes(m.name)).map((m) => `${m.name}=${Number(m.value.toFixed(3))}`).join(' ')}`)
}

const TAILLES = (process.env.PROFIL_TAILLES || '2000,500').split(',').map(Number)
test.describe.configure({ timeout: 1_800_000 })
test.use({ viewport: { width: 1600, height: 1000 }, actionTimeout: 60_000 })
test.beforeEach(async ({ page, context }) => {
  await context.addInitScript(sondeCarte)
  await context.addInitScript(() => {
    window.__longues = []
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longues.push([Math.round(e.startTime), Math.round(e.duration)]) })
        .observe({ type: 'longtask', buffered: true })
    } catch { /* rien */ }
  })
  await assurerSessionPage(page)
})

for (const nb of TAILLES) {
  test(`profil atelier ${nb} modules`, async ({ page, context }) => {
    await carteRefusee(context)
    const id = (await calepinageN(page.request, nb)).id
    await page.goto('/apps')
    const cdp = await context.newCDPSession(page)
    await cdp.send('Performance.enable')
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval', { interval: 1000 })
    await cdp.send('Profiler.start')
    const t0 = Date.now()
    await page.goto(`/calepinage/${id}`)
    const barre = page.getByTestId('cal-barre-projet').getByTestId('cal-enregistrer-calepinage')
    const pret = barre.getByRole('button', { name: /Enregistrer le calepinage/ }).or(barre.getByTestId('cal-etat-enregistrement'))
    let ok = true
    try { await pret.waitFor({ timeout: Number(process.env.PROFIL_ATTENTE || 300_000) }); await test.expect(pret).toBeEnabled({ timeout: 300_000 }) } catch (e) { ok = false; console.log(`attente échouée : ${String(e).slice(0, 300)}`) }
    console.log(`\n### ${nb} modules : prêt=${ok} en ${((Date.now() - t0) / 1000).toFixed(1)} s`)
    const { profile } = await cdp.send('Profiler.stop')
    await metriques(cdp, `${nb} chargement`)
    const longues = await page.evaluate(() => window.__longues)
    console.log(`--- long tasks ${nb} : n=${longues.length}, somme=${longues.reduce((s, l) => s + l[1], 0)} ms, top=${JSON.stringify([...longues].sort((a, b) => b[1] - a[1]).slice(0, 12))}`)
    resumer(`${nb} modules — chargement`, profile)
    if (!ok) return
    // Glissé (comme calepinage-perf.spec.js::mesurerGlisse), profilé.
    const { O, N, centre } = grille(nb)
    if (!(await page.getByTestId('cal-mode-expert').isChecked())) {
      await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
    }
    await page.locator('#rp9-layout-toggle').click()
    await page.evaluate(() => document.getElementById('rp9-map').scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(3000)
    await page.evaluate(() => window.__carte440().jumpTo({ pitch: 0, bearing: 0 }))
    await page.waitForTimeout(1000)
    const cible = await page.evaluate(([bornes, ll]) => {
      const m = window.__carte440()
      m.fitBounds(bornes, { padding: 60, duration: 0 })
      const [p, r] = [m.project(ll), m.getContainer().getBoundingClientRect()]
      return { x: r.left + p.x, y: r.top + p.y }
    }, [[O, N], versLngLat(...centre(nb - 1))])
    await page.waitForTimeout(1000)
    await page.evaluate(() => {
      window.__ev = []
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__ev.push([e.name, Math.round(e.duration), Math.round(e.processingEnd - e.processingStart)]) })
        .observe({ type: 'event', durationThreshold: 16, buffered: false })
    })
    await cdp.send('Profiler.start')
    await page.mouse.move(cible.x, cible.y)
    await page.mouse.down()
    for (let i = 1; i <= 20; i += 1) await page.mouse.move(cible.x + i, cible.y)
    await page.mouse.up()
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const glisse = (await cdp.send('Profiler.stop')).profile
    console.log(`--- événements glissé ${nb} (nom, durée, traitement) : ${JSON.stringify(await page.evaluate(() => window.__ev))}`)
    await metriques(cdp, `${nb} après glissé`)
    resumer(`${nb} modules — glissé`, glisse)
  })
}
