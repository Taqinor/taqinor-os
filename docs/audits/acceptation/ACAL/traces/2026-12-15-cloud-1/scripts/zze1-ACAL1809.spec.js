import { test, expect } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
const TAILLES = [
  ['tel', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, 'cal-barre-releve', /\/releve$/],
  ['tablette', { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: false }, 'cal-barre-releve', /\/releve$/],
  ['bureau', { viewport: { width: 1440, height: 900 }, hasTouch: false }, 'cal-barre-montrer-client', /\/client$/],
]
for (const [nom, opts, tid, re] of TAILLES) {
  test.describe(nom, () => {
    test.use(opts)
    test('ACAL1809 ' + nom, async ({ page, context, request }) => {
      test.setTimeout(400_000)
      await carteRefusee(context); await amorcer(page)
      const c = await creerCal(request, 'E1x1809' + nom, rect({ W: 12.4, H: 8.6, n: 4, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 } }))
      const err = await ouvrir(page, c.id)
      await page.getByTestId('cal-etape-panneaux').click(); await page.waitForTimeout(1500)
      const sortie = { c, nom }
      sortie.pointeur = await page.evaluate(() => ({ coarse: matchMedia('(pointer: coarse)').matches, fine: matchMedia('(pointer: fine)').matches }))
      sortie.controles = await (await import('./_e1lib')).controles(page)
      const e = page.getByTestId(tid)
      sortie.visible = await e.isVisible().catch(() => false)
      sortie.autre = await page.getByTestId(tid === 'cal-barre-releve' ? 'cal-barre-montrer-client' : 'cal-barre-releve').count()
      if (sortie.visible) {
        sortie.boite = await e.boundingBox(); sortie.href = await e.getAttribute('href'); sortie.texte = await e.innerText()
        sortie.dansBandeau = await e.evaluate((n) => !!n.closest('[data-testid="cal-barre-projet"]'))
      }
      await cap(page, `ACAL1809-${nom}-1-panneaux`)
      if (sortie.visible) { if (opts.hasTouch) await e.tap(); else await e.click(); await page.waitForTimeout(2500); sortie.url = page.url(); sortie.ouvre = re.test(new URL(sortie.url).pathname); await cap(page, `ACAL1809-${nom}-2-ouvert`) }
      ecrire('ACAL1809-' + nom, { ...sortie, err })
    })
  })
}
