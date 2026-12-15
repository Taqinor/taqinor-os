import { test, expect } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
test('ACAL1807', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1x1807', rect({ W: 12.4, H: 8.6, n: 4, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 } }))
  const err = await ouvrir(page, c.id)
  const sortie = { c, etapes: {} }
  const mesure = () => page.evaluate(() => {
    const carte = document.getElementById('rp9-map').getBoundingClientRect()
    const tEl = document.querySelector('[data-testid="cal-panneau-etape"]'); const t = tEl.getBoundingClientRect()
    const el = document.elementFromPoint(carte.x + carte.width / 2, carte.y + (t.top - carte.y) / 2)
    const poign = [...document.querySelectorAll('button')].find((b) => /Agrandir ou réduire/.test(b.getAttribute('aria-label') || ''))
    const bande = document.querySelector('[data-testid="cal-sur-carte-resume"], .cal-sur-carte-resume')
    const br = bande && bande.getBoundingClientRect()
    const sel = tEl.querySelector('select'); const sr = sel && sel.getBoundingClientRect()
    return { vh: innerHeight, carteTop: carte.y, carteH: carte.height, tiroirTop: t.top, tiroirH: t.height, visible: t.top - carte.y, deplie: tEl.getAttribute('data-deplie'),
      centre: el ? (el.id || el.className || el.tagName).toString().slice(0, 80) : null, centreDansCarte: !!el && !!el.closest('#rp9-map, .rp9-map-wrap'),
      tiroirTexte: tEl.innerText.slice(0, 400), bande: br ? { h: br.height, w: br.width, texte: bande.innerText } : null, select: sr ? { h: sr.height } : null, poignee: !!poign }
  })
  for (const [k, id] of [['toit', 'cal-etape-toit'], ['panneaux', 'cal-etape-panneaux']]) {
    await page.getByTestId(id).click(); await page.waitForTimeout(1500)
    sortie.etapes[k] = await mesure(); await cap(page, `ACAL1807-${k === 'toit' ? 1 : 2}-${k}-390x664`)
  }
  const poignee = page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
  await poignee.click(); await page.waitForTimeout(800)
  sortie.pleine = await mesure(); await cap(page, 'ACAL1807-3-poignee-pleine')
  await poignee.click(); await page.waitForTimeout(800)
  sortie.reduit = await mesure()
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1200)
  sortie.h844 = await mesure(); await cap(page, 'ACAL1807-4-panneaux-390x844')
  ecrire('ACAL1807', { ...sortie, err })
})
