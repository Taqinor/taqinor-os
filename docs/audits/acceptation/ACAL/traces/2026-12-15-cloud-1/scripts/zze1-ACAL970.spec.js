import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
test('ACAL970 production par pan + batterie', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const o = {}
  const c = await creerCal(request, 'E1c970', (ex) => {
    const d = rect({ W: 40, H: 20, n: 120, neededPanels: 120 })(ex)
    const z2 = JSON.parse(JSON.stringify(d.zones[0]))
    Object.assign(z2, { id: 'z2', label: 'Pan Est' })
    z2.geometry.count = 30; z2.geometry.kwc = 21.6; z2.geometry.panels = z2.geometry.panels.slice(0, 30); z2.neededPanels = 30
    d.zones.push(z2); delete d.poseSurfaces
    d.result = { panels: 150, kwc: 108, annualKwh: 150000 }
    return d
  })
  await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
  const onglet = async (n) => { await page.getByRole('tab', { name: n, exact: true }).click(); await page.waitForTimeout(2000) }
  await onglet('Production')
  o.avantTexte = await page.locator('[data-testid=cal236-panneau]').innerText().catch(() => null)
  await cap(page, 'ACAL970-1-production-avant')
  const b = page.getByTestId('calx48-lancer-bouton')
  o.lancerActif = await b.isEnabled().catch(() => null)
  if (o.lancerActif) { await b.click(); await page.waitForTimeout(25000) }
  o.parPan = await page.getByTestId('cal236-par-pan').innerText().catch(() => null)
  o.refus = await page.getByTestId('calx48-refus').allInnerTexts().catch(() => [])
  await page.getByTestId('cal236-par-pan').scrollIntoViewIfNeeded().catch(() => {})
  await cap(page, 'ACAL970-2-par-pan')
  await onglet('Batterie')
  await page.locator('#acal167-strategie').scrollIntoViewIfNeeded()
  await cap(page, 'ACAL970-3-batterie-listes')
  o.listes = await page.evaluate(() => ['acal167-strategie', 'acal167-couplage'].map((i) => { const e = document.getElementById(i); const s = getComputedStyle(e); const inp = document.querySelector('input[type=number],input[type=text]'); const si = inp ? getComputedStyle(inp) : {}; return { i, bg: s.backgroundColor, border: s.borderColor, color: s.color, h: e.getBoundingClientRect().height, inputBg: si.backgroundColor, inputBorder: si.borderColor } }))
  const cb = page.getByRole('checkbox', { name: /hors réseau/ })
  o.cbRole = await cb.count()
  if (o.cbRole) { await cb.scrollIntoViewIfNeeded(); o.avant = await cb.getAttribute('aria-checked'); await page.getByText('Le site est hors réseau').click(); await page.waitForTimeout(500); o.apres = await cb.getAttribute('aria-checked'); await cap(page, 'ACAL970-4-hors-reseau') }
  ecrire('ACAL970-mesures', o)
})
