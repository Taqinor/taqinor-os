import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, cap, ecrire, rect } from './_e1lib'
test('384 stabilité du panneau', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1c384', rect({ W: 12, H: 8, n: 6 }))
  const out = { c }
  for (const theme of ['clair', 'sombre']) {
    await page.addInitScript((t) => { try { localStorage.setItem('taqinor-theme', t === 'sombre' ? 'dark' : 'light') } catch {} }, theme)
    for (const onglet of ['production', 'documents']) {
      await page.goto(`/calepinage/${c.id}?onglet=${onglet}`)
      await page.getByTestId('cal-onglet-panneau').waitFor({ timeout: 120000 })
      await page.waitForLoadState('networkidle').catch(() => {})
      const boxes = []
      for (let i = 0; i < 10; i++) { boxes.push(await page.getByTestId('cal-onglet-panneau').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(',') })); await page.waitForTimeout(300) }
      out[`${theme}-${onglet}`] = { distinct: [...new Set(boxes)], dark: await page.evaluate(() => document.documentElement.className) }
      await cap(page, `ACAL384-${theme}-${onglet}`)
    }
  }
  ecrire('ACAL384-mesures', out)
})
