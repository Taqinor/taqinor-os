import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, rect, ecrire, CAL } from './_e2lib'
import { API_DJANGO, lireJson, uniq, telephoneMobileUnique } from '../helpers'
test('2023ra', async ({ page, request }) => {
  test.setTimeout(300_000)
  const r = {}
  await amorcer(page)
  // A : creerCal normal avec 6 panneaux
  const a = await creerCal(request, 'PR2023a', (ex) => { const d = rect({ W: 12, H: 8, n: 6, roofType: 'pitched', pitchDeg: 20 })(ex); delete d.poseSurfaces; return d })
  r.a = a
  const lec = async (k, id) => { const c = await lireJson(await request.get(`${CAL}/calepinages/${id}/design-context/`), 'ctx'); r[k] = r[k] || []; r[k].push({ t: Date.now(), chiffrage: c.chiffrage }) }
  for (let i = 0; i < 6; i++) { await lec('ctxA', a.id); await page.waitForTimeout(10000) }
  // B : lead + cal + layout SANS lire le design-context avant
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('PR2023b'), ville: 'Marrakech', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800' } }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { data: { lead: lead.id, titre: uniq('PR2023b') } }), 'cal')
  r.b = { id: cal.id, lead: lead.id }
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`), 'layout')
  const ex = JSON.parse(readFileSync('/home/user/pile/backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json', 'utf8')).exemple
  const d = rect({ W: 12, H: 8, n: 6, roofType: 'pitched', pitchDeg: 20 })(JSON.parse(JSON.stringify(ex))); delete d.poseSurfaces
  await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, { headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: d } }), 'ecriture')
  await lec('ctxB', cal.id); await page.waitForTimeout(3000); await lec('ctxB', cal.id); await page.waitForTimeout(20000); await lec('ctxB', cal.id)
  ecrire('ACAL2023ra', r)
})
