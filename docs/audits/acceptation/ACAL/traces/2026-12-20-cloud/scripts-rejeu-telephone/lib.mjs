// Bibliothèque commune du relecteur B (lot 62). Lecture seule sur le dépôt ; écrit seulement dans out-B.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const require = createRequire('/tmp/claude-0/s/247262319513/scratchpad/wt62/frontend/package.json')
export const pw = require('playwright')
export const OUT = '/tmp/claude-0/s/247262319513/scratchpad/l62/out-B'
export const CAP = `${OUT}/captures`
export const WT = '/tmp/claude-0/s/247262319513/scratchpad/wt62'
export const BASE = 'http://localhost:4173'
export const API = '/api/django'
export const CAL = `${API}/calepinage`
export const COMPTES = { demo: { username: 'demo_admin', password: 'Demo@2026!' }, full: { username: 'demo_admin_full', password: 'DemoFull@2026!' } }
mkdirSync(CAP, { recursive: true })
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const lancer = (o = {}) => pw.chromium.launch({ executablePath: '/opt/pw-browsers/chromium_headless_shell', ...o })
export async function login(request, compte = COMPTES.demo) {
  for (let i = 0; i < 12; i++) {
    const r = await request.post(`${BASE}${API}/token/`, { data: compte })
    if (r.status() === 200) return
    if (r.status() !== 429) throw new Error(`login ${r.status()} ${await r.text()}`)
    await sleep(10_000)
  }
  throw new Error('login 429 persistant')
}
export async function j(res, quoi) {
  const t = await res.text()
  if (!res.ok()) throw new Error(`${quoi}: HTTP ${res.status()} ${t.slice(0, 300)}`)
  try { return JSON.parse(t) } catch { return t }
}
export const uniq = (p) => `${p} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
export const tel = () => `06${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`
const LAT = 33.5, LNG = -7.6
export const exemple = () => JSON.parse(readFileSync(`${WT}/backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json`, 'utf8')).exemple
// Copie de calepinage-maquettes.banc.js::documentDuBanc, avec un nombre de modules paramétrable.
export function documentDuBanc({ variante = 'releve', nPanneaux = 12, module = null, pente = 24, toit = null } = {}) {
  const doc = JSON.parse(JSON.stringify(exemple()))
  doc.poseSurfaces = []
  doc.pin = { lat: LAT, lng: LNG }
  doc.horizonProfile = { source: 'saisie', points: [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => ({ azimuthDeg: a, heightDeg: [2, 3, 6, 4, 1, 3, 8, 3][i] })), hauteurMaxDeg: 8 }
  doc.zones = [doc.zones[0]]
  const zone = doc.zones[0]
  const dLat = 1 / 111_320, dLng = dLat / Math.cos((LAT * Math.PI) / 180)
  const coin = (x, y) => [LNG + x * dLng, LAT + y * dLat]
  zone.vertices = [coin(0, 0), coin(12.4, 0), coin(12.4, 8.6), coin(0, 8.6)]
  doc.outline = [...zone.vertices].map(([lng, lat]) => [lat, lng])
  zone.obstacles = (zone.obstacles || []).map((o) => { const [centerLng, centerLat] = coin(Number(o.centerLng) || 0, Number(o.centerLat) || 0); return { ...o, centerLng, centerLat } })
  doc.exclusionZones = (doc.exclusionZones || []).map((z) => ({ ...z, vertices: z.vertices.map(([x, y]) => coin(x, y)) }))
  doc.measurements = (doc.measurements || []).map((m) => ({ ...m, points: m.points.map(([x, y]) => coin(x, y)) }))
  delete doc.underlay; delete doc.parcelle
  doc.reperesChantier = []
  doc.activeAreaId = zone.id
  const modules = []
  const cols = nPanneaux <= 12 ? 6 : 10
  for (let i = 0; i < nPanneaux; i++) { const r = Math.floor(i / cols), c = i % cols; modules.push({ n: i + 1, cx: 1.15 * c + 1.0, cy: 2.2 * r + 1.4, rangee: String.fromCharCode(65 + r) }) }
  zone.geometry = { ...zone.geometry, origin: coin(0, 0), panels: modules, count: modules.length }
  zone.neededPanels = modules.length
  if (module) {
    const wc = Number((String(module.libelle).match(/(\d{3})\s*W/) || [])[1]) || doc.modules[0].pmaxWc
    doc.modules = [{ ...doc.modules[0], id: `produit-${module.id}`, produitId: module.id, libelle: module.libelle, pmaxWc: wc, source: 'catalogue' }]
    zone.geometry.moduleId = doc.modules[0].id; zone.geometry.moduleChoisi = true
  }
  if (variante === 'releve') { zone.pitchDeg = pente; zone.roofType = 'pitched'; zone.pitchSource = { mode: 'degres', degres: pente, provenance: 'telephone' } }
  else if (variante === 'plat') { zone.pitchDeg = 0; zone.roofType = 'flat'; delete zone.pitchSource }
  else { zone.pitchDeg = 22; delete zone.pitchSource }
  if (toit) zone.roofMaterial = toit
  zone.geometry.tiltDeg = zone.pitchDeg
  return doc
}
export async function nouveauCalepinage(request, { titre = 'B62', doc = null } = {}) {
  const lead = await j(await request.post(`${BASE}${API}/crm/leads/`, { data: { nom: uniq(`B62 ${titre}`), ville: 'Casablanca', telephone: tel(), type_installation: 'residentiel', facture_hiver: '900', gps_lat: LAT.toFixed(6), gps_lng: LNG.toFixed(6) } }), 'lead')
  const cal = await j(await request.post(`${BASE}${CAL}/calepinages/`, { data: { lead: lead.id, titre: uniq(`B62 ${titre}`) } }), 'calepinage')
  await j(await request.get(`${BASE}${CAL}/calepinages/${cal.id}/design-context/`), 'design-context')
  if (doc) await ecrireLayout(request, cal.id, doc)
  return { calId: cal.id, leadId: lead.id }
}
export async function ecrireLayout(request, id, doc) {
  const lu = await j(await request.get(`${BASE}${CAL}/calepinages/${id}/layout/`), 'layout')
  return j(await request.post(`${BASE}${CAL}/calepinages/${id}/layout/`, { headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: doc } }), 'écriture layout')
}
export async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    try { const r = await route.fetch(); const c = await r.json(); c.carte = { ...(c.carte || {}), available: true, maptilerKey: 'cle-factice-relecteurB', mapboxToken: null }; await route.fulfill({ response: r, json: c }) } catch {}
  })
  await context.route(/\/ventes\/roof-config\//, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ maptilerKey: 'cle-factice-relecteurB', mapboxToken: null }) }))
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
}
// Capteurs simulés (Chromium) : window.__capteur = {alpha,beta,gamma,webkitCompassHeading}
export const scriptCapteurs = () => {
  window.__capteur = null
  // Permission accordée, comme `calepinage-horizon-telephone.spec.js` (Chromium émulé expose requestPermission, sans accord).
  try { if (window.DeviceOrientationEvent) window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted') } catch {}
  setInterval(() => {
    const c = window.__capteur
    if (!c) return
    for (const type of ['deviceorientationabsolute', 'deviceorientation']) {
      const e = new Event(type)
      Object.assign(e, { alpha: c.alpha ?? 0, beta: c.beta ?? 0, gamma: c.gamma ?? 0, absolute: true })
      if (c.webkitCompassHeading != null) e.webkitCompassHeading = c.webkitCompassHeading
      window.dispatchEvent(e)
    }
  }, 50)
}
export function writeJson(name, obj) { writeFileSync(`${OUT}/run/${name}`, JSON.stringify(obj, null, 2)) }
// Mesure d'un élément : boîte, police, couleurs, rayon, ombre.
export async function mesure(page, sel) {
  return page.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel)]
    return els.map((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); const pl = document.createRange(); pl.selectNodeContents(el); const lignes = new Set([...pl.getClientRects()].map((l) => Math.round(l.top))).size
      return { sel, texte: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 140), x: Math.round(r.left), y: Math.round(r.top), l: Math.round(r.width), h: Math.round(r.height), fs: s.fontSize, fw: s.fontWeight, color: s.color, bg: s.backgroundColor, bgi: s.backgroundImage.slice(0, 80), radius: s.borderRadius, shadow: s.boxShadow.slice(0, 80), border: s.border, visible: r.width > 0 && r.height > 0 && s.visibility !== 'hidden', lignes } })
  }, sel)
}
export async function cibles(page) {
  return page.evaluate(() => [...document.querySelectorAll('button, a, input, select, textarea, [role=button], [role=slider], label[for]')].map((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return { tag: el.tagName, tid: el.dataset.testid || el.id || '', type: el.type || '', texte: (el.innerText || el.getAttribute('aria-label') || el.value || '').trim().slice(0, 60), l: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top), vis: r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' } }).filter((c) => c.vis))
}
