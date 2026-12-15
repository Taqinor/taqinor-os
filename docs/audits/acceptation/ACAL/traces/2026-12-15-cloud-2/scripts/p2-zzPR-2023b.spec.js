import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ecrire, cap, CAL } from './_e2lib'
import { API_DJANGO, lireJson, uniq, telephoneMobileUnique } from '../helpers'
const lire = (page) => page.evaluate(() => ({ txt: document.body.innerText, tuiles: document.querySelector('[data-testid=client-tuiles]')?.innerText ?? null, pertes: document.querySelector('[data-testid=client-mention-pertes]')?.innerText ?? null, sim: document.querySelector('[data-testid=client-mention-simulation]')?.innerText ?? null }))
test('2023rb', async ({ page, request }) => {
  test.setTimeout(300_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  // A : cal 32 / lead 31 (conception servie 4,26 kWc, pose 6 panneaux)
  await page.goto('/calepinage/32/client'); await page.waitForTimeout(6000)
  r.A = await lire(page); await cap(page, 'ACAL2023r_a_vueclient')
  const t = page.locator('[data-testid=client-tuiles]'); if (await t.count()) { await t.scrollIntoViewIfNeeded(); await t.screenshot({ path: '/home/user/sortie/p2/captures/ACAL2023r_a_tuiles.png' }) }
  await page.goto('/crm/leads/31'); await page.waitForTimeout(7000)
  r.fiche = await page.evaluate(() => { const e = [...document.querySelectorAll('*')].filter(x => /kWh\/an/.test(x.innerText || '') && x.innerText.length < 400); return e.slice(-3).map(x => x.innerText) })
  r.ficheKwhLignes = await page.evaluate(() => document.body.innerText.split('\n').filter(l => /kWh|kWc|Production|Conception/i.test(l)))
  const carte = page.getByText('Production', { exact: true }).first(); await carte.scrollIntoViewIfNeeded().catch(() => {})
  await cap(page, 'ACAL2023r_a_fiche_lead')
  // C : course contre le calcul
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('PR2023c'), ville: 'Marrakech', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800' } }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { data: { lead: lead.id, titre: uniq('PR2023c') } }), 'cal')
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`), 'layout')
  const ex = JSON.parse(readFileSync('/home/user/pile/backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json', 'utf8')).exemple
  const { rect } = await import('./_e2lib')
  const d = rect({ W: 12, H: 8, n: 6, roofType: 'pitched', pitchDeg: 20 })(JSON.parse(JSON.stringify(ex))); delete d.poseSurfaces
  await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, { headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: d } }), 'ecriture')
  r.C = { id: cal.id, lead: lead.id, t0: Date.now() }
  await page.goto(`/calepinage/${cal.id}/client`)
  r.Cs = []
  for (let i = 0; i < 8; i++) { const v = await lire(page); v.dt = Date.now() - r.C.t0; r.Cs.push(v); if (i < 3) await cap(page, `ACAL2023r_c_t${i}`); await page.waitForTimeout(1500) }
  ecrire('ACAL2023rb', r)
})
