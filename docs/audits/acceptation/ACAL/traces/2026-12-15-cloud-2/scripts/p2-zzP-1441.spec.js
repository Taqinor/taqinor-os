import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1441', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}; const cons = []
  page.on('console', m => { if (m.type() === 'error') cons.push(m.text().slice(0, 150)) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const mes = () => page.evaluate(() => {
    const q = s => document.querySelector(s); const b = e => { if (!e) return null; const x = e.getBoundingClientRect(); return { x: Math.round(x.x), y: Math.round(x.y), w: Math.round(x.width * 10) / 10, h: Math.round(x.height * 10) / 10 } }
    const card = q('#rp9-obs-edit'); const dims = q('#rp9-obs-dims'); const cs = dims && getComputedStyle(dims)
    const kids = card ? [...card.children].map(c => (c.innerText || '').slice(0, 30).replace(/\n/g, '|')) : null
    const bx = ['#rp9-obs-minus', '#rp9-obs-plus', '#rp9-obs-delete'].map(s => b(q(s)))
    const d = b(dims); const ov = d && bx.filter(Boolean).some(x => x.x < d.x + d.w && x.x + x.w > d.x && x.y < d.y + d.h && x.y + x.h > d.y)
    return { theme: document.documentElement.getAttribute('data-theme'), cardVisible: card && card.hidden === false, ordre: kids, minus: bx[0], plus: bx[1], del: bx[2], dims: d, dimsTexte: dims?.innerText, fontSize: cs?.fontSize, fontWeight: cs?.fontWeight, lignes: d && cs ? Math.round(d.h / parseFloat(cs.lineHeight)) : null, chevauche: ov, titre: card?.innerText.split('\n')[0] }
  })
  for (const th of ['light', 'dark']) {
    await page.addInitScript(t => { localStorage.setItem('taqinor-theme', t) }, th)
    await page.evaluate(t => localStorage.setItem('taqinor-theme', t), th).catch(() => {})
    await ouvrir(page, 20, ''); await page.waitForTimeout(1200)
    await page.evaluate(t => { localStorage.setItem('taqinor-theme', t); document.documentElement.setAttribute('data-theme', t) }, th); await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'Guidé', exact: true }).click().catch(() => {}); await page.waitForTimeout(800)
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2000)
    await cap(page, 'ACAL1441_debug'); await page.locator('[role=listbox][aria-label="Obstacles du toit"] [role=option]').first().click(); await page.waitForTimeout(800)
    await page.locator('#rp9-obs-edit').scrollIntoViewIfNeeded().catch(() => {})
    r['guide_' + th] = await mes(); await cap(page, `ACAL1441_guide_${th}`)
    // Expert
    await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(1500)
    const o = page.locator('#rp9-objets-site [data-objet]').first(); r['expertObjets_'+th] = await o.count()
    if (await o.count() && await o.isVisible().catch(() => false)) await o.click().catch(() => {})
    await page.waitForTimeout(600)
    r['expert_' + th] = await mes(); await cap(page, `ACAL1441_expert_${th}`)
  }
  r.cons = cons; ecrire('ACAL1441', r)
})
