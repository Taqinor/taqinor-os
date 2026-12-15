import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
const ID = 50
test('ACAL1617', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, ID, '?onglet=production&mode=expert'); await page.waitForTimeout(3000)
  const mesure = () => page.evaluate(() => {
    const out = {}
    const q = (s) => document.querySelector(s)
    const bx = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height) } }
    const p = q('[data-testid=cal-panneau-etape]'); out.panneauEtape = { ...bx(p), sw: p?.scrollWidth, cw: p?.clientWidth, flex: p && getComputedStyle(p).flex }
    for (const t of ['cal236-panneau', 'cal236-par-pan']) { const e = q(`[data-testid=${t}]`); out[t] = e ? { ...bx(e), sw: e.scrollWidth, cw: e.clientWidth } : null }
    const dep = [...document.querySelectorAll('[data-testid=cal-panneau-etape] *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').slice(0, 8).map((e) => ({ tag: e.tagName, tid: e.dataset.testid || '', cls: String(e.className).slice(0, 50), sw: e.scrollWidth, cw: e.clientWidth }))
    out.debordements = dep
    out.carte = bx(q('#rp9-map'))
    out.tilesTxt = [...document.querySelectorAll('[data-testid=cal-panneau-etape] *')].filter((e) => e.children.length === 0 && /^(VAN|TRI|LCOE|.*[ée]cr[êe]tage.*)/i.test((e.textContent || '').trim())).map((e) => e.textContent.trim().slice(0, 100))
    return out
  })
  for (const [k, tid] of [['production', 'cal-onglet-production'], ['pertes', 'cal-onglet-pertes'], ['economie', 'cal-onglet-economie'], ['batterie', 'cal-onglet-batterie']]) {
    if (k !== 'production') { await page.getByTestId(tid).click(); await page.waitForTimeout(2500) }
    R[k] = await mesure(); R[k].texte = (await page.getByTestId('cal-panneau-etape').innerText().catch(() => '')).slice(0, 1200)
    await cap(page, `ACAL1617-${k}`)
    if (k === 'production') { await page.getByTestId('cal-panneau-etape').evaluate((e) => { const s = [...e.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (s) s.scrollTop = 1500 }); await page.waitForTimeout(800); await cap(page, 'ACAL1617-production-bas') }
  }
  // Toit
  await page.goto(`/calepinage/${ID}?onglet=toit&mode=expert`); await page.waitForTimeout(5000)
  R.toit = await mesure(); await cap(page, 'ACAL1617-toit')
  ecrire('ACAL1617', R)
})
