import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
test('ACAL1643bis', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 22, H: 30, n: 13, neededPanels: 13 })
  const { id } = await creerCal(request, 'T3bis-1643', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  const R = { id }
  await page.setViewportSize({ width: 375, height: 812 })
  R.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  const tb = page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }); if (await tb.count()) { await tb.first().click().catch(() => {}); await page.waitForTimeout(1500) }
  const po = page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' }); if (await po.getAttribute('aria-expanded') !== 'true') { await po.click(); await page.waitForTimeout(800) }
  const tog = page.locator('#rp9-cons-toggle'); await tog.scrollIntoViewIfNeeded(); await tog.click(); await page.waitForTimeout(800)
  const sum = page.locator('[data-cons-mois-grille] > summary'); await sum.scrollIntoViewIfNeeded(); await sum.click(); await page.waitForTimeout(500)
  for (const [m, v] of Object.entries({ 1: '400', 2: '350', 3: '900' })) await page.locator(`[data-cons-mois-ligne="${m}"] [data-cons-mois-valeur]`).fill(v)
  await page.waitForTimeout(3500)
  const mesure = () => page.evaluate(() => {
    const rr = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) } }
    const fixes = [...document.querySelectorAll('body *')].filter((e) => { const cs = getComputedStyle(e); const b = e.getBoundingClientRect(); return cs.position === 'fixed' && b.width > 200 && b.bottom >= innerHeight - 2 && b.height < 200 }).map((e) => ({ tag: e.tagName, id: e.id, testid: e.dataset.testid || '', cls: String(e.className).slice(0, 60), ...rr(e) }))
    const chain = []; let q = document.elementFromPoint(187, innerHeight - 20); while (q && q !== document.body) { chain.push({ tag: q.tagName, testid: q.dataset?.testid || '', pos: getComputedStyle(q).position, ...rr(q) }); q = q.parentElement }
    const nav = chain.find((c) => c.pos === 'fixed' || c.pos === 'sticky' || (c.r - c.l >= 360 && c.b >= innerHeight - 1 && c.b - c.t < 120)) || null
    const navTop = nav ? nav.t : innerHeight
    const barres = [...document.querySelectorAll('[data-cons-mois-barre]')].map((e) => ({ m: e.dataset.consMoisBarre, ...rr(e) }))
    const cles = [...document.querySelectorAll('#rp9-cons-panel dl > div, #rp9-cons-panel dd')].map((e) => ({ txt: e.innerText.replace(/\n/g, ' ').slice(0, 40), ...rr(e) }))
    const sous = (a) => a.filter((x) => x.b > navTop)
    return { vh: innerHeight, chain, nav, fixes, navTop, barres, barresSousNav: sous(barres).map((x) => x.m), nBarres: barres.length, cles, clesSousNav: sous(cles).map((x) => x.txt) }
  })
  const barres = page.locator('[data-cons-mois-barres]'); await barres.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
  R.apresScrollBarres = await mesure(); await cap(page, 'ACAL1643bis_1_barres_en_vue')
  const cle = page.locator('#rp9-cons-panel dl').first(); R.dlCount = await page.locator('#rp9-cons-panel dl').count()
  await cle.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(500)
  R.apresScrollCles = await mesure(); await cap(page, 'ACAL1643bis_2_cles_en_vue')
  await page.mouse.move(187, 450); await page.mouse.wheel(0, 600); await page.waitForTimeout(700)
  R.apresMolette = await mesure(); await cap(page, 'ACAL1643bis_3_apres_molette')
  ecrire('ACAL1643bis', { reprise_t3bis: R })
})
