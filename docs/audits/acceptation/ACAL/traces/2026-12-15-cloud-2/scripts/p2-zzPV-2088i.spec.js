import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088i', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const R = {}
  for (const [w, h] of [[390, 844], [639, 900], [768, 1024]]) {
    await page.setViewportSize({ width: w, height: h })
    await ouvrir(page, 47, '?mode=expert'); await page.waitForTimeout(2500)
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(2500)
    R['w' + w] = { tid: await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((t) => /tiroir|drawer|poignee|deplier|replier|coque/i.test(t))),
      btn: (await page.getByRole('button').evaluateAll(els => els.filter(e => /plier|tiroir|Ouvrir|Fermer|panneau|Réglages|outils/i.test(e.innerText + (e.getAttribute('aria-label') || ''))).map(e => (e.innerText || e.getAttribute('aria-label')).replace(/\s+/g, ' ').slice(0, 50)))) }
    await cap(page, `ACAL2088r_1422_${w}_initial`)
  }
  ecrire('ACAL2088r_i', R)
})
