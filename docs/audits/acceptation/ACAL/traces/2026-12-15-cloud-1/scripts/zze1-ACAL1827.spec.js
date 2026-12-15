import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT } from './_e1lib'
import { MES } from './zze1-lib2'
const LAT = 33.5731, LNG = -7.5898
const coin = (x, y) => [LNG + x / (111320 * Math.cos(LAT * Math.PI / 180)), LAT + y / 111320]
const doc = (d) => {
  const z = d.zones[0]; const z2 = JSON.parse(JSON.stringify(d.zones[1] || d.zones[0]))
  d.poseSurfaces = []; d.pin = { lat: LAT, lng: LNG }
  Object.assign(z, { id: 'z1', label: 'Pan Sud', roofType: 'pitched', pitchDeg: 22, vertices: [coin(0, 0), coin(12.4, 0), coin(12.4, 4.3), coin(0, 4.3)], facingAzimuthDeg: 180 })
  Object.assign(z2, { id: 'z2', label: 'Pan Nord', roofType: 'pitched', pitchDeg: 22, vertices: [coin(0, 4.3), coin(12.4, 4.3), coin(12.4, 8.6), coin(0, 8.6)], facingAzimuthDeg: 0, obstacles: [] })
  delete z.pitchSource; delete z2.pitchSource; delete z.cotesReleve; delete z.pitchSuggestion
  z.geometry = { ...z.geometry, origin: coin(0, 0), panels: [], count: 0 }; z2.geometry = { ...(z2.geometry || {}), origin: coin(0, 4.3), panels: [], count: 0 }
  const ob = (id, x, y, L, W, h, type) => { const [lo, la] = coin(x, y); return { id, centerLng: lo, centerLat: la, lengthM: L, widthM: W, heightM: h, type, provenance: 'RELEVE' } }
  z.obstacles = [ob('o1', 8, 2, 0.6, 0.6, 1.2, 'cheminee'), ob('o2', 3, 2, 2.0, 1.2, 0.9, 'autre')]
  d.zones = [z, z2]; d.outline = [coin(0, 0), coin(12.4, 0), coin(12.4, 8.6), coin(0, 8.6)].map(([a, b]) => [b, a])
  d.activeAreaId = 'z1'; d.exclusionZones = []; d.measurements = []; d.environment = []; delete d.underlay; delete d.parcelle; d.reperesChantier = []
  return d
}
const LIRE = () => {
  const g = window.__el, b = window.__box, a = window.__anc, r = {}
  const pan = document.querySelector('[data-testid=cal-panneau-etape]') || document.body
  r.texte = pan.innerText.slice(0, 1400)
  const obs = g(/^Obstacles/, pan); r.entete = obs && window.__own(obs)
  r.enteteBoite = b(obs)
  const conf = g(/^Confirmer$/, pan), jne = g(/^Je ne la connais pas$/, pan)
  r.confirmer = b(conf); r.jeNeLaConnaisPas = b(jne)
  r.surUneLigne = conf && jne ? Math.abs(conf.getBoundingClientRect().y - jne.getBoundingClientRect().y) < 4 : null
  r.carte = b(a(g(/À confirmer/, pan), 200, 60)); r.pastille = b(g(/À confirmer/, pan))
  r.cadran = (() => { const c = a(conf, 100); const sv = c && [...c.parentElement.querySelectorAll('svg')].find((s) => s.getBoundingClientRect().width > 30); return sv ? b(sv) : null })()
  const champs = [...pan.querySelectorAll('input')].filter((i) => i.getBoundingClientRect().width > 0)
  r.champs = champs.map((i) => ({ valeur: i.value, ph: i.placeholder, aria: i.getAttribute('aria-label'), ...(({ l, h, rayon }) => ({ l, h, rayon }))(b(i.closest('label, div') && [...[i, i.parentElement, i.parentElement.parentElement]].find((x) => parseFloat(getComputedStyle(x).borderTopLeftRadius) > 0 && x.getBoundingClientRect().height >= 38) || i)) }))
  const m = g(/^m$/, pan); r.suffixe = b(m)
  r.lignesObstacles = [...pan.querySelectorAll('li, [data-testid*=obstacle]')].map((e) => e.innerText.replace(/\n/g, ' | ')).slice(0, 6)
  return r
}
test('1827', async ({ page, context, request }) => {
  test.setTimeout(300000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id } = await creerCal(request, 'E1-1827', doc)
  const err = await ouvrir(page, id); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(5000)
  await page.evaluate(MES)
  const reel = await page.evaluate(LIRE); reel.id = id; reel.etape = await page.locator('[data-testid=cal-panneau-etape]').innerText().then(t => t.slice(0, 40))
  await cap(page, 'ACAL1827-1-reel-toit-clair-1440x900')
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.route(/^https?:/, (r) => r.abort())
  await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Main.dc.html'); await p2.waitForTimeout(1500)
  await p2.evaluate(MES); const maq = await p2.evaluate(LIRE)
  await p2.screenshot({ path: OUT + '/captures/ACAL1827-2-maquette-v2-main.png' })
  // pan sélectionné : cliquer le pan Nord dans la liste si existe
  writeFileSync(OUT + '/ACAL1827-mesures.json', JSON.stringify({ reel, maquette: maq, err }, null, 2))
})
