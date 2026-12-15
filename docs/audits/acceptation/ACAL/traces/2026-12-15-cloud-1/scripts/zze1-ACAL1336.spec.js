import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, cap, ecrire, rect } from './_e1lib'
for (const theme of ['clair', 'sombre']) {
  test.describe(theme, () => {
    test.use({ viewport: { width: 1440, height: 900 }, colorScheme: theme === 'sombre' ? 'dark' : 'light' })
    test('ACAL1336 ' + theme, async ({ page, context, request }) => {
      test.setTimeout(300_000)
      if (theme === 'sombre') await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} })
      await carteRefusee(context); await amorcer(page)
      const avec = await creerCal(request, 'E1x1336toit' + theme, rect({ W: 12, H: 8, n: 6 }))
      const sans = await creerCal(request, 'E1x1336vide' + theme, null)
      await page.goto('/calepinage'); await page.waitForTimeout(4000)
      const cartes = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="cal-carte"], article, li')].filter((e) => /E1x1336/.test(e.innerText)).slice(0, 8).map((e) => ({ texte: e.innerText.replace(/\n+/g, ' | ').slice(0, 140), svg: !!e.querySelector('[data-testid="cal-vignette-toit"]'), polys: e.querySelectorAll('[data-testid="cal-vignette-toit"] polygon, [data-testid="cal-vignette-toit"] path, [data-testid="cal-vignette-toit"] polyline').length, aucunApercu: /Aucun aperçu/.test(e.innerText), img: e.querySelectorAll('img').length, stroke: (() => { const p = e.querySelector('[data-testid="cal-vignette-toit"]'); return p ? getComputedStyle(p).color : null })() })))
      await cap(page, `ACAL1336-${theme}-liste`)
      ecrire('ACAL1336-' + theme, { avec, sans, cartes })
    })
  })
}
