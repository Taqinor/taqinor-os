import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { API_DJANGO, lireJson, uniq, telephoneMobileUnique, sondeCarte } from './helpers'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL } from './_e1lib'
const ORIGINE = [-7.6, 33.5]; const D = (Math.PI / 180) * 6378137
const ll = (cx, cy) => [ORIGINE[0] + cx / (D * Math.cos(ORIGINE[1] * Math.PI / 180)), ORIGINE[1] + cy / D]
function doc(ex) {
  const z = ex.zones[0]; ex.zones = [z]
  const [W, H] = [20, 14]
  z.vertices = [ll(-W / 2, -H / 2), ll(W / 2, -H / 2), ll(W / 2, H / 2), ll(-W / 2, H / 2)]
  z.obstacles = [{ id: 'ob1', centerLng: ll(4, 3)[0], centerLat: ll(4, 3)[1], lengthM: 2.2, widthM: 2.2, type: 'climatiseur', heightM: 1.0, provenance: 'RELEVE' }]
  delete z.geometry.solarAccess
  const panels = Array.from({ length: 6 }, (_, i) => ({ cx: -6 + i * 2.5, cy: -4, n: i + 1, rangee: 'A' }))
  z.geometry = { ...z.geometry, mode: 'free', origin: ORIGINE, count: 6, panels, poseManuelle: true }
  z.neededPanels = 6; delete z.cotesReleve; delete z.pitchSuggestion
  ex.pin = { lat: ORIGINE[1], lng: ORIGINE[0] }; ex.activeAreaId = z.id
  return ex
}
test('551', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await context.addInitScript(sondeCarte); await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1600, height: 1000 })
  const out = {}
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('E1c551'), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800' } }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { data: { lead: lead.id, titre: uniq('E1c551') } }), 'cal')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`), 'ctx')
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`), 'layout')
  const ex = JSON.parse(readFileSync('/home/user/pile/backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json', 'utf8')).exemple
  await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, { headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: doc(ex) } }), 'ecriture')
  out.cal = cal.id
  const err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1200)
  await page.locator('#rp9-layout-toggle').click(); await page.waitForTimeout(800)
  await page.evaluate(() => document.getElementById('rp9-map').scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(500)
  await page.evaluate(() => { const m = window.__carte440(); const b = [[-7.6 - 0.0006, 33.5 - 0.0004], [-7.6 + 0.0006, 33.5 + 0.0004]]; m.fitBounds(b, { padding: 40, duration: 0 }) })
  await page.waitForTimeout(2500)
  const px = (cx, cy) => page.evaluate(([c]) => { const m = window.__carte440(); const p = m.project(c); const r = m.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y } }, [ll(cx, cy)])
  const etat = () => page.evaluate(() => {
    const m = window.__carte440(); const style = m.getStyle()
    const ly = (style.layers || []).filter((l) => /glisse|silhouette/i.test(l.id)).map((l) => ({ id: l.id, paint: l.paint, nfeat: (() => { try { const s = m.getSource(l.source); return s && s._data && s._data.features ? s._data.features.length : null } catch { return null } })() }))
    return { couches: ly, note: document.getElementById('rp9-layout-note')?.innerText, nPoses: document.getElementById('rp9-layout-panel')?.innerText.slice(0, 80) }
  })
  out.avant = await etat()
  const from = await px(-6, -4), to = await px(4, 3)
  out.from = from; out.to = to
  await cap(page, 'ACAL551-0-avant')
  await page.mouse.move(from.x, from.y); await page.mouse.up()
  out.essais = []
  const nat = () => page.evaluate(() => { const m = window.__carte440(); const src = m.getSource('rp9-glisse-silhouette'); const d = src && src.serialize ? src.serialize().data : null; return d && d.features ? d.features.map((f) => f.properties && f.properties.nature) : null })
  let k = 0
  for (const [cx, cy] of [[-8.9, -4], [-8.5, -4], [-8.0, -4], [-3.3, -4], [-2.8, -4], [-6.0, -5.2], [-6.0, -6.2]]) {
    const t = await px(cx, cy)
    await page.mouse.move(from.x, from.y); await page.mouse.down()
    for (let i = 1; i <= 10; i++) { await page.mouse.move(from.x + (t.x - from.x) * i / 10, from.y + (t.y - from.y) * i / 10); await page.waitForTimeout(50) }
    await page.waitForTimeout(400)
    const e = { cx, cy, note: await page.evaluate(() => document.getElementById('rp9-layout-note')?.innerText), nature: await nat() }
    if (e.nature && e.nature.includes('assouplie') || (e.nature && e.nature.some((x) => x && x !== 'dur'))) { await cap(page, `ACAL551-4-ambre-${k++}`) }
    await page.mouse.up(); await page.waitForTimeout(500)
    e.apres = await nat(); out.essais.push(e)
  }
  out.err = err
  ecrire('ACAL551-mesures-ambre', out)
})
