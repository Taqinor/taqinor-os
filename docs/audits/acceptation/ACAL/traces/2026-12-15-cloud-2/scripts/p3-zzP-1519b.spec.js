import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
test('ACAL1519b', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'P3-1519b', (ex) => { const d = rect({ W: 22, H: 30, n: 13, neededPanels: 13 })(ex); delete d.poseSurfaces; return d })
  const r = { id, t: {} }
  for (const [w, h] of [[1440, 900], [1024, 800]]) {
    await page.setViewportSize({ width: w, height: h })
    await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
    await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
    await page.locator('#rp9-layout-toggle').scrollIntoViewIfNeeded(); await page.locator('#rp9-layout-toggle').click(); await page.waitForTimeout(1200)
    r.t[w] = await page.evaluate(() => {
      const box = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) } }
      const grp = (sel) => { const dl = document.querySelector(sel)?.closest('dl') ?? document.querySelector(sel); if (!dl) return null
        const cells = [...dl.children].map(c => ({ txt: c.innerText.replace(/\n/g, ' | '), ...box(c), dd: box(c.querySelector('dd')), dt: box(c.querySelector('dt')) }))
        const ov = []; for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) { const a = cells[i], b = cells[j]; if (a.l < b.r && b.l < a.r && a.t < b.t + b.h && b.t < a.t + a.h) ov.push([i, j]) }
        return { dl: box(dl), cells, chevauchements: ov } }
      const lab = [...document.querySelectorAll('.rp9-setbacks label')].map(l => { const i = l.querySelector('input'); const t = l.firstChild; return { txt: l.innerText.slice(0, 40), lab: box(l), input: i && box(i) } })
      return { bandeau: grp('#rp9-layout-count'), total: grp('#rp9-areas-total-panels'), retraits: lab }
    })
    await page.locator('#rp9-layout-count').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await cap(page, `ACAL1519_b${w}_bandeau`)
    await page.locator('#rp9-areas-total-panels').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await cap(page, `ACAL1519_b${w}_total`)
  }
  ecrire('ACAL1519b', r)
})
