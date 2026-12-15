import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { API_DJANGO, lireJson, uniq, telephoneMobileUnique, sondeCarte } from './helpers'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL } from './_e1lib'
const ORIGINE = [-7.6, 33.5]; const D = (Math.PI / 180) * 6378137
const ll = (cx, cy) => [ORIGINE[0] + cx / (D * Math.cos(ORIGINE[1] * Math.PI / 180)), ORIGINE[1] + cy / D]
function doc(ex) {
  const z = ex.zones[0]; ex.zones = [z]
  const [W, H] = [20, 10]
  z.vertices = [ll(-W / 2, -H / 2), ll(W / 2, -H / 2), ll(W / 2, H / 2), ll(-W / 2, H / 2)]
  z.obstacles = []; z.roofType = 'flat'; z.pitchDeg = 0
  z.pitchSource = { mode: 'plat' }; delete z.pitchSuggestion
  const panels = Array.from({ length: 12 }, (_, i) => ({ cx: -6.9 + i * 1.15, cy: 0, n: i + 1, rangee: 'A' }))
  z.geometry = { azimuthDeg: 180, tiltDeg: 15, family: 'south', flush: false, kwc: 8.64, mode: 'free', origin: ORIGINE, count: 12, panels, poseManuelle: true }
  z.neededPanels = 12; delete z.cotesReleve
  ex.pin = { lat: ORIGINE[1], lng: ORIGINE[0] }; ex.activeAreaId = z.id
  return ex
}
test('579', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await context.addInitScript(sondeCarte); await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1600, height: 1000 })
  const out = {}
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('E1c579'), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800' } }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { data: { lead: lead.id, titre: uniq('E1c579') } }), 'cal')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`), 'ctx')
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`), 'layout')
  const ex = JSON.parse(readFileSync('/home/user/pile/backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json', 'utf8')).exemple
  await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, { headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: doc(ex) } }), 'ecriture')
  out.cal = cal.id
  out.err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(1500)
  out.btns = await page.evaluate(() => [...document.querySelectorAll('button')].map(b => (b.innerText||b.ariaLabel||'').trim()).filter(t => /3D|Vue|Plan/.test(t)))
  out.testids = await page.evaluate(() => [...document.querySelectorAll('[data-testid*="vue"],[data-testid*="3d"]')].map(e => e.dataset.testid))
  ecrire('ACAL579-mesures', out)
  await page.getByTestId('cal-onglet-3d').scrollIntoViewIfNeeded(); await page.getByTestId('cal-onglet-3d').click(); await page.waitForTimeout(5000); await page.getByTestId('cal-vue-face-panneaux').click().catch(()=>{}); await page.waitForTimeout(3000)
  out.gl = await page.evaluate(() => { const k = document.createElement('canvas'); return !!(k.getContext('webgl2') || k.getContext('webgl')) })
  await page.evaluate(() => document.querySelector('[data-testid=cal-onglets-vue]').scrollIntoView({block:'start'})); await page.waitForTimeout(800); await page.mouse.move(640,480); for (let i=0;i<1;i++){ await page.mouse.wheel(0,-200); await page.waitForTimeout(300) } await page.waitForTimeout(1500); await cap(page, 'ACAL579-1-3d-sans-portee')
  // champ portée
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1200)
  await page.locator('#rp9-layout-toggle').click().catch(() => {}); await page.waitForTimeout(800)
  await page.evaluate(() => document.getElementById('rp9-portee')?.scrollIntoView({block:'center'})); out.hidden = await page.evaluate(() => { const h=document.getElementById('rp9-layout-panel'); return h ? { hidden: h.hidden, disp: getComputedStyle(h).display, open: document.getElementById('rp9-portee')?.open } : null }); await cap(page, 'ACAL579-1b-panneaux')
  out.champ = await page.locator('#rp9-portee-valeur').count()
  if (out.champ) {
    if (!(await page.locator('#rp9-portee').evaluate(e => e.open))) await page.locator('#rp9-portee summary').click()
    await page.locator('#rp9-portee-valeur').fill(process.env.PV||'2,7'); await page.locator('#rp9-portee-source').fill(process.env.PS||'Note de calcul'); await page.locator('#rp9-portee-source').blur()
    await page.waitForTimeout(2000); out.err2 = await page.locator('#rp9-portee-erreur').innerText()
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(1500)
    await page.getByTestId('cal-onglet-3d').scrollIntoViewIfNeeded(); await page.getByTestId('cal-onglet-3d').click(); await page.waitForTimeout(4000); await page.getByTestId('cal-vue-face-panneaux').click().catch(()=>{}); await page.waitForTimeout(2500)
    await page.mouse.move(640,480); for (let i=0;i<1;i++){ await page.mouse.wheel(0,-200); await page.waitForTimeout(300) } await page.waitForTimeout(1500)
    await cap(page, 'ACAL579-'+(process.env.TAG||'2-3d-portee-2-7'))
    await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1500); out.apres = await page.evaluate(() => document.getElementById('rp9-layout-panel')?.innerText.match(/\d+\s*\n?PANNEAUX POS/i)?.[0])
  }
  ecrire('ACAL579-mesures', out)
})
