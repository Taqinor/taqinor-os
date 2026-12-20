// TEMPORAIRE (lot 52, T3) — mesure ACAL890 après ACAL1347 (relevé) et tenirPoseLibre : temps jusqu'à « Enregistrer »
// actif, plus longue tâche (chargement, 10 s au repos, glissé), pire interaction d'un glissé. Imprime dans le log. Retiré après usage.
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

const ATTENTE = 900_000
const longuesDepuis = (page, t) => page.evaluate((t0) => window.__longues.filter((l) => l[0] >= t0), t)
const resume = (l) => `n=${l.length} max=${l.length ? Math.max(...l.map((x) => x[1])) : 0} ms somme=${l.reduce((s, x) => s + x[1], 0)} ms`
const mediane = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const log = (nb, m) => console.log(`[ZZL52P ${nb}] ${m}`)

const TAILLES = (process.env.ZZ_TAILLES || '500,2000,5000,10000').split(',').map(Number)
test.describe.configure({ timeout: 2_400_000 })
test.use({ viewport: { width: 1600, height: 1000 }, actionTimeout: 120_000 })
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
  test(`mesure atelier ${nb} modules`, async ({ page, context }) => {
    await carteRefusee(context)
    const id = (await calepinageN(page.request, nb)).id
    const t0 = Date.now()
    await page.goto(`/calepinage/${id}`)
    const barre = page.getByTestId('cal-barre-projet').getByTestId('cal-enregistrer-calepinage')
    const pret = barre.getByRole('button', { name: /Enregistrer le calepinage/ }).or(barre.getByTestId('cal-etat-enregistrement'))
    try { await pret.first().waitFor({ timeout: ATTENTE }); await test.expect(pret.first()).toBeEnabled({ timeout: ATTENTE }) } catch (e) {
      log(nb, `ECHEC « Enregistrer » non actif après ${((Date.now() - t0) / 1000).toFixed(1)} s : ${String(e).slice(0, 200)}`); return
    }
    log(nb, `Enregistrer actif en ${((Date.now() - t0) / 1000).toFixed(1)} s`)
    log(nb, `long tasks chargement : ${resume(await longuesDepuis(page, 0))}`)
    const repos = await page.evaluate(() => performance.now())
    await page.waitForTimeout(10_000)
    log(nb, `long tasks 10 s au repos (aucun geste) : ${resume(await longuesDepuis(page, repos))}`)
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
    const pires = []
    for (let passe = 0; passe < 3; passe += 1) {
      const sens = passe % 2 ? -1 : 1
      const x0 = cible.x + (passe % 2 ? 20 : 0)
      await page.evaluate(() => {
        window.__ev = []
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__ev.push(Math.round(e.duration)) })
          .observe({ type: 'event', durationThreshold: 16, buffered: false })
      })
      const debut = await page.evaluate(() => performance.now())
      const tg = Date.now()
      await page.mouse.move(x0, cible.y)
      await page.mouse.down()
      for (let i = 1; i <= 20; i += 1) await page.mouse.move(x0 + sens * i, cible.y)
      const note = await page.locator('#rp9-layout-note').innerText()
      await page.mouse.up()
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const ev = await page.evaluate(() => window.__ev)
      const pire = ev.length ? Math.max(...ev) : 0
      pires.push(pire)
      log(nb, `glissé passe ${passe + 1} : pire interaction ${pire} ms, geste ${Date.now() - tg} ms (mur), long tasks ${resume(await longuesDepuis(page, debut))}, note « ${note.slice(0, 80)} »`)
      await page.waitForTimeout(2000)
    }
    log(nb, `glissé : pire interaction médiane ${mediane(pires)} ms (${pires.join(' / ')})`)
  })
}
