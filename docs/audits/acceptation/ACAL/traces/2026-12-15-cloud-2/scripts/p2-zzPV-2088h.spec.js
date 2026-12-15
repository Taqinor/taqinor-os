import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, creerCal, rect } from './_e2lib'
test('2088h', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const base = rect({ W: 12, H: 8, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 }, n: 12, lat: 31.63, lng: -8.0 })
  const c = await creerCal(request, 'PVacces', (ex) => { const d = base(ex)
    const lat = 31.63, lng = -8.0, dl = 8 / 111320, dg = 12 / (111320 * Math.cos(lat * Math.PI / 180))
    d.environment = [{ id: 'env-1', kind: 'arbre', label: 'Arbre sud', centerLng: lng + dg * 0.3, centerLat: lat - 1.5 / 111320, heightM: 14, crownDiameterM: 9, evergreen: true },
                     { id: 'env-2', kind: 'arbre', label: 'Arbre sud 2', centerLng: lng + dg * 0.7, centerLat: lat - 1 / 111320, heightM: 10, crownDiameterM: 6, evergreen: true }]
    return d })
  R.cal = c.id
  await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const L = async (re) => (await page.locator('body').innerText()).split('\n').map(l => l.trim()).filter(l => re.test(l)).slice(0, 15)
  R.avant = await L(/accès solaire|%/i)
  const b = page.getByRole('button', { name: "Carte d'accès solaire" }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(4000)
  R.apres = await L(/accès solaire|%|légende|Ombre|ensoleill/i)
  R.pressed = await b.getAttribute('aria-pressed')
  await cap(page, 'ACAL2088r_1408_carte')
  ecrire('ACAL2088r_h', R)
})
