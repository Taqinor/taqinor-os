import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, OUT } from './_e1lib'
const LAT = 31.63, LNG = -8.0
const coin = (x, y) => [LNG + x / (111320 * Math.cos(LAT * Math.PI / 180)), LAT + y / 111320]
const mk = (ex) => {
  const d = rect({ W: 12.4, H: 8.1, roofType: 'pitched', pitchDeg: 22, n: 6, id: 'z1' })(ex)
  const [lo, la] = coin(0.2, 1.8)
  d.zones[0].obstacles = [{ id: 'o1', centerLng: lo, centerLat: la, lengthM: 0.8, widthM: 0.8, heightM: 3, type: 'cheminee', provenance: 'RELEVE' }]
  return d
}
const hs = (page, h) => page.evaluate((h) => { const i = document.querySelector('input[aria-label="Heure du soleil"]'); if (!i) return 'ABSENT'; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, String(h)); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return i.value }, h)
test('p7l', async ({ page, context, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'P7l', mk); const R = { c }
  R.err = await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-etape-panneaux').click(); await page.waitForTimeout(6000)
  await hs(page, 16); await page.waitForTimeout(4000); await cap(page, 'ACAL1408-4-plan-16h')
  R.leg = await page.evaluate(() => [...document.querySelectorAll('button')].find(x => /Ensoleillement de chaque/.test(x.innerText))?.getAttribute('aria-pressed'))
  await page.getByTestId('cal-etape-toit').click(); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: '3D', exact: true }).first().click(); await page.waitForTimeout(6000)
  await page.getByTestId('cal-etape-panneaux').click(); await page.waitForTimeout(6000)
  await hs(page, 16); await page.waitForTimeout(4000); await cap(page, 'ACAL1408-5-3d-16h')
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.route(/^https?:/, (r) => r.abort())
  await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html'); await p2.waitForTimeout(1500)
  await p2.screenshot({ path: OUT + '/captures/ACAL1408-6-maquette-panneaux.png' })
  ecrire('p7l', R)
})
