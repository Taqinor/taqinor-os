import { readFileSync, writeFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { uniq, API_DJANGO, lireJson, telephoneMobileUnique } from '../helpers'
export const CAL = `${API_DJANGO}/calepinage`
export const OUT = '/tmp/claude-0/s/266761517275/scratchpad/sortie/traces'
const T = { timeout: 120_000 }
export async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    try {
      const reelle = await route.fetch(); const corps = await reelle.json()
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-t1', mapboxToken: null }
      await route.fulfill({ response: reelle, json: corps })
    } catch { /* fermé */ }
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (r) => r.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
}
export async function amorcer(page) {
  await page.goto('/apps'); await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible({ timeout: 30_000 })
}
// layout = fonction(exemple)->document, ou null (pas de toit)
export async function creerCal(request, prefixe, mkLayout, leadExtra = {}) {
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, { ...T,
    data: { nom: uniq(prefixe), ville: 'Marrakech', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800', ...leadExtra } }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { ...T, data: { lead: lead.id, titre: uniq(prefixe) } }), 'calepinage')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`, T), 'ctx')
  if (mkLayout) {
    const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`, T), 'layout')
    const ex = JSON.parse(readFileSync('/home/user/taqinor-os/backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json', 'utf8')).exemple
    const doc = mkLayout(JSON.parse(JSON.stringify(ex)))
    await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, { ...T, headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: doc } }), 'écriture layout')
  }
  return { id: cal.id, lead: lead.id }
}
export async function ouvrir(page, id, qs = '') {
  const erreurs = []
  page.on('pageerror', (e) => erreurs.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push('console: ' + m.text().slice(0, 200)) })
  await page.goto(`/calepinage/${id}${qs}`)
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
  await page.waitForLoadState('networkidle').catch(() => {})
  return erreurs
}
export const cap = (page, nom) => page.screenshot({ path: `${OUT}/captures/${nom}.png` })
export const ecrire = (nom, o) => writeFileSync(`${OUT}/${nom}.json`, JSON.stringify(o, null, 2))
export async function controles(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight
    return [...document.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')].filter((el) => {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw
    }).length
  })
}
const M = 111320
// Toit rectangulaire W x H m, coin SO en (lat,lng) ; n panneaux posés sur une ligne à partir de l'origine
export function rect({ W, H, lat = 31.63, lng = -8.0, roofType = 'pitched', pitchDeg = 22, pitch = { mode: 'degres', degres: 22 }, n = 0, id = 'z1', label = 'Pan Sud', neededPanels, extra = {} }) {
  const dl = H / M, dg = W / (M * Math.cos(lat * Math.PI / 180))
  const v = [[lng, lat], [lng + dg, lat], [lng + dg, lat + dl], [lng, lat + dl]]
  const panels = Array.from({ length: n }, (_, i) => ({ cx: 1 + (i % 6) * 1.2, cy: 1 + Math.floor(i / 6) * 2.4, n: i + 1, rangee: 'A' }))
  return (ex) => {
    const z = ex.zones[0]
    ex.zones = [z]
    Object.assign(z, { id, label, vertices: v, obstacles: [], roofType, pitchDeg, pitchSource: pitch, facingAzimuthDeg: 180, facingManual: false, neededPanels: neededPanels ?? n, neededAuto: false, ...extra })
    delete z.cotesReleve; delete z.pitchSuggestion
    z.edges = [{ index: 0, type: 'egout' }, { index: 1, type: 'rive' }, { index: 2, type: 'faitage' }, { index: 3, type: 'rive' }]
    z.geometry = { azimuthDeg: 180, tiltDeg: pitchDeg, family: 'south', flush: roofType === 'pitched', kwc: +(n * 0.72).toFixed(2), count: n, poseManuelle: true, origin: [lng, lat], panels, numerotation: { prefixe: 'PV', depart: 1, sens: 'ligne' } }
    z.result = { annualKwh: 1000 * n }
    ex.pin = { lat: lat + dl / 2, lng: lng + dg / 2 }
    ex.outline = v.map(([a, b]) => [b, a])
    ex.activeAreaId = id
    ex.exclusionZones = []; ex.environment = []; ex.measurements = []
    ex.result = { panels: n, kwc: +(n * 0.72).toFixed(2), annualKwh: 1000 * n }
    ex.horizonProfile = null; ex.shading12x24 = null
    return ex
  }
}
// T4bis : fusionne la clé reprise_t4bis dans le JSON existant (écrit par le script, même exécution que la trace)
export function ecrireReprise(nom, o) {
  let base = {}; try { base = JSON.parse(readFileSync(`${OUT}/${nom}.json`, 'utf8')) } catch {}
  base.reprise_t4bis = o; writeFileSync(`${OUT}/${nom}.json`, JSON.stringify(base, null, 2))
}
export async function creerCalVide(request, prefixe, leadExtra = {}) {
  return creerCal(request, prefixe, null, { ville: 'Casablanca', gps_lat: '33.5731', gps_lng: '-7.5898', ...leadExtra })
}
