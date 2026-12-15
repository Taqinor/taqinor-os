import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT } from './_e1lib'
const LAT = 33.5731, LNG = -7.5898
const coin = (x, y) => [LNG + x / (111320 * Math.cos(LAT * Math.PI / 180)), LAT + y / 111320]
const doc = (d) => {
  const z = d.zones[0]; const z2 = JSON.parse(JSON.stringify(d.zones[1] || d.zones[0]))
  d.poseSurfaces = []; d.pin = { lat: LAT, lng: LNG }
  Object.assign(z, { id: 'z1', label: 'Pan Sud', roofType: 'pitched', pitchDeg: 22, vertices: [coin(0, 0), coin(12.4, 0), coin(12.4, 4.3), coin(0, 4.3)], facingAzimuthDeg: 180, result: { annualKwh: 2450, annualMad: 3920 } })
  Object.assign(z2, { id: 'z2', label: 'Pan Nord', roofType: 'pitched', pitchDeg: 22, vertices: [coin(0, 4.3), coin(12.4, 4.3), coin(12.4, 8.6), coin(0, 8.6)], facingAzimuthDeg: 0, obstacles: [], result: { annualKwh: 1500, annualMad: 2400 } })
  delete z.pitchSource; delete z2.pitchSource; delete z.cotesReleve; delete z.pitchSuggestion
  z.geometry = { ...z.geometry, origin: coin(0, 0), panels: [], count: 0 }; z2.geometry = { ...(z2.geometry || {}), origin: coin(0, 4.3), panels: [], count: 0 }
  z.obstacles = []
  d.zones = [z, z2]; d.outline = [coin(0, 0), coin(12.4, 0), coin(12.4, 8.6), coin(0, 8.6)].map(([a, b]) => [b, a])
  d.activeAreaId = 'z1'; d.exclusionZones = []; d.measurements = []; d.environment = []; delete d.underlay; delete d.parcelle; d.reperesChantier = []
  return d
}
let ID = null
for (const theme of ['clair', 'sombre']) {
  test('1442 ' + theme, async ({ page, context, request }) => {
    test.setTimeout(400_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    if (theme === 'sombre') { await page.emulateMedia({ colorScheme: 'dark' }); await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} }) }
    await carteRefusee(context); await amorcer(page)
    if (!ID) ID = (await creerCal(request, 'E1-1442', doc)).id
    const err = await ouvrir(page, ID, '?mode=expert'); await page.waitForTimeout(3000)
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(4000)
    await cap(page, `ACAL1442-${theme}-1-toit`)
    const R = { ID, theme, err }
    R.mes = await page.evaluate(() => {
      const vw = innerWidth
      const pan = document.querySelector('[data-testid=cal-panneau-etape]') || document.body
      R0 = {}
      const boutons = [...document.querySelectorAll('button')].filter((b) => /arbre|haie|voisin|poteau|Tout effacer|Ajouter un obstacle|Verrou|Voir/i.test(b.innerText)).map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.trim().slice(0, 40), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), droite: Math.round(r.right) } })
      const env = document.querySelector('.rp9-env-panel'), lst = document.querySelector('.rp9-areas-list')
      const leaves = (root) => root ? [...root.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.innerText && e.innerText.trim() && e.getBoundingClientRect().width > 0) : []
      const ov = (root) => { const L = leaves(root).map((e) => ({ t: e.innerText.trim().slice(0, 30), r: e.getBoundingClientRect() })); const o = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i].r, b = L[j].r; const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 2 && h > 2) o.push([L[i].t, L[j].t, Math.round(w), Math.round(h)]) } return o }
      const acro = [...document.querySelectorAll('label, span, div')].find((e) => /Retrait d.acrotère/.test(e.innerText) && e.children.length < 3)
      return { boutons, envTexte: env && env.innerText.slice(0, 600), lstTexte: lst && lst.innerText.slice(0, 600), chevEnv: ov(env), chevLst: ov(lst), envRect: env && (({ x, y, width, right }) => ({ x, y, width, right }))(env.getBoundingClientRect()), lstRect: lst && (({ x, y, width, right }) => ({ x, y, width, right }))(lst.getBoundingClientRect()), vw, panTexte: pan.innerText.slice(0, 1500), acro: acro && acro.outerHTML.slice(0, 300) }
    })
    // défiler jusqu'aux éléments
    for (const [sel, nom] of [['.rp9-env-panel', '2-environnement'], ['.rp9-areas-list', '3-liste-pans']]) {
      const l = page.locator(sel).first()
      if (await l.count()) { await l.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(800); await cap(page, `ACAL1442-${theme}-${nom}`) }
    }
    writeFileSync(`${OUT}/ACAL1442-${theme}.json`, JSON.stringify(R, null, 2))
  })
}
