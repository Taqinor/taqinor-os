import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
test('ACAL1643', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 22, H: 30, n: 13, neededPanels: 13 })
  const { id } = await creerCal(request, 'T3-1643', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  const r = { id, tailles: {} }
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    await page.setViewportSize({ width: w, height: h })
    r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
    const tb = page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }); if (await tb.count()) { await tb.first().click().catch(() => {}); await page.waitForTimeout(1500) }
    if (w < 500) { const po = page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' }); if (await po.getAttribute('aria-expanded') !== 'true') { await po.click(); await page.waitForTimeout(800) } }
    const tog = page.locator('#rp9-cons-toggle'); await tog.scrollIntoViewIfNeeded(); await tog.click(); await page.waitForTimeout(800)
    const sum = page.locator('[data-cons-mois-grille] > summary'); await sum.scrollIntoViewIfNeeded(); await sum.click(); await page.waitForTimeout(500)
    const vals = { 1: '400', 2: '350', 3: '900' }
    for (const [m, v] of Object.entries(vals)) { await page.locator(`[data-cons-mois-ligne="${m}"] [data-cons-mois-valeur]`).fill(v) }
    await page.waitForTimeout(3500)
    const barres = page.locator('[data-cons-mois-barres]'); await barres.scrollIntoViewIfNeeded()
    const mesure = await page.evaluate(() => {
      const c = document.querySelector('[data-cons-mois-barres]'); const cb = c.getBoundingClientRect()
      const bs = [...c.querySelectorAll('[data-cons-mois-barre]')].map((b) => { const r = b.getBoundingClientRect(); const ch = [...b.children].map(x => { const q = x.getBoundingClientRect(); return { w: q.width, sw: x.scrollWidth } }); return { m: b.dataset.consMoisBarre, x: Math.round(r.left * 10) / 10, w: Math.round(r.width * 10) / 10, right: Math.round(r.right * 10) / 10, texte: b.innerText.replace(/\n/g, ' ') } })
      const kids = [...document.querySelectorAll('#rp9-cons-panel dl > *, #rp9-cons-panel dd')].map(e => { const r = e.getBoundingClientRect(); return { id: e.id, l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), txt: e.innerText.slice(0, 40) } })
      return { conteneur: { l: cb.left, r: cb.right, w: cb.width }, n: bs.length, bs, debordeX: document.documentElement.scrollWidth > innerWidth, scrollW: document.documentElement.scrollWidth, kids }
    })
    r.tailles[w] = mesure
    await cap(page, `ACAL1643_${w}_barres`)
    await page.locator('#rp9-cons-panel').scrollIntoViewIfNeeded(); await cap(page, `ACAL1643_${w}_panneau`)
  }
  ecrire('ACAL1643', r)
})
