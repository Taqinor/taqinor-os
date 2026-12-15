import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const snip = (page) => page.evaluate(() => { const t = document.body.textContent; const out = []; const re = /Aucun module[^.]{0,220}|retrait de rive[^.]{0,120}|aucun anneau[^.]{0,80}|aucune surface posable[^.]{0,80}|Aucun panneau ne tient[^.]{0,200}/gi; let m; while ((m = re.exec(t))) out.push(m[0].trim()); return [...new Set(out)] })
const mkEdges = (W, H, edges) => { const f = rect({ W, H, n: 0, neededPanels: 2, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } }); return (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; delete d.optimisation; delete d.setbacksM; if (edges) d.zones[0].edges = edges; return d } }
test('ACAL1966bis', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { reprise: {} }; const R = r.reprise
  // (a) retraits PAR ARETE (donnees du calepinage : arêtes 0 et 2 à 1,6 m) -> anneau vide
  const a = await creerCal(request, 'T1bis-1966a', mkEdges(3, 1.5, [{ index: 0, type: 'egout', retraitM: 1.6 }, { index: 1, type: 'rive' }, { index: 2, type: 'faitage', retraitM: 1.6 }, { index: 3, type: 'rive' }]))
  R.a = { cal: a }; await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(3000)
  R.a.phrases = await snip(page); R.a.noteBesoin = await page.locator('#rp9-need-note').textContent().catch(() => 'absent')
  await page.locator('#rp9-need-plus').click({ force: true }).catch(() => {}); await page.waitForTimeout(2500)
  R.a.phrasesApresPlus = await snip(page); R.a.noteBesoin2 = await page.locator('#rp9-need-note').textContent().catch(() => 'absent')
  await page.locator('#rp9-need-note').scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1966bis_a_anneau_vide')
  // (b) bulle de la carte : retraits de rive saisis a 0,80
  const b = await creerCal(request, 'T1bis-1966b', mkEdges(3, 1.5, null))
  R.b = { cal: b }; await ouvrir(page, b.id, '?mode=expert'); await page.waitForTimeout(3000)
  const ids = ['#rp9-setback-lateral', '#rp9-setback-extremity', '#rp9-setback-parapet']
  for (const i of ids) { await page.locator(i).scrollIntoViewIfNeeded().catch(() => {}); await page.locator(i).fill('0.8'); await page.locator(i).press('Tab'); await page.waitForTimeout(1200) }
  await page.waitForTimeout(2500)
  R.b.champs = await Promise.all(ids.map((i) => page.locator(i).inputValue()))
  R.b.phrases = await snip(page)
  // localiser la bulle : element visible dont le texte contient "ne laisse"
  R.b.bulle = await page.evaluate(() => { const o = []; for (const e of document.querySelectorAll('*')) { if (e.children.length === 0 && /ne laisse/.test(e.textContent || '')) { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); o.push({ t: e.textContent.trim().slice(0, 160), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: cs.visibility + '/' + cs.display, id: e.id, cls: String(e.className).slice(0, 60) }) } } return o })
  R.b.champRect = await page.evaluate(() => { const r = document.querySelector('#rp9-setback-lateral').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } })
  await cap(page, 'ACAL1966bis_b_bulle_et_champ')
  ecrire('ACAL1966bis', r)
})
