import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, OUT } from './_e1lib'
for (const theme of ['clair', 'sombre']) {
  test.describe(theme, () => {
    test.use({ viewport: { width: 1440, height: 900 }, colorScheme: theme === 'sombre' ? 'dark' : 'light' })
    test('p7f ' + theme, async ({ page, context, request }) => {
      test.setTimeout(400_000)
      if (theme === 'sombre') await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} })
      await carteRefusee(context); await amorcer(page)
      const c = await creerCal(request, 'P7f' + theme, rect({ W: 12.4, H: 8.1, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'plat' }, n: 4 }, ))
      const R = { c, theme }
      R.err = await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(2500)
      R.dark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
      await page.getByTestId('cal-etape-toit').click(); await page.waitForTimeout(4000)
      R.barre = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().x > 90).map(b => { const r = b.getBoundingClientRect(); return [(b.getAttribute('aria-label') || b.innerText).trim().slice(0, 30), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }))
      await cap(page, `ACAL2042-${theme}-plan`)
      // contour: pixels autour du toit
      await page.screenshot({ path: `${OUT}/captures/ACAL2069-${theme}-zoom-plan.png`, clip: { x: 300, y: 250, width: 600, height: 400 } })
      const bt = page.getByRole('button', { name: '3D', exact: true }); R.has3d = await bt.count()
      if (R.has3d) { await bt.first().click(); await page.waitForTimeout(6000); await cap(page, `ACAL2069-${theme}-3d`) }
      ecrire('p7f-' + theme, R)
    })
  })
}
test('maquettes', async ({ context }) => {
  for (const [f, n] of [['Main', 'clair'], ['ToitSombre', 'sombre']]) {
    const p = await context.newPage(); await p.setViewportSize({ width: 1440, height: 900 }); await p.route(/^https?:/, (r) => r.abort())
    await p.goto(`file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/${f}.dc.html`); await p.waitForTimeout(1500)
    await p.screenshot({ path: `${OUT}/captures/ACAL2042-maquette-${n}.png` })
  }
})
