// ACAL440 — Fluidité de l'atelier Calepinage : pire interaction pendant un glissé sur 500 modules.
// Complète `perf.test.ts` (coût pur, sans GPU) par une mesure réelle (Event Timing). Plafond :
// 200 ms en local ; sur un runner de CI le seuil « mauvais » de `vitals.js` (INP[1]), lu à la source.
// Fond de repli (comme acceptation/acal6.spec.js::carteRefusee) ; rien n'est écrit hors du calepinage jetable.
import { expect } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'
import { cpus } from 'node:os'
import { testSessionFraiche as test, API_DJANGO, assurerSessionPage, lireJson, uniq, telephoneMobileUnique, sondeCarte, repondreEnModifiant } from './helpers'
import { suivreCharge } from './chargeBanc'

const here = dirname(fileURLToPath(import.meta.url))
const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 120_000 }
const NB = 500
// ACAL890 — trois tailles mesurées UNE fois ; `CAL_PERF_ECRIRE=1` écrit la limite (jamais tapée à la main).
const TAILLES = [2000, 5000, 10000]
const LIMITE = join(here, 'calepinage-perf.limite.json')
const ECRIRE = process.env.CAL_PERF_ECRIRE === '1'
const SCHEMA = join(here, '../../backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json')
const [INP_BON, INP_MAUVAIS] = /INP:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]/
  .exec(readFileSync(join(here, '../src/lib/vitals.js'), 'utf8')).slice(1).map(Number)
const PLAFOND = process.env.CI ? INP_MAUVAIS : INP_BON
// Version mesurée (avant/après ACAL431 et ACAL433 : le runner rejoue la spec sur le code sans leurs deux commits).
const VERSION = process.env.ACAL440_VERSION || 'code courant'
// Épingle de l'exemple ; toit de 68 m × 56 m centré dessus, 25 × 20 modules au pas de 2,5 m (sans chevauchement
// quelle que soit l'orientation du module de 2 384 × 1 134 mm), posés VERBATIM en placement libre (PV30).
const ORIGINE = [-7.6, 33.5]
const DEG2M = (Math.PI / 180) * 6378137
const versLngLat = (cx, cy) => [ORIGINE[0] + cx / (DEG2M * Math.cos((ORIGINE[1] * Math.PI) / 180)), ORIGINE[1] + cy / DEG2M]
// ACAL890 — grille paramétrée : à 500 elle redonne EXACTEMENT 25 × 20 et le toit de 68 m × 56 m.
const grille = (nb) => {
  const cols = nb === NB ? 25 : Math.ceil(Math.sqrt(nb))
  const rows = Math.ceil(nb / cols)
  const [dx, dy] = [cols * 1.25 + 2.75, rows * 1.25 + 3]
  return { cols, rows, O: versLngLat(-dx, -dy), N: versLngLat(dx, dy),
    centre: (i) => [((i % cols) - (cols - 1) / 2) * 2.5, (Math.floor(i / cols) - (rows - 1) / 2) * 2.5] }
}
const NB_MESURES = 3
// ACAL890 c5 — Event Timing ne rapporte PAS le travail d'un `pointermove` (un ralentissement du geste laissait la spec verte).
// La sonde tourne dans le navigateur : un écouteur de CAPTURE sur `window` (le premier appelé) prend `performance.now()`, puis un
// message posté à soi-même (tâche suivante, donc après TOUS les écouteurs du `pointermove`) donne la durée du traitement.
// Seuls les mouvements bouton enfoncé (le glissé) comptent. `window.__acal440pm` reçoit une durée en ms par `pointermove`.
function installerSondePointermove() {
  window.__acal440pm = []
  const debuts = []
  const canal = new MessageChannel()
  canal.port1.onmessage = () => { window.__acal440pm.push(Math.round(performance.now() - debuts.shift())) }
  window.addEventListener('pointermove', (e) => {
    if (!e.buttons) return
    debuts.push(performance.now())
    canal.port2.postMessage(0)
  }, { capture: true, passive: true })
}
const mediane = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const nombreLu = (nb) => new RegExp(`(^|\\D)${String(nb).replace(/\B(?=(\d{3})+(?!\d))/g, '[\\s\\u00a0\\u202f]?')} panneaux reposés à l['’]identique`)

test.describe.configure({ timeout: 600_000 })
test.use({ viewport: { width: 1600, height: 1000 }, actionTimeout: 60_000 })
test.beforeEach(async ({ page, context }) => {
  await context.addInitScript(sondeCarte)
  await assurerSessionPage(page)
})

// ACAL1347 — la charge du banc est écrite AVEC chaque mesure (charge moyenne sur 1 min rapportée aux cœurs) : une
// pire interaction au-dessus du plafond sur un poste chargé se lit comme telle, jamais comme un verdict sur le code.
const lireCharge = suivreCharge()
const chargeBanc = () => lireCharge().texte
// K3 — sur un poste dont la charge est inconnue, une durée ne tranche rien : le cas saute en le disant. La CI juge toujours.
const jugerSiChargeConnue = (quoi) => test.skip(!process.env.CI && !lireCharge().connue, `${quoi} — mesure consignée, non jugée (${chargeBanc()})`)

/** Une image de la carte SANS aucun geste (médiane de 9, pixel relu : le dessin est fini). Une interaction attend l'image en cours, puis la
 *  suivante : sans carte graphique (rendu logiciel), ces deux images font l'essentiel de la mesure. */
const imageSeule = (page) => page.evaluate(async () => {
  const m = window.__carte440()
  const gl = m.getCanvas().getContext('webgl2') || m.getCanvas().getContext('webgl')
  const durees = []
  for (let i = 0; i < 9; i += 1) {
    const debut = performance.now()
    const rendue = new Promise((fini) => { m.once('render', fini) })
    m.triggerRepaint()
    await rendue
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    durees.push(performance.now() - debut)
  }
  const infos = gl.getExtension('WEBGL_debug_renderer_info')
  return `image seule ${Math.round(durees.sort((a, b) => a - b)[4])} ms, rendu « ${gl.getParameter(infos ? infos.UNMASKED_RENDERER_WEBGL : gl.RENDERER)} »`
})

function consigner(nom, valeur, cible) {
  const ligne = `${nom} = ${valeur} ms (${cible} ; ${chargeBanc()})`
  test.info().annotations.push({ type: 'budget', description: ligne })
  console.log(`[ACAL440] ${ligne}`)
}

/** Document de 500 modules : l'`exemple` du schéma, sommets élargis (lng/lat autour de l'épingle), `geometry.panels` à 500. */
function documentA500(nb = NB) {
  const g = grille(nb)
  const doc = JSON.parse(readFileSync(SCHEMA, 'utf8')).exemple
  const zone = doc.zones[0]
  zone.vertices = [g.O, [g.N[0], g.O[1]], g.N, [g.O[0], g.N[1]]]
  zone.obstacles = []
  delete zone.geometry.solarAccess // l'accès solaire de l'exemple ne vaut que pour ses 2 modules
  const rangee = (r) => (r < 26 ? String.fromCharCode(65 + r) : `R${r + 1}`)
  zone.geometry = { ...zone.geometry, mode: 'free', origin: ORIGINE, count: nb, panels: Array.from({ length: nb }, (_, i) => ({
    cx: g.centre(i)[0], cy: g.centre(i)[1], n: i + 1, rangee: rangee(Math.floor(i / g.cols)),
  })) }
  zone.neededPanels = nb
  // ACAL1347 — le second pan de l'exemple est en MÈTRES, refusé depuis ACAL2167 (plus de 10 hectares) : en lng/lat.
  doc.zones[1] = { ...doc.zones[1], vertices: doc.zones[1].vertices.map(([x, y]) => versLngLat(x, y)) }
  return doc
}

async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    await repondreEnModifiant(route, (corps) => {
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal440', mapboxToken: null }
    })
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

async function calepinageA500(request, nb = NB) {
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, {
    ...T,
    data: { nom: uniq('ACAL440 Perf'), ville: 'Casablanca', telephone: telephoneMobileUnique(),
      type_installation: 'residentiel', facture_hiver: '800' },
  }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, {
    ...T, data: { lead: lead.id, titre: uniq('ACAL440') },
  }), 'calepinage')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`, T), 'design-context (amorce)')
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`, T), 'layout')
  await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, {
    ...T, headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: documentA500(nb) },
  }), 'écriture du layout')
  return cal
}

async function mesurerGlisse(page, id, nb = NB) {
  const { O, N, centre } = grille(nb)
  await page.goto(`/calepinage/${id}`)
  // Atelier prêt : le bouton (calepinage neuf ou modifié) OU l'état « ✓ Enregistré … » (rien n'a changé : plus de bouton).
  // ACAL1286 — cherchés dans le bandeau du projet (coque).
  const barre = page.getByTestId('cal-barre-projet').getByTestId('cal-enregistrer-calepinage')
  await expect(barre.getByRole('button', { name: /Enregistrer le calepinage/ }).or(barre.getByTestId('cal-etat-enregistrement')))
    .toBeEnabled({ timeout: 240_000 })
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
  // Lot 90 (ACAL1347) — les panneaux du document se lisent sur la note de la disposition (« 500 panneaux reposés à l'identique »). La note
  // du besoin parle de la cible et de la grille automatique (400) ; sans cible au calepinage, elle ne dit plus « 500 posés ».
  await expect(page.locator('#rp9-layout-note'), `${nb} panneaux du document reposés avant la mesure`).toContainText(nombreLu(nb), T)
  console.log(`[ACAL440-diag] barre de résumé : « ${await page.getByTestId('cal-resume-panneaux').innerText()} »`)
  // « Déplacer les panneaux » : hors mode disposition, `beginLayoutDrag` refuse et le glissé déplacerait la CARTE.
  // Coque (22/11) : les contrôles du constructeur (`#rp9-layout-*`, `#rp9-need-*`, `#rp9-results`, rangées sous
  // la carte) sont ceux du mode EXPERT (« Avancé » en guidé est une feuille à part, sans eux).
  if (!(await page.getByTestId('cal-mode-expert').isChecked())) {
    await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
  }
  const bascule = page.locator('#rp9-layout-toggle')
  await bascule.click()
  await expect(bascule).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => document.getElementById('rp9-map').scrollIntoView({ block: 'center' }))
  await expect(page.locator('#rp9-map')).toBeInViewport({ ratio: 0.9 })
  // ACAL1347 — au rechargement l'atelier peut rouvrir la carte inclinée (vue 3D, 58°) et y rester : la mesure se fait vue de
  // dessus. On attend la carte immobile (deux lectures de suite), on la remet à plat par la carte, puis on le vérifie.
  let immobile = 0
  await expect.poll(() => page.evaluate(() => { const m = window.__carte440(); return !!m && !m.isMoving() })
    .then((ok) => { immobile = ok ? immobile + 1 : 0; return immobile }), { intervals: [500], timeout: 30_000, message: 'carte immobile' }).toBeGreaterThanOrEqual(2)
  await page.evaluate(() => window.__carte440().jumpTo({ pitch: 0, bearing: 0 }))
  await expect.poll(() => page.evaluate(() => { const m = window.__carte440(); return !!m && m.getPitch() < 0.5 && !m.isMoving() }),
    { timeout: 30_000, message: 'vue de dessus, carte immobile' }).toBe(true)
  // Le dernier module (coin nord-est) : son pixel par la projection de la carte, après cadrage du toit entier.
  // L53 — tant que la carte n'est pas touchée, la coque recadre le toit (usePlanALEntreeDEtape : 0 / 1,5 / 4 / 8 s après
  // l'entrée de l'étape) et le moteur au `idle` suivant (`cadrerToit`) : le cadrage du test était écrasé, le geste tombait hors
  // des panneaux. Le test touche la carte comme l'utilisateur, puis recadre jusqu'à un `idle` sans recadrage.
  await page.locator('#rp9-map').dispatchEvent('pointerdown')
  let cible
  await expect(async () => {
    cible = await page.evaluate(async ([bornes, ll]) => {
      const m = window.__carte440()
      m.fitBounds(bornes, { padding: 60, duration: 0 })
      const [p, r, c, z] = [m.project(ll), m.getContainer().getBoundingClientRect(), m.getCenter(), m.getZoom()]
      await new Promise((ok) => { m.once('idle', ok); m.triggerRepaint() })
      const stable = m.getCenter().lng === c.lng && m.getCenter().lat === c.lat && m.getZoom() === z
      return { x: r.left + p.x, y: r.top + p.y, centre: [c.lng, c.lat], stable, dedans: p.x > 0 && p.y > 0 && p.x < r.width && p.y < r.height }
    }, [[O, N], versLngLat(...centre(nb - 1))])
    expect(cible.stable, 'cadrage du test intact après un idle de la carte').toBe(true)
  }).toPass({ timeout: 60_000 })
  expect(cible.dedans, 'le module visé est dans la carte').toBe(true)
  await page.evaluate(() => {
    window.__acal440 = []
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__acal440.push(Math.round(e.duration)) })
      .observe({ type: 'event', durationThreshold: 16, buffered: false })
  })
  await page.evaluate(installerSondePointermove)
  await page.mouse.move(cible.x, cible.y)
  await page.mouse.down()
  for (let i = 1; i <= 20; i += 1) await page.mouse.move(cible.x + i, cible.y)
  const note = await page.locator('#rp9-layout-note').innerText()
  await page.mouse.up()
  // Event Timing publie ses entrées au prochain rendu : on attend deux frames, pas un délai fixe.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const apres = await page.evaluate(() => { const c = window.__carte440().getCenter(); return [c.lng, c.lat] })
  expect(note, 'aperçu du glissé d’un PANNEAU (note du mode disposition)').toMatch(/Relâchez pour poser|Ici :/)
  expect(apres, 'la carte n’a pas bougé : le geste a glissé un panneau, pas la vue').toEqual(cible.centre)
  const durees = await page.evaluate(() => window.__acal440)
  // ACAL890 c5 — le glissé compte aussi pour le traitement de ses `pointermove`, chronométré dans la page (sonde ci-dessus).
  const mouvements = await page.evaluate(() => window.__acal440pm)
  expect(mouvements.length, 'la sonde a chronométré les 20 pointermove du glissé').toBeGreaterThanOrEqual(20)
  return Math.max(0, ...durees, ...mouvements)
}

// ACAL890 c5 — garde de la sonde, sans atelier : un écouteur `pointermove` ralenti (mutant « ralentir pointermove ») doit
// sortir en durée mesurée, un écouteur rapide non. Les durées sont lues dans la page, jamais attendues par un délai fixe.
test('ACAL890: la sonde de glissé voit un pointermove ralenti', async ({ page }) => {
  await page.setContent('<div id="zone" style="width:300px;height:300px"></div>')
  await page.evaluate(installerSondePointermove)
  const glisser = async () => {
    await page.mouse.move(50, 50)
    await page.mouse.down()
    for (let i = 1; i <= 5; i += 1) await page.mouse.move(50 + i, 50)
    await page.mouse.up()
    return page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.__acal440pm.slice())))))
  }
  const rapide = await glisser()
  expect(rapide.length, 'cinq pointermove chronométrés').toBe(5)
  expect(Math.max(...rapide), 'écouteur rapide : sous 100 ms').toBeLessThan(100)
  await page.evaluate(() => {
    window.__acal440pm.length = 0
    document.addEventListener('pointermove', () => { const t = performance.now(); while (performance.now() - t < 150) { /* pointermove ralenti */ } })
  })
  const lent = await glisser()
  expect(Math.max(...lent), 'écouteur de 150 ms par pointermove : la sonde le voit').toBeGreaterThanOrEqual(150)
})

test('ACAL440: glissé de panneaux sur 500 modules — pire interaction sous le plafond', async ({ page, context }) => {
  await carteRefusee(context)
  // ACAL1347 — trois mesures sur le même calepinage (rechargé à chaque fois) ; la MÉDIANE est comparée au plafond
  // et reportée avec les trois valeurs : une mesure isolée sur un poste chargé ne tranche rien.
  const id = (await calepinageA500(page.request)).id
  const mesures = []
  for (let i = 0; i < NB_MESURES; i += 1) mesures.push(await mesurerGlisse(page, id))
  const pire = mediane(mesures)
  const image = await imageSeule(page)
  consigner(`Atelier 500 modules (${VERSION}) — pire interaction, médiane de ${NB_MESURES} (${mesures.join(' / ')} ; ${image})`, pire,
    `plafond ${PLAFOND} ms, ${process.env.CI ? 'CI = seuil mauvais' : 'local = seuil bon'} de vitals.js`)
  jugerSiChargeConnue(`${pire} ms pour ${NB} modules`)
  expect(pire, `la médiane des pires interactions (${mesures.join(', ')} ms ; ${chargeBanc()}) reste sous le plafond ; ${image}`).toBeLessThanOrEqual(PLAFOND)
  // ACAL1758 — la limite MESURÉE (calepinage-perf.limite.json) : un glissé plus lent qu'elle échoue en la nommant.
  const tracee = existsSync(LIMITE) ? JSON.parse(readFileSync(LIMITE, 'utf8')).mesures.find((m) => m.modules === NB) : null
  if (tracee) expect(pire, `${NB} modules : médiane ${pire} ms (${mesures.join(', ')} ; ${chargeBanc()}), au-dessus de la limite ${tracee.limite_ms} ms de calepinage-perf.limite.json`)
    .toBeLessThanOrEqual(tracee.limite_ms)
})

test('ACAL440: mode bas de gamme (deviceMemory 4) — mesure consignée sans plafond', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { get: () => 4 }))
  await carteRefusee(context)
  const pire = await mesurerGlisse(page, (await calepinageA500(page.request)).id)
  consigner(`Atelier 500 modules (${VERSION}), deviceMemory 4 — pire interaction`, pire, 'sans plafond')
})

// ACAL890 — la limite publiée est une MESURE datée : `CAL_PERF_ECRIRE=1` l'écrit, sinon chaque taille déjà
// tracée ne doit pas devenir plus lente que sa trace committée (le fichier ne baisse qu'à la main).
test('ACAL890: trois tailles (2 000, 5 000, 10 000 modules) — limite mesurée', async ({ page, context }) => {
  test.setTimeout(3_600_000)
  // Une limite jamais relevée n'est pas une régression : le cas saute, en disant quoi lancer.
  test.skip(!ECRIRE && !(existsSync(LIMITE) && JSON.parse(readFileSync(LIMITE, 'utf8')).mesures.some((m) => TAILLES.includes(m.modules))),
    'calepinage-perf.limite.json absent ou sans les tailles de ce cas : lancer une fois '
    + '`gh workflow run calepinage-perf-limite.yml -f marge_pct=<marge>`, puis committer le JSON de son artefact')
  // ACAL1758 — la marge est CHOISIE par l'orchestrateur à la mesure et écrite dans le fichier : aucun défaut tapé ici.
  const marge = Number(process.env.CAL_PERF_MARGE_PCT)
  if (ECRIRE) expect(Number.isFinite(marge) && marge >= 0, 'CAL_PERF_MARGE_PCT (marge en %, ex. 25) est requis avec CAL_PERF_ECRIRE=1').toBe(true)
  const trace = ECRIRE ? null : JSON.parse(readFileSync(LIMITE, 'utf8'))
  await carteRefusee(context)
  const mesures = []
  const chargeAvant = chargeBanc()
  for (const nb of TAILLES) {
    if (!ECRIRE && !trace?.mesures.some((m) => m.modules === nb)) continue // taille jamais tracée : rien à comparer
    const id = (await calepinageA500(page.request, nb)).id
    const passes = []
    for (let i = 0; i < NB_MESURES; i += 1) passes.push(await mesurerGlisse(page, id, nb))
    const pire = mediane(passes)
    consigner(`Atelier ${nb} modules (${VERSION}) — pire interaction, médiane de ${NB_MESURES} (${passes.join(' / ')})`, pire, `seuil ${PLAFOND} ms`)
    mesures.push({ modules: nb, passes_ms: passes, inp_ms: pire, limite_ms: ECRIRE ? Math.ceil(pire * (1 + marge / 100)) : undefined })
    const tracee = trace?.mesures.find((m) => m.modules === nb)
    if (tracee) jugerSiChargeConnue(`${pire} ms pour ${nb} modules, limite ${tracee.limite_ms} ms`)
    if (tracee) expect(pire, `${nb} modules : médiane ${pire} ms (${passes.join(', ')} ; ${chargeBanc()}), au-dessus de la limite ${tracee.limite_ms} ms de calepinage-perf.limite.json`)
      .toBeLessThanOrEqual(tracee.limite_ms)
  }
  if (!ECRIRE) return
  // Lot 90 — les autres tailles déjà tracées (500, ACAL440) et les mesures locales restent : l'écriture ne remplace que les siennes.
  const avant = existsSync(LIMITE) ? JSON.parse(readFileSync(LIMITE, 'utf8')) : {}
  const toutes = [...(avant.mesures ?? []).filter((m) => !TAILLES.includes(m.modules)), ...mesures].sort((a, b) => a.modules - b.modules)
  // La limite publiée se juge au seuil de la CI, où la spec la rejoue, quel que soit le poste qui mesure.
  const sous = toutes.filter((m) => m.inp_ms <= INP_MAUVAIS).map((m) => m.modules)
  writeFileSync(LIMITE, `${JSON.stringify({
    date: new Date().toISOString().slice(0, 10),
    commit: execSync('git rev-parse --short HEAD', { cwd: here }).toString().trim(),
    seuil_ms: INP_MAUVAIS,
    seuil_source: 'vitals.js INP[1] (CI = seuil mauvais)',
    marge_pct: marge,
    // Où la mesure a été prise : une limite lue sans son banc passerait pour celle du runner de CI.
    banc: { lieu: process.env.CAL_PERF_BANC || (process.env.GITHUB_ACTIONS ? 'runner GitHub' : 'non précisé'), coeurs: cpus().length, avant: chargeAvant, apres: chargeBanc(), tailles: TAILLES },
    mesures: toutes,
    limite_modules: sous.length ? Math.max(...sous) : null,
    limite_source: `mesures : la plus grande taille sous ${INP_MAUVAIS} ms`,
    ...(avant.note_500 || avant.note ? { note_500: avant.note_500 ?? avant.note } : {}),
    ...(avant.mesures_locales_sans_gpu ? { mesures_locales_sans_gpu: avant.mesures_locales_sans_gpu } : {}),
  }, null, 2)}\n`)
})
