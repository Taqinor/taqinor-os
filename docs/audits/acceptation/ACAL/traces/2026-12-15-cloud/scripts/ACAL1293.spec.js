import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, controles } from './_t1lib'
test('ACAL1293', async ({ page, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const mk = (d) => { const o = rect({ W: 12, H: 8, n: 4, neededPanels: 4 })(d); delete o.scene; delete o.poseSurfaces; delete o.optimisation; return o }
  const { id } = await creerCal(request, 'T1-1293', mk)
  const r = { id }
  r.err = await ouvrir(page, id)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).first().click(); await page.waitForTimeout(2500)
  r.controles = await controles(page)
  r.adresse = await page.locator('#rp9-address').count()
  r.adresseVisible = await page.locator('#rp9-address').isVisible().catch(() => false)
  const t = await page.evaluate(() => document.body.innerText)
  r.angles = /angles? droits?/i.test(t)
  r.blocs = await page.evaluate(() => { const p = document.querySelector('[data-testid=cal-coque]'); return [...document.querySelectorAll('h2,h3,h4,[role=heading],legend')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent.trim().slice(0, 40)) })
  r.boutons = await page.evaluate(() => [...document.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')].filter((el) => { const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && b.bottom > 0 && b.right > 0 && b.top < innerHeight && b.left < innerWidth }).map((el) => (el.getAttribute('aria-label') || el.textContent || el.placeholder || el.id || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 24)))
  await cap(page, 'ACAL1293_1_toit_guide')
  ecrire('ACAL1293', r)
})
