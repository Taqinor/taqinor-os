import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, OUT } from './_e1lib'
const LAT = 31.63, LNG = -8.0
const coin = (x, y) => [LNG + x / (111320 * Math.cos(LAT * Math.PI / 180)), LAT + y / 111320]
const mk = (ex) => {
  const d = rect({ W: 12.4, H: 8.1, roofType: 'pitched', pitchDeg: 22, n: 8, id: 'z1' })(ex)
  const [lo, la] = coin(4, 2.5)
  d.zones[0].obstacles = [{ id: 'o1', centerLng: lo, centerLat: la, lengthM: 0.8, widthM: 0.8, heightM: 3, type: 'cheminee', provenance: 'RELEVE' }]
  return d
}
test('p7g', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'P7g', mk); const R = { c }
  R.err = await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(2500)
  // 2081 : Plat sur pan fermé
  await page.getByTestId('cal-etape-toit').click(); await page.waitForTimeout(3500)
  const forme = () => page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-panneau-etape] button')].filter(b => ['Plat', '1 pan', '2 pans', '4 pans'].includes(b.innerText.trim().split('\n').pop())).map(b => [b.innerText.trim().split('\n').pop(), b.getAttribute('aria-pressed'), b.className.slice(0, 80)]))
  R.formeAvant = await forme(); R.txtAvant = (await page.getByTestId('cal-panneau-etape').innerText()).slice(0, 700)
  await cap(page, 'ACAL2081-1-avant')
  await page.getByRole('button', { name: /^Plat$/ }).first().click(); await page.waitForTimeout(3500)
  R.formeApres = await forme(); R.txtApres = (await page.getByTestId('cal-panneau-etape').innerText()).slice(0, 700)
  await cap(page, 'ACAL2081-2-apres-plat')
  await page.getByRole('button', { name: /^2 pans$/ }).first().click().catch(() => {}); await page.waitForTimeout(2500)
  R.formeRetour = await forme()
  ecrire('p7g-a', R)
})
