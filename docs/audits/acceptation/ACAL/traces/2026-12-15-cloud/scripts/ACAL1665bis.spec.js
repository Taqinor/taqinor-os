import { test } from '@playwright/test'
import { writeFileSync } from 'fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT } from './_t1lib'
test('ACAL1665 bis explo', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T2b-1665', null, { gps_lat: '31.63', gps_lng: '-8.0', facture_ete: '600' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, id); await page.waitForTimeout(2000)
  const btns = () => page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.innerText.trim().slice(0, 40)).filter(Boolean))
  const r = { id }
  await cap(page, 'ACAL1665bis_0_ouverture'); r.b0 = await btns()
  const b = await page.locator('#rp9-map').boundingBox(); const cx = b.x + b.width / 2, cy = b.y + b.height / 2
  const pts = [[cx - 70, cy - 55], [cx + 70, cy - 55], [cx + 70, cy + 55], [cx - 70, cy + 55]]
  for (let i = 0; i < 3; i++) { await page.mouse.click(...pts[i]); await page.waitForTimeout(600) }
  await page.mouse.dblclick(...pts[3]); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1665bis_1_trace'); r.b1 = await btns()
  const CALAPI = (await import('./_t1lib')).CAL
  const doc = async () => { const l = await (await request.get(`${CALAPI}/calepinages/${id}/layout/`)).json(); return { zones: l.roof_layout?.zones?.length, n: (l.roof_layout?.zones || []).map(z => z.geometry?.panels?.length), cible: l.roof_layout?.neededPanels ?? l.roof_layout?.targetPanels ?? null, cles: Object.keys(l.roof_layout || {}) } }
  const bar = () => page.locator('[data-testid=cal-barre-projet]').innerText().then(t => t.replace(/\n+/g, ' | '))
  const carte = () => page.evaluate(() => { const t = document.querySelector('[data-testid=cal-coque]').innerText; return { lignes: t.split('\n').filter(l => /posés|cible|nécessaires|panneaux à poser|le plus|capacité|place/i.test(l)), carte: document.querySelector('[data-testid=acal-cible-estimee]')?.innerText ?? null, champ: [...document.querySelectorAll('input')].filter(i => /panneaux/i.test(i.closest('label')?.innerText || i.getAttribute('aria-label') || '')).map(i => i.value) } })
  r.etapeToit = (await page.getByTestId('cal-panneau-etape').innerText().catch(() => '')).slice(0, 200)
  r.enteteToit = await bar()
  await page.getByRole('button', { name: /Poser les panneaux/ }).click(); await page.waitForTimeout(3500)
  r.enteteApresPoser = await bar(); r.carteApresPoser = await carte(); await cap(page, 'ACAL1665bis_2_apres_poser')
  r.docApresPoser = await doc()
  await page.getByRole('button', { name: /Enregistrer le calepinage/ }).first().click(); await page.waitForTimeout(3500)
  r.enteteApresEnreg = await bar(); r.docApresEnreg = await doc()
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(4000)
  r.enteteRouvertGuide = await bar(); r.docRouvert = await doc()
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  r.enteteRouvertExpert = await bar(); r.carteRouvertExpert = await carte(); await cap(page, 'ACAL1665bis_3_rouvert_expert_panneaux')
  r.docFin = await doc()
  const ecrire = (await import('./_t1lib')).ecrire
  const fs = await import('fs'); let prev = {}; try { prev = JSON.parse(fs.readFileSync(`${OUT}/ACAL1665.json`, 'utf8')) } catch {}
  prev.reprise = { theme: 'clair', ...r }; ecrire('ACAL1665', prev)
})
