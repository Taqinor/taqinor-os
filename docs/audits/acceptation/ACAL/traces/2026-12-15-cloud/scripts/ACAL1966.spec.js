import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const snip = (page) => page.evaluate(() => { const t = document.body.textContent; const out = []; const re = /Aucun module[^.]{0,200}|ne laisse[^.]{0,120}|aucun anneau[^.]{0,80}|Aucun panneau ne tient[^.]{0,200}|seuls \d+ tiennent[^.]{0,40}/gi; let m; while ((m = re.exec(t))) out.push(m[0].trim()); return [...new Set(out)] })
const val = (page, id) => page.locator(id).inputValue().catch(() => 'absent')
test('ACAL1966', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const mk = () => { const f = rect({ W: 3, H: 1.5, n: 0, neededPanels: 2, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } }); return (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; delete d.optimisation; delete d.setbacksM; return d } }
  const { id } = await creerCal(request, 'T1-1966', mk())
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, id, '?mode=expert')
  const r = { id, err, pas: {} }
  const ids = ['#rp9-setback-lateral', '#rp9-setback-extremity', '#rp9-setback-parapet', '#rp9-setback-joint']
  r.pas.retraitsDepart = {}; for (const i of ids) r.pas.retraitsDepart[i] = await val(page, i)
  r.pas.depart = await snip(page); await cap(page, 'ACAL1966_1_expert_depart')
  for (const i of ids.slice(0, 3)) { await page.locator(i).scrollIntoViewIfNeeded().catch(() => {}); await page.locator(i).fill('0.8').catch(() => {}); await page.locator(i).press('Tab').catch(() => {}); await page.waitForTimeout(1200) }
  await page.waitForTimeout(2500)
  r.pas.retraitsApres = {}; for (const i of ids) r.pas.retraitsApres[i] = await val(page, i)
  r.pas.apres = await snip(page); await cap(page, 'ACAL1966_2_expert_retrait08')
  r.pas.noteBesoin0 = await page.locator('#rp9-need-note').textContent().catch(() => 'absent')
  await page.locator('#rp9-need-plus').scrollIntoViewIfNeeded().catch(() => {}); await page.locator('#rp9-need-plus').click({ force: true }).catch((e) => { r.pas.plusErr = String(e).slice(0, 120) }); await page.waitForTimeout(2500)
  r.pas.needInput = await val(page, '#rp9-need-input'); r.pas.noteBesoin1 = await page.locator('#rp9-need-note').textContent().catch(() => 'absent'); r.pas.apres2 = await snip(page)
  await page.locator('#rp9-need-note').scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1966_2b_expert_besoin')
  // Guidé, étape Panneaux
  await page.getByText('Guidé', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click().catch(() => {}); await page.waitForTimeout(2500)
  r.pas.guidePanneaux = await snip(page); await cap(page, 'ACAL1966_3_guide_panneaux')
  ecrire('ACAL1966', r)
})
