// TEMPORAIRE (lot 53, lane A) — profil des appels serializeLayout par appelant (10 s au repos, pendant un glissé, après) et
// pire interaction d'un glissé de 500 modules (ACAL1347). Imprime dans le log. Retiré après usage.
// Nouveau fichier car : mesure temporaire du lot 53 (lane A), retirée dans un commit séparé, jamais lancée par la CI.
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
    ...T, data: { nom: uniq('L53A Profil'), ville: 'Casablanca', telephone: telephoneMobileUnique(),
      type_installation: 'residentiel', facture_hiver: '800' },
  }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { ...T, data: { lead: lead.id, titre: uniq('L53A') } }), 'calepinage')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`, T), 'design-context')
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`, T), 'layout')
  await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, {
    ...T, headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: documentN(nb) },
  }), 'écriture du layout')
  return cal
}


const ATTENTE = 900_000
const PROFIL = process.env.ZZ_PROFIL === '1'
const PASSES = Number(process.env.ZZ_PASSES || '5')
const longuesDepuis = (page, t) => page.evaluate((t0) => window.__longues.filter((l) => l[0] >= t0), t)
const resume = (l) => `n=${l.length} max=${l.length ? Math.max(...l.map((x) => x[1])) : 0} ms somme=${l.reduce((s, x) => s + x[1], 0)} ms`
const mediane = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const log = (nb, m) => console.log(`[ZZL53A ${nb}] ${m}`)

// ── Profil : CPU (temps par appelant) + couverture précise (nombre d'appels par fonction appelante) ──
const sources = new Map()
async function source(page, url) {
  if (!sources.has(url)) sources.set(url, await (await page.request.get(url)).text().catch(() => ''))
  return sources.get(url)
}
function offsetDe(txt, ligne, col) {
  let o = 0
  for (let i = 0; i < ligne; i += 1) o = txt.indexOf('\n', o) + 1
  return o + col
}
async function debutPhase(cdp) {
  await cdp.send('Profiler.start')
  await cdp.send('Profiler.takePreciseCoverage') // remet les compteurs à zéro
}
async function finPhase(page, cdp, nb, phase) {
  const { result } = await cdp.send('Profiler.takePreciseCoverage')
  const { profile } = await cdp.send('Profiler.stop')
  const parId = new Map(profile.nodes.map((n) => [n.id, n]))
  const parent = new Map()
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id)
  const propre = new Map()
  for (let i = 0; i < profile.samples.length; i += 1) {
    const d = (profile.timeDeltas[i + 1] ?? 0) / 1000
    propre.set(profile.samples[i], (propre.get(profile.samples[i]) || 0) + d)
  }
  const total = (id) => (propre.get(id) || 0) + (parId.get(id).children || []).reduce((s, c) => s + total(c), 0)
  const estSerialize = (n) => n.callFrame.functionName === 'serializeLayout'
  const ancetreSerialize = (id) => { for (let p = parent.get(id); p != null; p = parent.get(p)) if (estSerialize(parId.get(p))) return true; return false }
  const groupes = new Map()
  for (const n of profile.nodes) {
    if (!estSerialize(n) || ancetreSerialize(n.id)) continue
    const p = parId.get(parent.get(n.id))
    const gp = parId.get(parent.get(p?.id))
    const cf = p?.callFrame ?? {}
    const chaine = []
    for (let a = parent.get(gp?.id); a != null && chaine.length < 4; a = parent.get(a)) chaine.push(parId.get(a).callFrame.functionName || '(anonyme)')
    const cle = `${cf.functionName || '(anonyme)'}@${(cf.url || '').split('/').pop()}:${cf.lineNumber}:${cf.columnNumber} < ${gp?.callFrame?.functionName || '(anonyme)'} < ${chaine.join(' < ')}`
    const g = groupes.get(cle) ?? { ms: 0, cf }
    g.ms += total(n.id)
    groupes.set(cle, g)
  }
  let somme = 0
  for (const [cle, g] of groupes) {
    somme += g.ms
    const txt = g.cf.url ? await source(page, g.cf.url) : ''
    const off = txt ? offsetDe(txt, g.cf.lineNumber, g.cf.columnNumber) : -1
    let appels = '?'
    const script = result.find((r) => r.url === g.cf.url)
    if (script && off >= 0) {
      let meilleur = null
      for (const f of script.functions) {
        const r0 = f.ranges[0]
        if (r0.startOffset <= off && off < r0.endOffset && (!meilleur || r0.endOffset - r0.startOffset < meilleur.endOffset - meilleur.startOffset)) meilleur = r0
      }
      if (meilleur) appels = meilleur.count
    }
    const extrait = off >= 0 ? txt.slice(Math.max(0, off - 40), off + 80).replace(/\s+/g, ' ') : ''
    log(nb, `${phase} | appelant ${cle} | appels=${appels} | temps serializeLayout ${g.ms.toFixed(0)} ms | « ${extrait} »`)
  }
  const parFonction = new Map()
  for (const [id, ms] of propre) {
    const cf = parId.get(id).callFrame
    const k = `${cf.functionName || '(anonyme)'}@${(cf.url || '').split('/').pop()}:${cf.lineNumber}`
    parFonction.set(k, (parFonction.get(k) || 0) + ms)
  }
  const top = [...parFonction].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, ms]) => `${k}=${ms.toFixed(0)}`)
  log(nb, `${phase} | temps propre le plus lourd (ms) : ${top.join(' ; ')}`)
  const compte = result.flatMap((r) => r.functions.filter((f) => f.functionName === 'serializeLayout')
    .map((f) => `${r.url.split('/').pop()}@${f.ranges[0].startOffset}=${f.ranges[0].count}`))
  log(nb, `${phase} | TOTAL serializeLayout ${somme.toFixed(0)} ms ; compteurs des fonctions serializeLayout : ${compte.join(' ; ') || 'aucune'}`)
}

const TAILLES = (process.env.ZZ_TAILLES || '500').split(',').map(Number)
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
    log(nb, `Enregistrer actif en ${((Date.now() - t0) / 1000).toFixed(1)} s ; profil=${PROFIL}`)
    let cdp = null
    if (PROFIL) {
      cdp = await context.newCDPSession(page)
      await cdp.send('Profiler.enable')
      await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
      await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false })
    }
    await page.waitForTimeout(3000)
    if (cdp) await debutPhase(cdp)
    const repos = await page.evaluate(() => performance.now())
    await page.waitForTimeout(10_000)
    log(nb, `long tasks 10 s au repos (aucun geste) : ${resume(await longuesDepuis(page, repos))}`)
    if (cdp) await finPhase(page, cdp, nb, 'REPOS 10 s')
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
    await page.waitForTimeout(12_000) // la fenêtre de 10 s des gestes ci-dessus se ferme avant les passes
    const pires = []
    for (let passe = 0; passe < PASSES; passe += 1) {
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
      await page.evaluate(() => {
        window.__evts = {}
        const noter = (ou) => (e) => {
          const k = `${ou}:${e.type}${e.type === 'pointermove' ? `(buttons=${e.buttons},${e.pointerType})` : ''}${e.type === 'pointerdown' ? `(${e.pointerType},cible=${e.target?.id || e.target?.tagName})` : ''}`
          window.__evts[k] = (window.__evts[k] || 0) + 1
        }
        for (const nom of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'keydown', 'touchstart', 'input', 'change', 'paste', 'drop', 'blur', 'lostpointercapture']) {
          window.addEventListener(nom, noter('window'), { capture: true })
          document.addEventListener(nom, noter('document'), { capture: true })
        }
      })
      await page.mouse.down()
      await page.mouse.move(x0 + sens, cible.y) // le glissé est engagé (pointeur enfoncé qui a bougé)
      if (cdp && passe === 0) await debutPhase(cdp)
      for (let i = 2; i <= 20; i += 1) {
        await page.mouse.move(x0 + sens * i, cible.y)
        if (cdp && passe === 0) await page.waitForTimeout(100) // glissé tenu ~2 s : les minuteries ont le temps de tirer
      }
      if (cdp && passe === 0) await finPhase(page, cdp, nb, 'PENDANT LE GLISSÉ (bouton enfoncé)')
      const note = await page.locator('#rp9-layout-note').innerText()
      if (passe === 0) log(nb, `événements pendant le glissé : ${JSON.stringify(await page.evaluate(() => window.__evts))}`)
      if (cdp && passe === 0) await debutPhase(cdp)
      await page.mouse.up()
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const ev = await page.evaluate(() => window.__ev)
      const pire = ev.length ? Math.max(...ev) : 0
      pires.push(pire)
      log(nb, `glissé passe ${passe + 1} : pire interaction ${pire} ms, geste ${Date.now() - tg} ms (mur), long tasks ${resume(await longuesDepuis(page, debut))}, note « ${note.slice(0, 80)} »`)
      if (cdp && passe === 0) {
        await page.waitForTimeout(3000)
        await finPhase(page, cdp, nb, 'APRÈS LE RELÂCHEMENT (3 s)')
        log(nb, `résumé après le glissé : « ${await page.getByTestId('cal-resume-atelier').first().innerText().catch(() => 'absent')} »`)
      }
      await page.waitForTimeout(2000)
    }
    const pire = Math.max(...pires)
    log(nb, `glissé : pire interaction médiane ${mediane(pires)} ms, pire ${pire} ms (${pires.join(' / ')}) ; plafond 200 ms`)
  })
}
