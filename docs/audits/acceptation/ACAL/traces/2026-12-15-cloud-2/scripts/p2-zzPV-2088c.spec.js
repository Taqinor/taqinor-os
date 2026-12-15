import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, creerCal, rect } from './_e2lib'
test('2088c', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const mk = (id, label, dx, roofType, extra) => rect({ W: 12, H: 8, lng: -8.0 + dx, roofType, pitchDeg: roofType === 'flat' ? 0 : 22, pitch: { mode: 'degres', degres: roofType === 'flat' ? 0 : 22 }, n: 6, id, label, extra })
  const base = mk('z1', 'Pan A plat', 0, 'flat', {})
  const c = await creerCal(request, 'PVmulti', (ex) => {
    const d = base(ex); const z1 = d.zones[0]
    const clone = (id, label, dx, roofType, extra) => { const z = JSON.parse(JSON.stringify(z1)); const dg = dx / (111320 * Math.cos(31.63 * Math.PI / 180))
      Object.assign(z, { id, label, roofType, pitchDeg: roofType === 'flat' ? 0 : 22, ...extra }); z.vertices = z.vertices.map(([a, b]) => [a + dg, b]); z.geometry.origin = [z.geometry.origin[0] + dg, z.geometry.origin[1]]; return z }
    d.zones = [z1, clone('z2', 'Pan B pente', 15, 'pitched', {}), clone('z3', 'Pan C existant', 30, 'pitched', { existant: true })]
    return d
  })
  R.cal = c.id
  R.err = await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  R.btns = (await page.getByRole('button').allInnerTexts()).map(t => t.trim().replace(/\s+/g, ' ')).filter(t => /Appliquer|Pan |↶|plier/i.test(t))
  R.pans = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter(t => /pan|zone|area/i.test(t)).slice(0, 40))
  await cap(page, 'ACAL2088r_multi_depart')
  ecrire('ACAL2088r_c', R)
})
