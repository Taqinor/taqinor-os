import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
test('2030b', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const f = rect({ W: 14, H: 9, n: 11, neededPanels: 11, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } })
  const a = await creerCal(request, 'P4-2030b', (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; return d }); R.cal = a
  await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  for (const id of ['rp9-chassis-rangs', 'rp9-need-input']) {
    const e = page.locator('#' + id); await e.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(800)
    R[id] = await e.evaluate((el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); const l = el.labels?.[0]; const lr = l?.getBoundingClientRect(); return { vis: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight, y: Math.round(r.y), h: Math.round(r.height), val: el.value, lab: l?.innerText, labVis: lr ? [Math.round(lr.y), Math.round(lr.height), getComputedStyle(l).position, getComputedStyle(l).display] : null, border: cs.border, rad: cs.borderRadius, minh: cs.minHeight, bg: cs.backgroundColor } }).catch((e) => String(e))
    await cap(page, 'ACAL2030_3_expert_' + id)
  }
  // champ du Guidé de référence : Toit > dimensions
  await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2000)
  R.guideChamp = await page.evaluate(() => [...document.querySelectorAll('.cal-toit-saisie, input.cal-toit-saisie')].slice(0, 2).map((e) => { const cs = getComputedStyle(e); return { cls: String(e.className).slice(0, 50), rad: cs.borderRadius, border: cs.border, h: e.getBoundingClientRect().height } }))
  R.guideChampAutre = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-panneau-etape] input')].slice(0, 3).map((e) => { const cs = getComputedStyle(e); return { id: e.id, cls: String(e.className).slice(0, 50), rad: cs.borderRadius, border: cs.border } }))
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(1500)
  R.guideToit = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-panneau-etape] input')].slice(0, 3).map((e) => { const cs = getComputedStyle(e); return { id: e.id, cls: String(e.className).slice(0, 50), rad: cs.borderRadius, border: cs.border, bg: cs.backgroundColor } }))
  ecrire('ACAL2030b', R)
})
