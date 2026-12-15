import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { API_DJANGO, lireJson, uniq, telephoneMobileUnique, sondeCarte } from './helpers'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL } from './_e1lib'
const ORIGINE = [-7.6, 33.5]; const D = (Math.PI / 180) * 6378137
const ll = (cx, cy) => [ORIGINE[0] + cx / (D * Math.cos(ORIGINE[1] * Math.PI / 180)), ORIGINE[1] + cy / D]
function doc(ex) {
  const z = ex.zones[0]; ex.zones = [z]
  const [W, H] = [12.857, 8]
  z.vertices = [ll(-W / 2, -H / 2), ll(W / 2, -H / 2), ll(W / 2, H / 2), ll(-W / 2, H / 2)]
  z.obstacles = []; delete z.geometry.solarAccess
  const x0 = -6.4285 + 0.5 + 0.6515
  const panels = Array.from({ length: 9 }, (_, i) => ({ cx: +(x0 + i * 1.303).toFixed(4), cy: 0, n: i + 1, rangee: 'A' }))
  z.geometry = { ...z.geometry, mode: 'free', origin: ORIGINE, count: 9, panels, poseManuelle: true, flush: true }
  z.neededPanels = 9; delete z.cotesReleve; delete z.pitchSuggestion
  ex.pin = { lat: ORIGINE[1], lng: ORIGINE[0] }; ex.activeAreaId = z.id
  return ex
}
test('584', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await context.addInitScript(sondeCarte); await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1600, height: 1000 })
  const out = { etapes: [] }
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('E1c584'), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800' } }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { data: { lead: lead.id, titre: uniq('E1c584') } }), 'cal')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`), 'ctx')
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`), 'layout')
  const ex = JSON.parse(readFileSync('/home/user/pile/backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json', 'utf8')).exemple
  await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, { headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: doc(ex) } }), 'ecriture')
  out.cal = cal.id
  out.err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1200)
  await page.locator('#rp9-layout-toggle').click(); await page.waitForTimeout(800)
  const sel = page.locator('#rp9-alignement-select')
  out.options = await sel.locator('option').allInnerTexts()
  await page.evaluate(() => { const m = window.__carte440(); m.fitBounds([[-7.6 - 0.00008, 33.5 - 0.00005], [-7.6 + 0.00008, 33.5 + 0.00005]], { padding: 20, duration: 0 }) }).catch(() => {})
  const lire = async () => { const l = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`), 'l'); const z = (l.roof_layout || l.layout || l).zones?.[0]; return z?.geometry?.panels?.map(p => p.cx) }
  const sauver = async () => { const b = page.getByRole('button', { name: /Enregistrer le calepinage/ }); if (await b.count()) { await b.click(); await page.waitForTimeout(2500) } }
  const cxs = (a) => a && { premier: a[0], dernier: a[a.length - 1], gaps: a.slice(1).map((v, i) => +(v - a[i]).toFixed(4)), n: a.length }
  out.etapes.push({ mode: 'depart', cx: cxs(await lire()) })
  for (const m of ['centre', 'droite', 'justifie', 'gauche']) {
    await sel.selectOption({ value: m }).catch(async () => { await sel.selectOption({ label: new RegExp(m.slice(0, 4), 'i') }) })
    await page.waitForTimeout(2000)
    const note = await page.locator('#rp9-alignement-note').innerText()
    await page.evaluate(() => document.getElementById('rp9-alignement-select').scrollIntoView({ block: 'center' }))
    await cap(page, 'ACAL584-' + m)
    await sauver()
    out.etapes.push({ mode: m, note, cx: cxs(await lire()) })
  }
  ecrire('ACAL584-mesures', out)
})
