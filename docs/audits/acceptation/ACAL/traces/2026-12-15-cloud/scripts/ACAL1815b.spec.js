import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT, } from './_t1lib'
import { reprise } from './_t7lib'
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 664 } })
test('ACAL1815b', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/T8-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page)
  await ouvrir(page, id, '?onglet=horizon&mode=expert'); await page.waitForTimeout(2000)
  const r = {}
  const info = () => page.evaluate(() => { const c = document.querySelector('[data-testid=rp9-fond-chip]'); if (!c) return null; const b = c.getBoundingClientRect(); const cs = getComputedStyle(c); const rail = document.querySelector('[data-testid=cal-rail-etapes]').getBoundingClientRect(); return { rect: [b.x, b.y, b.width, b.height].map(Math.round), display: cs.display, vis: cs.visibility, pos: cs.position, railY: Math.round(rail.y), parentDisplay: getComputedStyle(c.parentElement).display } })
  r.ferme = await info()
  const poignee = page.getByTestId('cal-tiroir-poignee'); r.poignee = await poignee.count()
  for (const nom of ['Toit', 'Panneaux']) { await page.getByTestId('cal-rail-etapes').getByText(nom, { exact: true }).click(); await page.waitForTimeout(2000); r['chip_' + nom] = await info(); await cap(page, 'ACAL1815_4_' + nom) }
  reprise('ACAL1815', 'chip', r)
})
