import { test } from '@playwright/test'
import { amorcer, ecrire, ouvrir, carteRefusee, creerCal } from './_e2lib'
test.use({ hasTouch: true })
const TAILLES = [[390, 664], [820, 1180]]
for (const [W, H] of TAILLES) {
  test(`1272 ${W}x${H}`, async ({ page, context, request }) => {
    test.setTimeout(300_000)
    const R = { W, H, taps: [] }
    await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: W, height: H })
    const cal = await creerCal(request, 'P1-trace', null); R.cal = cal
    R.err = await ouvrir(page, cal.id, '?mode=guide'); await page.waitForTimeout(2500)
    const S = (n) => page.screenshot({ path: `/home/user/sortie/p1/captures/ACAL1272_${W}_${n}.png` })
    const mapRect = () => page.evaluate(() => { const m = document.querySelector('.maplibregl-map, .mapboxgl-map, #rp9-map, canvas.maplibregl-canvas'); const e = m && (m.closest('.maplibregl-map') || m); const r = e && e.getBoundingClientRect(); return r && { l: r.left, t: r.top, r: r.right, b: r.bottom, cls: e.className } })
    R.map = await mapRect()
    for (let z = 0; z < 16; z++) { await page.getByRole('button', { name: 'Zoomer', exact: true }).tap(); await page.waitForTimeout(350) }
    await page.waitForTimeout(800); await S('zoom')
    const pts = async () => page.evaluate(() => { const f = document.getElementById('rp9-finish'), u = document.getElementById('rp9-undo-point'); const m = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); const lh = parseFloat(cs.lineHeight) || 16; return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom), lignes: Math.round((r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh), nowrap: cs.whiteSpace, hidden: e.hidden, disabled: e.disabled, vis: r.width > 0 } }; return { finish: m(f), undo: m(u), status: document.getElementById('rp9-status')?.innerText, scrollX: scrollX, iw: innerWidth } })
    const mr = R.map
    const hautVis = await page.evaluate(() => { const sh = [...document.querySelectorAll('[data-testid=cal-panneau-etape]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 50); return sh.length ? sh[0].top : null })
    R.hautPanneau = hautVis
    const cv = await page.evaluate(() => { const r = document.querySelector('canvas.maplibregl-canvas').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } })
    R.canvas = cv
    const libre = async (x, y0, y1) => page.evaluate(([x, y0, y1]) => { for (let y = y0; y > y1; y -= 4) { const e = document.elementFromPoint(x, y); if (e && e.tagName === 'CANVAS') return y } return null }, [x, y0, y1])
    const bottomVis = Math.min(cv.b, hautVis && W < 500 ? hautVis : cv.b, H)
    R.bottomVis = bottomVis
    const xs = W < 500 ? [90, 200, 300] : [200, 300, 400]
    const yBas = await libre(xs[0], bottomVis - 2, cv.t + 100)
    R.yBas = yBas; R.distanceDuBasDeLaCarte = yBas == null ? null : Math.round(bottomVis - yBas)
    const yh = W < 500 ? 330 : 500
    const points = [[xs[0], yh], [xs[2], yh], [xs[2], yh + (W < 500 ? 60 : 150)], [xs[0], yBas]]
    let i = 0
    for (let [x, y] of points) {
      i++
      if (i === 4) { const yb = await libre(xs[0], bottomVis - 2, cv.t + 100); R.yBas4 = yb; R.distanceDuBas4 = yb == null ? null : Math.round(bottomVis - yb); y = yb }
      const el = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.tagName + '.' + String(e.className).slice(0, 50) + '#' + e.id) }, [x, y])
      await page.touchscreen.tap(x, y); await page.waitForTimeout(900)
      const st = await pts(); R.taps.push({ i, x: Math.round(x), y: Math.round(y), sous_le_doigt: el, ...st })
      await S(`tap${i}`)
    }
    R.final = await pts()
    // verifs de taille
    ecrire(`ACAL1272_${W}`, R)
  })
}
