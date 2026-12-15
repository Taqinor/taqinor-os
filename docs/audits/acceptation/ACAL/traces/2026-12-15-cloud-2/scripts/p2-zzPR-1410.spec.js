import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire } from './_e2lib'
test('1410r', async ({ page, request }) => {
  test.setTimeout(240_000)
  const r = {}; const cons = []
  page.on('console', m => { if (m.type() === 'error') cons.push(m.text().slice(0, 200)) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const a = await creerCal(request, 'PR1410', () => ({ schemaVersion: 1 })); r.cal = a
  const mesure = () => page.evaluate(() => { const s = document.querySelector('#rp9-search'); const f = document.querySelector('#rp9-address'); const rr = e => e ? (({ width, height }) => ({ width, height }))(e.getBoundingClientRect()) : null; return { display: s ? getComputedStyle(s).display : null, searchBox: rr(s), champBox: rr(f), sansToit: document.querySelector('.cal-coque')?.getAttribute('data-sans-toit'), pans: document.body.innerText.match(/Pans\s*\n?\s*\d+/)?.[0], url: location.href, bulle: document.body.innerText.match(/(Localisez|Fermez|Cliquez|coin)[^\n]*/)?.[0] } })
  await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  r.avant = await mesure(); await cap(page, 'ACAL1410r_1_avant')
  const box = await page.locator('#rp9-map').boundingBox(); r.box = box
  const pts = [[200, 300], [560, 300], [560, 520], [200, 520]].map(([dx, dy]) => ({ x: box.x + dx, y: box.y + dy }))
  for (let i = 0; i < pts.length; i++) { await page.mouse.click(pts[i].x, pts[i].y); await page.waitForTimeout(500); r['pt' + (i + 1)] = await mesure() }
  await cap(page, 'ACAL1410r_2_4points')
  r.finish = await page.locator('#rp9-finish').count()
  await page.mouse.dblclick(pts[3].x, pts[3].y)
  await page.waitForTimeout(2000)
  r.apres = await mesure(); await cap(page, 'ACAL1410r_3_contour_ferme')
  r.cons = cons; ecrire('ACAL1410r', r)
})
