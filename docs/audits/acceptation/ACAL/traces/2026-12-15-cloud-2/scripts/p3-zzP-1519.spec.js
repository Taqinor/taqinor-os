import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
test('ACAL1519', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'P3-1519', (ex) => { const d = rect({ W: 22, H: 30, n: 13, neededPanels: 13 })(ex); delete d.poseSurfaces; return d })
  const r = { id, tailles: {} }
  for (const [w, h] of [[1440, 900], [1024, 800]]) {
    await page.setViewportSize({ width: w, height: h })
    r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
    await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
    await page.getByText('Déplacer les panneaux').first().scrollIntoViewIfNeeded().catch(() => {})
    await page.getByText('Déplacer les panneaux').first().click().catch(() => {}); await page.waitForTimeout(1000)
    const m = await page.evaluate(() => {
      const q = (s) => [...document.querySelectorAll(s)].map(e => { const b = e.getBoundingClientRect(); return { cls: String(e.className).slice(0, 60), id: e.id, l: Math.round(b.left), w: Math.round(b.width), t: Math.round(b.top), txt: e.innerText.slice(0, 200) } })
      const total = [...document.querySelectorAll('p')].find(p => /Total — toutes/.test(p.innerText))
      const tb = total?.parentElement.getBoundingClientRect()
      return { setbacks: q('.rp9-setbacks'), layoutPanel: q('.rp9-layout-panel'), totalTxt: total?.parentElement.innerText, totalRect: tb && { l: tb.left, w: tb.width, t: tb.top }, panelEtape: q('[data-testid=cal-panneau-etape]') }
    })
    r.tailles[w] = m
    for (const s of ['.rp9-setbacks', '.rp9-layout-panel']) { await page.locator(s).first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(500); await cap(page, `ACAL1519_${w}_${s.slice(5)}`) }
    await page.getByText('Total — toutes les zones').first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(500); await cap(page, `ACAL1519_${w}_total`)
  }
  ecrire('ACAL1519', r)
})
