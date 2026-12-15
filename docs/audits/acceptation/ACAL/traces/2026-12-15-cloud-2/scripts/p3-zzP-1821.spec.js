import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('ACAL1821', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('taqinor-theme', 'light'))
  const r = {}
  r.err = await ouvrir(page, 6, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  const t = page.locator('#rp9-heatmap-toggle'); await t.scrollIntoViewIfNeeded()
  r.avant = await t.getAttribute('aria-pressed')
  if (r.avant !== 'true') { await t.click(); await page.waitForTimeout(3000) }
  const mes = () => page.evaluate(() => {
    const note = document.getElementById('rp9-heatmap-note')
    const sp = note ? [...note.querySelectorAll('*')].filter(e => e.children.length === 0).map(e => { const b = e.getBoundingClientRect(); return { t: e.innerText.trim(), l: Math.round(b.left), r: Math.round(b.right), t0: Math.round(b.top) } }) : null
    const bar = note?.querySelector('[style*=gradient], .cal-pan-degrade, div[style*=background]')?.getBoundingClientRect()
    const nb = note?.getBoundingClientRect()
    return { pressed: document.getElementById('rp9-heatmap-toggle')?.getAttribute('aria-pressed'), texte: note?.innerText, sp, bar: bar && { l: Math.round(bar.left), r: Math.round(bar.right) }, note: nb && { l: Math.round(nb.left), r: Math.round(nb.right), w: Math.round(nb.width) } }
  })
  await note_scroll(page)
  r.annee = await mes(); await page.locator('#rp9-heatmap-note').scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1821_1_annee')
  const sel = page.locator('#rp9-heatmap-month'); r.opts = await sel.locator('option').allInnerTexts().catch(() => null)
  await sel.selectOption({ label: 'Décembre' }).catch(async () => { await sel.selectOption({ index: 12 }) }); await page.waitForTimeout(2500)
  r.dec = await mes(); await page.locator('#rp9-heatmap-note').scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1821_2_decembre')
  ecrire('ACAL1821', r)
})
async function note_scroll(page) { await page.locator('#rp9-heatmap-note').scrollIntoViewIfNeeded().catch(() => {}) }
